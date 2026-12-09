import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ResumeReviewProposal } from "@/features/document-generation/resume-review-parser";
import type { EmploymentEvidence } from "@/features/document-generation/resume-employment-assembly.mjs";
import type { ResumeSourceFact } from "@/features/document-generation/resume-source-facts.ts";

import { readReviewCoverage, type ResumeReviewCoverage } from "@/features/document-generation/resume-review-coverage";
import { isCurrentResumeReview } from "@/features/document-generation/resume-engine-version";
import { resolveLinkedClientProfile } from "./contact-profile-service";

export type ClientResumeInputReview = {
  jobId: string;
  profileId:string;
  sourceFileId: string;
  staleExtraction: boolean;
  reviewRevision: string;
  profileRevision:number;
  photoId:string|null;
  packageCode:string;
  regionalIntake:unknown;
  coverage?: ResumeReviewCoverage;
  findings: { code: string; message: string }[];
  proposals: ResumeReviewProposal[];
  reviewOnlyEmployment?: EmploymentEvidence[];
  sourceFacts?: ResumeSourceFact[];
  proposalStates: Record<string, "new" | "already-saved" | "conflict">;
  profile: {
    fullName: string;
    primaryEmail: string;
    mobileNumber: string;
    whatsappNumber: string;
    linkedinUrl: string;
    currentLocation: string;
    relocationPreference: "open" | "not-open" | "conditional" | "not-specified";
  };
};

function proposals(value: unknown): ResumeReviewProposal[] {
  if (!Array.isArray(value) || value.length > 200) return [];
  return value.filter((item): item is ResumeReviewProposal => Boolean(item && typeof item === "object" &&
    typeof (item as ResumeReviewProposal).id === "string" &&
    typeof (item as ResumeReviewProposal).section === "string" &&
    Array.isArray((item as ResumeReviewProposal).sourceLines) &&
    (item as ResumeReviewProposal).fields && typeof (item as ResumeReviewProposal).fields === "object"));
}

function employmentEvidence(value:unknown): EmploymentEvidence[] {
  if(!Array.isArray(value)||value.length>200)return [];
  const result:EmploymentEvidence[]=[];
  const fields=["jobTitle","employerName","location","startDate","endDate","isCurrentRole","description","highlights"];
  for(const item of value){
    if(!item||typeof item!=="object"||!Array.isArray(item.sourceLines)||!item.sourceLines.length||!item.sourceLines.every((line:unknown)=>Number.isInteger(line)&&Number(line)>0)||!Array.isArray(item.reviewReasons)||!item.reviewReasons.length||!item.reviewReasons.every((reason:unknown)=>reason==="year-precision"||reason==="chronology-conflict"||reason==="ambiguous-date")||!item.fields||typeof item.fields!=="object")continue;
    if(!fields.every(key=>typeof item.fields[key]==="string"&&item.fields[key].length<=5000))continue;
    result.push({sourceLines:item.sourceLines,reviewReasons:item.reviewReasons,fields:Object.fromEntries(fields.map(key=>[key,item.fields[key]]))});
  }
  return result;
}

