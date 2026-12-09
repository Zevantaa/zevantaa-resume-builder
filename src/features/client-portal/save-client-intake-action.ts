"use server";

import { requireApplicationRole } from "@/features/authentication/authorization";
import { processResumeProcessingJobs } from "@/features/document-generation/resume-processing-service";
import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { resolveLinkedClientProfile } from "./contact-profile-service";
import { saveClientIntake } from "./client-intake-service";
import type { IntakeActionState } from "./client-intake-types";
import { IntakeFileValidationError, validateIntakeFileMetadata } from "./intake-file-validation";

function selectedFile(value: FormDataEntryValue | null): File | null {
  if (value === null) return null;
  if (!(value instanceof File)) throw new IntakeFileValidationError("Choose a valid file.");
  return value.name === "" && value.size === 0 ? null : value;
}

export async function saveClientIntakeAction(
  _previous: IntakeActionState,
  formData: FormData,
): Promise<IntakeActionState> {
  const actor = await requireApplicationRole("client");

  if ([
    "profileId", "candidateProfileId", "candidate_profile_id",
    "fullName", "full_name", "primaryEmail", "primary_email", "email",
    "mobileNumber", "mobile_number", "whatsappNumber", "whatsapp_number", "sameAsMobile",
    "linkedinUrl", "linkedin_url", "currentLocation", "current_location",
    "relocationPreference", "relocation_preference",
    "packageCode", "selectedPackage", "selectedPackageCode", "selected_package_code",
    "targetMarkets", "target_markets",
  ].some((key) => formData.has(key))) {
    return { status: "error", message: "Profile identity and administratively managed details cannot be changed here." };
  }

  const errors: Record<string, string> = {};
  let resume: File | null = null;
  let photo: File | null = null;
  try {
    resume = selectedFile(formData.get("resume"));
    if (resume) validateIntakeFileMetadata(resume, "source-resume");
  } catch (error) {
    errors.resume = error instanceof IntakeFileValidationError ? error.message : "Choose a valid resume.";
  }
  try {
    photo = selectedFile(formData.get("photo"));
    if (photo) validateIntakeFileMetadata(photo, "gcc-profile-photo");
  } catch (error) {
    errors.photo = error instanceof IntakeFileValidationError ? error.message : "Choose a valid photograph.";
  }
  if (!resume && !photo && Object.keys(errors).length === 0) {
    errors.resume = "Choose a resume or photograph to upload.";
  }
  if (Object.keys(errors).length) return { status: "error", errors, message: "Review the highlighted fields and try again." };

  try {
    if (process.env.NODE_ENV === "production") {
      const { enforceRateLimit } = await import("@/lib/security/rate-limit");
      if (resume) await enforceRateLimit("resume-upload", actor.userId!, 12);
      if (photo) await enforceRateLimit("photo-upload", actor.userId!, 12);
    }
    const result = await saveClientIntake({
      resume,
      photo,
    });
    if (result === "missing") {
      return { status: "error", message: "Your linked profile is unavailable. Contact Zevantaa support." };
    }
    if (result === "unchanged") {
      return { status: "success", savedAt: Date.now(), message: "This resume is already your current private source file. No duplicate version was created." };
    }
    if (process.env.NODE_ENV === "production") {
      const { recordSecurityEvent } = await import("@/lib/security/audit-events");
      if (resume) await recordSecurityEvent({ eventType: "client.resume.replaced", actorUserId: actor.userId!, outcome: "success" });
      if (photo) await recordSecurityEvent({ eventType: "client.photo.replaced", actorUserId: actor.userId!, outcome: "success" });
    }
    if (resume) {
      // Resolve the authorized profile before leaving the request context.
      try {
        const linked=await resolveLinkedClientProfile();
        if(linked){
          const profileId=linked.profileId;
          after(async()=>{try{await processResumeProcessingJobs(1,profileId);}catch{/* Scheduled worker retries. */}});
        }
      }catch{/* Durable upload remains saved even if immediate processing cannot start. */}
    }
    revalidatePath("/client/profile");
    if (result === "saved-with-warning") {
      return { status: "warning", savedAt: Date.now(), message: "Your intake was saved, but a previous file's history status could not be updated. Contact Zevantaa support if the file list looks incorrect." };
    }
    const saved = [resume ? "source resume" : null, photo ? "GCC photograph" : null].filter(Boolean).join(" and ");
    return { status: "success", savedAt: Date.now(), message: `Your ${saved} was saved privately. ${resume ? "Automatic resume processing has started. You will only be asked to review details that cannot be resolved safely. " : ""}` };
  } catch (error) {
    if (error instanceof IntakeFileValidationError && error.field) {
      return { status: "error", errors: { [error.field]: error.message }, message: "Review the highlighted file and try again." };
    }
    return {
      status: "error",
      message: error instanceof IntakeFileValidationError
        ? error.message
        : "The upload could not be completed. Your previous linked files remain unchanged. Please try again.",
    };
  }
}
