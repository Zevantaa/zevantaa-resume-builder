import "server-only";
import { cache } from "react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveLinkedClientProfile } from "./contact-profile-service";
import { onboardingStage, regionalReadiness } from "./onboarding-state";
import { groupRegionalMissing, isRegionalDeferred } from "./regional-deferral";
import { getRegionalDeferral } from "./regional-deferral-service";
import type { RegionalIntake } from "@/types/regional-intake";
import { packageAllowsOutput } from "@/features/document-generation/package-routing";
import { isGermanyPackage } from "@/features/document-generation/package-routing";
import { loadApprovedPackageCodes } from "@/features/document-generation/approved-package-service";

export const getClientOnboarding = cache(async () => {
  const linked = await resolveLinkedClientProfile();
  if (!linked) throw new Error("Linked client unavailable.");
  const db = createSupabaseAdminClient();
  const { data: p, error } = await db.from("candidate_profiles")
    .select("career_revision, existing_resume_file_id, gcc_photo_file_id, selected_package_code, regional_intake, onboarding_confirmed_revision, onboarding_confirmed_source, onboarding_confirmed_photo, onboarding_confirmed_package")
    .eq("id", linked.profileId).is("archived_at", null).single();
  if (error || !p) throw new Error("Onboarding status is unavailable. Please try again.");
  // Independent reads run concurrently after the authorized client/profile
  // lookup. No cross-request cache: each render checks the current revision.
  const [jobsResult, approvals, reviews, regionalDeferral] = await Promise.all([
    db.from("resume_processing_jobs").select("status,input_confirmed_at")
      .eq("candidate_profile_id", linked.profileId)
      .eq("source_file_id", p.existing_resume_file_id ?? "00000000-0000-0000-0000-000000000000"),
    loadApprovedPackageCodes(p.selected_package_code),
    db.from("profile_resume_reviews").select("id")
      .eq("candidate_profile_id", linked.profileId)
      .eq("source_file_id", p.existing_resume_file_id ?? "00000000-0000-0000-0000-000000000000")
      .in("review_mode", ["client-confirmed", "admin-confirmed"]).limit(1),
    getRegionalDeferral(linked.profileId,p.existing_resume_file_id,p.selected_package_code),
  ]);
  if (jobsResult.error) throw new Error("Resume processing status is unavailable.");
  if (reviews.error) throw new Error("Source review status is unavailable.");
  const jobs = jobsResult.data ?? [];
  const regionalMissing = regionalReadiness(p.selected_package_code, p.regional_intake as RegionalIntake, approvals);

  const [germanyReady, languagesReady] = await Promise.all([
    isGermanyPackage(p.selected_package_code)
      ? db.rpc("germany_profile_ready", { p_id: linked.profileId })
      : Promise.resolve(null),
    packageAllowsOutput(p.selected_package_code, "gcc-resume", approvals)
      ? db.from("profile_languages").select("id")
          .eq("candidate_profile_id", linked.profileId).is("archived_at", null).limit(1)
      : Promise.resolve(null),
  ]);
  if (germanyReady) {
    if (germanyReady.error) throw new Error("Germany readiness could not be verified.");
    if (germanyReady.data !== true) regionalMissing.push(approvals.length
      ? "Review current Germany dates, letter and photo consent, then save regional details again."
      : "Germany package is awaiting explicit approval. Contact Zevantaa support.");
  }
  if (languagesReady) {
    if (languagesReady.error) throw new Error("Language readiness is unavailable.");
    if (!languagesReady.data?.length) regionalMissing.push("Add at least one language and proficiency in your career profile.");
  }
  const regionalGroups = groupRegionalMissing(regionalMissing);
  const global = (p.regional_intake as RegionalIntake | null)?.global;
  const performanceTips = packageAllowsOutput(p.selected_package_code,"global-ats-resume",approvals) ? [
    ...(!global?.jobDescription?.trim() ? [{
      title:"Add a target job description",
      explanation:"A job description helps assess keyword alignment for a specific role. It is optional and does not guarantee ATS acceptance.",
    }] : []),
    ...(!global?.targetKeywords?.length ? [{
      title:"Review target keywords",
      explanation:"Relevant, truthful role keywords may improve matching analysis. Only add skills you genuinely have.",
    }] : []),
  ] : [];
  const regionalDeferred = isRegionalDeferred(regionalGroups,regionalDeferral.skippedGroups,regionalDeferral.skipAll);
  // Completed legacy sources still require the new explicit snapshot confirmation.
  const sourceConfirmed = jobs.some(j => j.status === "completed") || Boolean(reviews.data?.length);
  const confirmed = p.onboarding_confirmed_revision === p.career_revision &&
    p.onboarding_confirmed_source === p.existing_resume_file_id &&
    p.onboarding_confirmed_photo === p.gcc_photo_file_id && p.onboarding_confirmed_package === p.selected_package_code;
  return { profileId: linked.profileId, revision: p.career_revision as number, regionalMissing, approvedPackageCodes:approvals,
    regionalGroups, regionalDeferral, performanceTips,
    sourceId: p.existing_resume_file_id as string | null, photoId: p.gcc_photo_file_id as string | null, packageCode: p.selected_package_code as string,
    stage: onboardingStage({ source: Boolean(p.existing_resume_file_id), sourceConfirmed,
      processing: jobs.some(j => ["pending", "processing"].includes(j.status)), regionalMissing, confirmed, regionalDeferred }) };
});