const sourceFactFields=new Set(["fullName","email","phone","location","profileUrl","qualification","educationYear","certificateName"]);
function sourceFacts(value:unknown): ResumeSourceFact[]{
 if(!Array.isArray(value)||value.length>200)return [];
 return value.filter((item): item is ResumeSourceFact=>Boolean(item&&typeof item==="object"&&sourceFactFields.has(item.field)&&typeof item.value==="string"&&item.value.length>0&&item.value.length<=500&&Array.isArray(item.sourceLines)&&item.sourceLines.length>0&&item.sourceLines.every((line:unknown)=>Number.isInteger(line)&&Number(line)>0))).map(item=>({field:item.field,value:item.value,sourceLines:item.sourceLines}));
}
export async function getClientResumeInputReview(): Promise<ClientResumeInputReview | null> {
  const linked = await resolveLinkedClientProfile();
  if (!linked) return null;
  const db = createSupabaseAdminClient();
  // The active profile and related facts are read in one PostgreSQL statement
  // through PostgREST's left-embedded foreign-key relationships. Archived
  // children are excluded, and an empty related section is a valid array.
  const { data: profile, error: profileError } = await db.from("candidate_profiles")
    .select("existing_resume_file_id, gcc_photo_file_id, career_revision, selected_package_code, regional_intake, professional_summary, full_name, primary_email, mobile_number, whatsapp_number, linkedin_url, current_location, relocation_preference, profile_work_experiences(job_title,employer_name,location,start_date,end_date,is_current_role,description,highlights), profile_education_entries(qualification,institution_name,start_date,end_date,completion_year,grade_result), profile_skills(name), profile_certifications(name,issuing_organization,issued_on,issue_year,expires_on,expiry_year), profile_languages(name,proficiency), profile_projects(name,description,highlights), additional_profile_sections(title,additional_profile_section_items(heading,description,highlights))")
    .eq("id",linked.profileId).is("archived_at",null)
    .is("profile_work_experiences.archived_at",null).is("profile_education_entries.archived_at",null)
    .is("profile_skills.archived_at",null).is("profile_certifications.archived_at",null)
    .is("profile_languages.archived_at",null).is("profile_projects.archived_at",null)
    .is("additional_profile_sections.archived_at",null).is("additional_profile_sections.additional_profile_section_items.archived_at",null)
    .maybeSingle();
  if (profileError || !profile?.existing_resume_file_id) return null;
  const { data: job, error } = await db.from("resume_processing_jobs")
    .select("id, structured_result, readiness_findings")
    .eq("candidate_profile_id", linked.profileId)
    .eq("source_file_id", profile.existing_resume_file_id)
    .eq("status", "needs-input").maybeSingle();
  if (error || !job) return null;
  const structured = job.structured_result && typeof job.structured_result === "object"
    ? job.structured_result as { proposals?: unknown; reviewOnlyEmployment?: unknown; sourceFacts?: unknown; coverage?: unknown; engineVersion?: unknown; reviewRevision?: unknown } : {};
  const findings = Array.isArray(job.readiness_findings) ? job.readiness_findings.filter((item): item is { code: string; message: string } =>
    Boolean(item && typeof item === "object" && typeof item.code === "string" && typeof item.message === "string")) : [];
  const staleExtraction=!isCurrentResumeReview(structured);
  const extracted = staleExtraction?[]:proposals(structured.proposals);
  const related=[profile.profile_work_experiences,profile.profile_education_entries,profile.profile_skills,profile.profile_certifications,profile.profile_languages,profile.profile_projects,profile.additional_profile_sections];
  if(related.some(rows=>!Array.isArray(rows)))throw new Error("Saved profile facts could not be compared safely.");
  const lines=(value:unknown)=>Array.isArray(value)?value.join("\n"):String(value??"");
  const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const same = (left: unknown, right: unknown) => normalize(left) === normalize(right);
  const proposalStates: ClientResumeInputReview["proposalStates"] = {};
  for (const proposal of extracted) {
    const fields = proposal.fields;
    let keyMatches: Record<string, unknown>[] = [];
    let exact = false;
    if (proposal.section === "summary") {
      const saved = profile.professional_summary;
      if (saved) { keyMatches = [{ saved }]; exact = same(saved, fields.text); }
    } else if (proposal.section === "employment") {
      keyMatches = profile.profile_work_experiences.filter((row) => same(row.job_title, fields.jobTitle) && same(row.employer_name, fields.employerName));
      exact = keyMatches.some((row) => same(row.location, fields.location) && same(row.start_date, fields.startDate) &&
        same(row.end_date, fields.endDate) && String(row.is_current_role) === fields.isCurrentRole &&
        same(row.description,fields.description) && same(lines(row.highlights),fields.highlights));
    } else if (proposal.section === "education") {
      keyMatches = profile.profile_education_entries.filter((row) => same(row.qualification, fields.qualification) && same(row.institution_name, fields.institutionName));
      exact = keyMatches.some((row) => same(row.start_date, fields.startDate) && same(row.end_date, fields.endDate) && same(row.completion_year, fields.completionYear) && same(row.grade_result,fields.gradeResult));
    } else if (proposal.section === "skills") {
      keyMatches = profile.profile_skills.filter((row) => same(row.name, fields.name)); exact = keyMatches.length > 0;
    } else if (proposal.section === "certifications") {
      keyMatches = profile.profile_certifications.filter((row) => same(row.name, fields.name) && same(row.issuing_organization, fields.issuingOrganization));
      exact = keyMatches.some((row) => same(row.issued_on, fields.issuedOn) && same(row.issue_year, fields.issueYear) &&
        same(row.expires_on, fields.expiresOn) && same(row.expiry_year, fields.expiryYear));
    } else if (proposal.section === "languages") {
      keyMatches = profile.profile_languages.filter((row) => same(row.name, fields.name));
      exact = keyMatches.some((row) => same(row.proficiency, fields.proficiency));
    } else if (proposal.section === "projects") {
      keyMatches = profile.profile_projects.filter((row) => same(row.name, fields.name)); exact = keyMatches.some(row=>same(row.description,fields.description)&&same(lines(row.highlights),fields.highlights));
    } else if(proposal.section==="additional"){
      keyMatches=profile.additional_profile_sections.filter(row=>same(row.title,fields.heading));
      exact=keyMatches.some(row=>Array.isArray(row.additional_profile_section_items)&&row.additional_profile_section_items.some(item=>same(item.description,fields.description)));
    }
    proposalStates[proposal.id] = exact ? "already-saved" : keyMatches.length ? "conflict" : "new";
  }
  return {
    jobId: job.id,profileId:linked.profileId, sourceFileId:profile.existing_resume_file_id, staleExtraction,
    reviewRevision:staleExtraction?"":String(structured.reviewRevision),
    profileRevision:profile.career_revision,photoId:profile.gcc_photo_file_id??null,packageCode:profile.selected_package_code,regionalIntake:profile.regional_intake,
    coverage:staleExtraction?undefined:readReviewCoverage(structured.coverage),
    findings:staleExtraction?[{code:"engine-update",message:"An improved resume engine is available. Refresh your extracted details before reviewing."}]:findings,
    proposals: extracted, proposalStates, reviewOnlyEmployment:staleExtraction?[]:employmentEvidence(structured.reviewOnlyEmployment), sourceFacts:staleExtraction?[]:sourceFacts(structured.sourceFacts),
    profile: {
      fullName: profile.full_name,
      primaryEmail: profile.primary_email,
      mobileNumber: profile.mobile_number,
      whatsappNumber: profile.whatsapp_number ?? "",
      linkedinUrl: profile.linkedin_url ?? "",
      currentLocation: profile.current_location,
      relocationPreference: profile.relocation_preference,
    },
  };
}
