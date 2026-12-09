"use server";

import { revalidatePath } from "next/cache";

import { requireApplicationRole } from "@/features/authentication/authorization";
import { reviewedEntries } from "@/features/document-generation/resume-review-validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { getClientResumeInputReview } from "./client-resume-input-service";

export type ClientResumeInputState = { ok: boolean; message: string; prepared?:boolean };

export async function confirmClientResumeProposalsAction(
  _previous: ClientResumeInputState, formData: FormData,
): Promise<ClientResumeInputState> {
  const actor = await requireApplicationRole("client");
  if (process.env.NODE_ENV === "production") {
    await (await import("@/lib/security/rate-limit")).enforceRateLimit("resume-review", actor.userId!, 20);
  }
  const review = await getClientResumeInputReview();
  if (!review || review.staleExtraction || formData.get("reviewRevision")!==review.reviewRevision || formData.get("jobId") !== review.jobId) return { ok: false, message: "The resume input request changed. Reload and review it again." };
  if (formData.get("confirmReview") !== "yes") return { ok: false, message: "Explicit confirmation is required." };
  if ((review.coverage?.unresolvedLines??0)>0 && formData.get("confirmCoverage")!=="yes") return {ok:false,message:"Review the unmapped source content before confirming."};
  const approved = reviewedEntries(formData, review.proposals);
  if (!approved?.length) return { ok: false, message: "Some included details need correction, or no new details are included. Edit or exclude the affected entries, or use your saved profile." };
  if(approved.some(p=>review.proposalStates[p.id]==="already-saved"))return {ok:false,message:"An entry is already saved. Reload the review to avoid duplicates."};
  const profilePatch = {
    fullName: String(formData.get("profile:fullName") ?? "").trim(),
    mobileNumber: String(formData.get("profile:mobileNumber") ?? "").trim(),
    whatsappNumber: String(formData.get("profile:whatsappNumber") ?? "").trim(),
    linkedinUrl: String(formData.get("profile:linkedinUrl") ?? "").trim(),
    currentLocation: String(formData.get("profile:currentLocation") ?? "").trim(),
    relocationPreference: String(formData.get("profile:relocationPreference") ?? ""),
  };
  const validLinkedIn = !profilePatch.linkedinUrl || /^https:\/\/([a-z0-9-]+\.)?linkedin\.com\//iu.test(profilePatch.linkedinUrl);
  if (profilePatch.fullName.length < 2 || profilePatch.fullName.length > 160 ||
      profilePatch.mobileNumber.length < 5 || profilePatch.mobileNumber.length > 40 ||
      profilePatch.whatsappNumber.length > 40 || profilePatch.currentLocation.length < 2 ||
      profilePatch.currentLocation.length > 200 || profilePatch.linkedinUrl.length > 500 || !validLinkedIn ||
      !["open", "not-open", "conditional", "not-specified"].includes(profilePatch.relocationPreference)) {
    return { ok: false, message: "Correct the highlighted identity and contact details before confirming." };
  }
  if(formData.get("profileRevision")!==String(review.profileRevision)||formData.get("sourceId")!==review.sourceFileId||formData.get("photoId")!==(review.photoId??"")||formData.get("packageCode")!==review.packageCode)return {ok:false,message:"Your profile or preferences changed. Reload and check the prepared details."};
  const {data,error}=await createSupabaseAdminClient().rpc("confirm_prepared_resume_review",{
    p_job_id:review.jobId,p_actor_user_id:actor.userId,p_review_revision:review.reviewRevision,p_expected_revision:review.profileRevision,
    p_source:review.sourceFileId,p_photo:review.photoId,p_package:review.packageCode,p_prepare:formData.get("prepare")==="yes",
    p_profile_patch:profilePatch,p_approved:approved,
  });
  if(error||!data||typeof data.reviewId!=="string")return {ok:false,message:"Your review changed or could not be saved. Reload and try again; no partial update was accepted."};
  const prepared=data.prepared===true;
  if (process.env.NODE_ENV === "production") {
    await (await import("@/lib/security/audit-events")).recordSecurityEvent({
      eventType: "resume.review.confirmed", actorUserId: actor.userId!, outcome: "success",
    });
  }
  revalidatePath("/client", "layout");
  return {ok:true,prepared,message:prepared?"Your profile is confirmed. Your documents are being prepared.":"Your details are saved. Complete only the remaining package preferences."};
}

export async function confirmCanonicalResumeProfileAction(
  _previous: ClientResumeInputState, formData: FormData,
): Promise<ClientResumeInputState> {
  const actor = await requireApplicationRole("client");
  if (process.env.NODE_ENV === "production") {
    await (await import("@/lib/security/rate-limit")).enforceRateLimit("resume-review", actor.userId!, 20);
  }
  const review = await getClientResumeInputReview();
  if (!review || review.staleExtraction || formData.get("reviewRevision")!==review.reviewRevision || formData.get("jobId") !== review.jobId || formData.get("confirmCanonical") !== "yes") {
    return { ok: false, message: "Reload the request and explicitly confirm your saved career profile." };
  }
  if ((review.coverage?.unresolvedLines??0)>0 && formData.get("confirmCoverage")!=="yes") return {ok:false,message:"Review the unmapped source content before confirming."};
  const { data, error } = await createSupabaseAdminClient().rpc("confirm_client_canonical_resume_input", {
    p_job_id: review.jobId,
    p_actor_user_id: actor.userId,
  });
  if (error || data !== true) return { ok: false, message: "The saved profile is not ready. Add verified employment, education, or project details first." };
  if (process.env.NODE_ENV === "production") {
    await (await import("@/lib/security/audit-events")).recordSecurityEvent({
      eventType: "resume.review.confirmed", actorUserId: actor.userId!, outcome: "success",
    });
  }
  revalidatePath("/client", "layout");
  return { ok: true, message: "Your saved career profile was confirmed. Continue to regional questions and final generation confirmation." };
}
