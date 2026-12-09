"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";

import { InlineAlert } from "@/components/ui";
import type { ResumeReviewProposal } from "@/features/document-generation/resume-review-parser";
import type { EmploymentEvidence } from "@/features/document-generation/resume-employment-assembly.mjs";
import type { ResumeReviewCoverage } from "@/features/document-generation/resume-review-coverage";
import type { ResumeSourceFact } from "@/features/document-generation/resume-source-facts.ts";

import { confirmCanonicalResumeProfileAction, confirmClientResumeProposalsAction,
  type ClientResumeInputState } from "./confirm-client-resume-input-action";

const initial: ClientResumeInputState = { ok: false, message: "" };

export function ClientResumeProposalForm({ jobId, proposals, proposalStates, profile, reviewOnlyEmployment=[], sourceFacts=[], coverage }: {
  jobId: string; proposals: ResumeReviewProposal[];
  reviewOnlyEmployment?: EmploymentEvidence[];
  sourceFacts?: ResumeSourceFact[];
  coverage?: ResumeReviewCoverage;
  proposalStates: Record<string, "new" | "already-saved" | "conflict">;
  profile: {
    fullName: string; primaryEmail: string; mobileNumber: string; whatsappNumber: string;
    linkedinUrl: string; currentLocation: string;
    relocationPreference: "open" | "not-open" | "conditional" | "not-specified";
  };
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(confirmClientResumeProposalsAction, initial);
  useEffect(() => { if (state.ok) router.refresh(); }, [router, state.ok]);
  return <form action={action} className="dashboard-section">
    <input type="hidden" name="jobId" value={jobId} />
    {state.message && <InlineAlert variant={state.ok ? "success" : "error"}>{state.message}</InlineAlert>}
    <p className="type-body text-text-muted">Select only facts you recognize and correct any highlighted value. Unselected entries are ignored; no fact is invented.</p>
    <fieldset className="resume-review-entry">
      <legend className="type-heading-4">Personal and contact details</legend>
      <p className="type-supporting text-text-muted">Confirm the details used across every document. Your sign-in email is shown read-only; contact Zevantaa support to change the Auth-linked address.</p>
      <div className="resume-review-fields">
        <label className="form-field"><span className="type-label form-label">Full name</span><input className="form-control" defaultValue={profile.fullName} maxLength={160} name="profile:fullName" required /></label>
        <label className="form-field"><span className="type-label form-label">Sign-in email</span><input className="form-control" readOnly value={profile.primaryEmail} /></label>
        <label className="form-field"><span className="type-label form-label">Mobile number</span><input className="form-control" defaultValue={profile.mobileNumber} maxLength={40} name="profile:mobileNumber" required /></label>
        <label className="form-field"><span className="type-label form-label">WhatsApp number</span><input className="form-control" defaultValue={profile.whatsappNumber} maxLength={40} name="profile:whatsappNumber" /></label>
        <label className="form-field"><span className="type-label form-label">LinkedIn URL</span><input className="form-control" defaultValue={profile.linkedinUrl} maxLength={500} name="profile:linkedinUrl" placeholder="https://www.linkedin.com/in/..." type="url" /></label>
        <label className="form-field"><span className="type-label form-label">Current location</span><input className="form-control" defaultValue={profile.currentLocation} maxLength={200} name="profile:currentLocation" required /></label>
        <label className="form-field"><span className="type-label form-label">Relocation preference</span><select className="form-control" defaultValue={profile.relocationPreference} name="profile:relocationPreference" required>
          <option value="not-specified">Not specified</option><option value="open">Open</option><option value="conditional">Conditional</option><option value="not-open">Not open</option>
        </select></label>
      </div>
    </fieldset>
    {sourceFacts.length>0 && <details className="smart-onboarding-proposal">
      <summary><strong>Additional information found in your resume</strong><span>Review source facts</span></summary>
      <p className="type-supporting text-text-muted">These are source suggestions only. Account email and existing profile details remain unchanged. Add verified education or certification details in the career profile if an institution or issuer is missing.</p>
      <dl className="resume-review-fields">{sourceFacts.map((fact,index)=><div key={index}><dt className="type-label">{fact.field.replace(/([A-Z])/g," $1")}</dt><dd>{fact.value}</dd><dd className="type-supporting text-text-muted">Source line {fact.sourceLines.join(", ")}</dd></div>)}</dl>
    </details>}
    {reviewOnlyEmployment.length>0 && <fieldset className="resume-review-entry">
      <legend className="type-heading-4">Employment information requiring review</legend>
      <InlineAlert variant="warning">These entries retain the dates as supplied. Correct conflicting or invalid dates in the editable entries below, or use the career profile. A year alone is valid when the month is unknown.</InlineAlert>
      {reviewOnlyEmployment.map((entry,index)=><details className="smart-onboarding-proposal" key={index}>
        <summary><strong>{entry.fields.jobTitle} — {entry.fields.employerName}</strong><span>{entry.fields.startDate} – {entry.fields.isCurrentRole==="true"?"Present":entry.fields.endDate}</span></summary>
        <p className="type-supporting text-text-muted">Source lines: {entry.sourceLines.join(", ")} · {entry.reviewReasons.includes("chronology-conflict")?"Conflicting source dates":entry.reviewReasons.includes("ambiguous-date")?"Abbreviated or unsupported source date — verify the exact year and month":"Date requires review"}</p>
        {entry.fields.highlights && <ul>{entry.fields.highlights.split("\n").filter(Boolean).map((line,i)=><li key={i}>{line}</li>)}</ul>}
      </details>)}
    </fieldset>}
    {proposals.map((proposal) => <details className="smart-onboarding-proposal" key={proposal.id}
      open={proposalStates[proposal.id] === "conflict" || proposal.id.startsWith("correction:")}>
      <summary><strong>{proposal.section.replace(/-/g, " ")}</strong>
        <span>{proposalStates[proposal.id] === "already-saved" ? "Already saved" :
          proposalStates[proposal.id] === "conflict" ? "Needs a closer look" : proposal.id.startsWith("correction:") ? "Correction required" : "Review and confirm"}</span></summary>
      <fieldset className="resume-review-entry">
      <legend className="type-heading-4">{proposal.section}: source line {proposal.sourceLines.join(", ")}</legend>
      {proposal.id.startsWith("correction:") && <InlineAlert variant="warning">This entry contains incomplete or conflicting source information. Enter only verified corrections before selecting it. Dates may be YYYY or YYYY-MM for employment; do not invent dates, institutions or issuers.</InlineAlert>}
      {proposalStates[proposal.id] === "conflict" && <InlineAlert variant="warning">This appears to conflict with a previously confirmed {proposal.section} entry. Leave it unselected to preserve the saved fact, or correct and confirm it as an additional entry.</InlineAlert>}
      {proposalStates[proposal.id] === "already-saved" && <InlineAlert variant="information">This fact already exists in your saved structured profile and will not be duplicated.</InlineAlert>}
      <label className="type-label"><input disabled={proposalStates[proposal.id] === "already-saved"} type="checkbox" name={`accept:${proposal.id}`} /> Confirm this entry</label>
      <div className="resume-review-fields">{Object.entries(proposal.fields).map(([key, value]) => <label className="form-field" key={key}>
        <span className="type-label form-label">{key.replace(/([A-Z])/g, " $1")}</span>
        {["text", "description", "highlights"].includes(key)
          ? <textarea className="form-control form-textarea" name={`field:${proposal.id}:${key}`} defaultValue={value} maxLength={5000} />
          : <input className="form-control" name={`field:${proposal.id}:${key}`} defaultValue={value} maxLength={5000} />}
      </label>)}</div>
      </fieldset>
    </details>)}
    <CoverageAcknowledgement coverage={coverage}/>
    <label className="type-body"><input type="checkbox" name="confirmReview" value="yes" required /> I checked the selected details and confirm they are accurate.</label>
    <button className="auth-submit type-button" type="submit" disabled={pending}>{pending ? "Saving..." : "Save confirmed details"}</button>
  </form>;
}

export function ClientCanonicalProfileConfirmation({ jobId, coverage }: { jobId: string; coverage?: ResumeReviewCoverage }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(confirmCanonicalResumeProfileAction, initial);
  useEffect(() => { if (state.ok) router.refresh(); }, [router, state.ok]);
  return <form action={action} className="dashboard-section">
    <input type="hidden" name="jobId" value={jobId} />
    {state.message && <InlineAlert variant={state.ok ? "success" : "error"}>{state.message}</InlineAlert>}
    <CoverageAcknowledgement coverage={coverage}/>
    <label className="type-body"><input type="checkbox" name="confirmCanonical" value="yes" required /> I reviewed my saved career profile and confirm its employment, education, or project facts are complete and accurate.</label>
    <button className="auth-submit type-button" type="submit" disabled={pending}>{pending ? "Checking..." : "Confirm saved career profile"}</button>
  </form>;
}

function CoverageAcknowledgement({coverage}:{coverage?:ResumeReviewCoverage}){
  if(!coverage?.unresolvedLines)return null;
  return <label className="type-body"><input type="checkbox" name="confirmCoverage" value="yes" required /> I compared the unmapped parts with my original resume and have added any missing relevant facts or chosen to omit them.</label>;
}
export function SourceReviewPanel({sourceFileId,coverage}:{sourceFileId:string;coverage?:ResumeReviewCoverage}){
  return <section className="resume-review-entry layout-stack" aria-label="Original resume and extraction coverage">
    <div><strong>Compare with your original resume</strong><p className="type-supporting">Open your private original separately to verify every section. Scanned pages must be read manually. The system does not guess unreadable content.</p></div>
    <a className="type-button dashboard-text-link" href={"/client/source-resume/download?source="+encodeURIComponent(sourceFileId)}>Download original resume</a>
    {coverage&&<><p className="type-supporting">{coverage.mappedLines} mapped lines · {coverage.evidenceLines} evidence-only lines · {coverage.unresolvedLines} unmapped lines. These counts do not measure accuracy.</p>
      {coverage.unresolvedLines>0&&<InlineAlert variant="warning">Some lines were not mapped. Review the original document and add missing relevant details in the career editor before confirming. Source line numbers refer to extracted text, not page numbers.{coverage.unresolvedSample.length>0&&<> Unmapped extracted lines: {coverage.unresolvedSample.join(", ")}{coverage.unresolvedLines>coverage.unresolvedSample.length?" (first 100 shown)":""}.</>}</InlineAlert>}</>}
  </section>;
}
