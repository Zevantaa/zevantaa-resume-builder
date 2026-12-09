"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { InlineAlert } from "@/components/ui";
import type { ResumeReviewProposal } from "@/features/document-generation/resume-review-parser";
import type { EmploymentEvidence } from "@/features/document-generation/resume-employment-assembly.mjs";
import type { ResumeReviewCoverage } from "@/features/document-generation/resume-review-coverage";
import type { ResumeSourceFact } from "@/features/document-generation/resume-source-facts.ts";

import { confirmCanonicalResumeProfileAction, confirmClientResumeProposalsAction,
  type ClientResumeInputState } from "./confirm-client-resume-input-action";

import { reprocessClientResumeAction } from "./reprocess-client-resume-action";

const initial: ClientResumeInputState = { ok: false, message: "" };

export function ClientResumeProposalForm({ jobId, reviewRevision, proposals, proposalStates, profile, reviewOnlyEmployment=[], sourceFacts=[], coverage }: {
  jobId: string; reviewRevision:string; proposals: ResumeReviewProposal[];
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
  const [selected,setSelected]=useState<Record<string,boolean>>({});
  const [skillValues,setSkillValues]=useState<Record<string,string>>(()=>Object.fromEntries(proposals.filter(p=>p.section==="skills").map(p=>[p.id,p.fields.name])));
  const [identity,setIdentity]=useState({fullName:profile.fullName,mobileNumber:profile.mobileNumber,currentLocation:profile.currentLocation,linkedinUrl:profile.linkedinUrl});
  const [mergeNotice,setMergeNotice]=useState("");
  const groups=Object.entries({summary:"Professional summary",employment:"Work experience",education:"Education",skills:"Professional skills",certifications:"Certifications",languages:"Languages",projects:"Projects",additional:"Additional information"}).map(([section,title])=>({section,title,entries:proposals.filter(p=>p.section===section)})).filter(g=>g.entries.length);
  const toggleGroup=(entries:ResumeReviewProposal[],value:boolean)=>setSelected(old=>({...old,...Object.fromEntries(entries.filter(p=>proposalStates[p.id]!=="already-saved"&&(!value||(!p.id.startsWith("correction:")&&proposalStates[p.id]!=="conflict"))).map(p=>[p.id,value]))}));
  const mergeSkills=()=>{
    const items=proposals.filter(p=>p.section==="skills"&&selected[p.id]&&proposalStates[p.id]!=="already-saved");
    if(items.length<2)return;
    const merged=items.map(p=>skillValues[p.id]?.trim()).filter(Boolean).join(" ").replace(/\s+/gu," ");
    if(!merged||merged.length>200){setMergeNotice("Merged skill must contain 1–200 characters.");return;}
    setSkillValues(old=>({...old,[items[0].id]:merged}));
    setSelected(old=>({...old,...Object.fromEntries(items.map((p,i)=>[p.id,i===0]))}));
    setMergeNotice("Selected phrases merged into the first entry. The remaining fragments are deselected; check the combined wording before confirming.");
  };
  useEffect(() => { if (state.ok) router.refresh(); }, [router, state.ok]);
  return <form action={action} className="dashboard-section">
    <input type="hidden" name="jobId" value={jobId} />
    <input type="hidden" name="reviewRevision" value={reviewRevision}/>
    {state.message && <InlineAlert variant={state.ok ? "success" : "error"}>{state.message}</InlineAlert>}
    <p className="type-body text-text-muted">Select only facts you recognize and correct any highlighted value. Unselected entries are ignored; no fact is invented.</p>
    <fieldset className="resume-review-entry">
      <legend className="type-heading-4">Personal and contact details</legend>
      <p className="type-supporting text-text-muted">Confirm the details used across every document. Your sign-in email is shown read-only; contact Zevantaa support to change the Auth-linked address.</p>
      <div className="resume-review-fields">
        <label className="form-field"><span className="type-label form-label">Full name</span><input className="form-control" value={identity.fullName} onChange={e=>setIdentity(old=>({...old,fullName:e.target.value}))} maxLength={160} name="profile:fullName" required /></label>
        <label className="form-field"><span className="type-label form-label">Sign-in email</span><input className="form-control" readOnly value={profile.primaryEmail} /></label>
        <label className="form-field"><span className="type-label form-label">Mobile number</span><input className="form-control" value={identity.mobileNumber} onChange={e=>setIdentity(old=>({...old,mobileNumber:e.target.value}))} maxLength={40} name="profile:mobileNumber" required /></label>
        <label className="form-field"><span className="type-label form-label">WhatsApp number</span><input className="form-control" defaultValue={profile.whatsappNumber} maxLength={40} name="profile:whatsappNumber" /></label>
        <label className="form-field"><span className="type-label form-label">LinkedIn URL</span><input className="form-control" value={identity.linkedinUrl} onChange={e=>setIdentity(old=>({...old,linkedinUrl:e.target.value}))} maxLength={500} name="profile:linkedinUrl" placeholder="https://www.linkedin.com/in/..." type="url" /></label>
        <label className="form-field"><span className="type-label form-label">Current location</span><input className="form-control" value={identity.currentLocation} onChange={e=>setIdentity(old=>({...old,currentLocation:e.target.value}))} maxLength={200} name="profile:currentLocation" required /></label>
        <label className="form-field"><span className="type-label form-label">Relocation preference</span><select className="form-control" defaultValue={profile.relocationPreference} name="profile:relocationPreference" required>
          <option value="not-specified">Not specified</option><option value="open">Open</option><option value="conditional">Conditional</option><option value="not-open">Not open</option>
        </select></label>
      </div>
      <div className="client-outcome-actions">
        {([["fullName","fullName","name"],["mobileNumber","phone","phone number"],["currentLocation","location","location"],["linkedinUrl","profileUrl","LinkedIn address"]] as const).flatMap(([field,kind,label])=>sourceFacts.filter(f=>f.field===kind&&f.value!==identity[field]&&(field!=="linkedinUrl"||/^https:\/\/([a-z0-9-]+\.)?linkedin\.com\//iu.test(f.value))).slice(0,3).map(f=><button className="type-button dashboard-text-link" key={field+f.value} type="button" onClick={()=>setIdentity(old=>({...old,[field]:f.value}))}>Use resume {label}: {f.value}</button>))}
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
    {groups.map(group=><fieldset className="resume-review-entry layout-stack" key={group.section}>
      <legend className="type-heading-3">{group.title} · {group.entries.length}</legend>
      <div className="client-outcome-actions">
        <button type="button" className="type-button dashboard-text-link" onClick={()=>toggleGroup(group.entries,true)}>Select clear entries</button>
        <button type="button" className="type-button dashboard-text-link" onClick={()=>toggleGroup(group.entries,false)}>Clear selection</button>
        {group.section==="skills"&&<button type="button" className="type-button dashboard-text-link" disabled={group.entries.filter(p=>selected[p.id]).length<2} onClick={mergeSkills}>Merge selected skills</button>}
        <span className="type-supporting">{group.entries.filter(p=>selected[p.id]).length} selected</span>
      </div>
      {group.section==="skills"?<>
        <p className="type-supporting text-text-muted">Edit complete skill phrases, deselect unwanted items, or select fragments and merge them. Add new skills using the career editor.</p>
        <div className="resume-review-fields">
          {group.entries.map(p=><div key={p.id} className="layout-stack">
            <label className="type-label"><input type="checkbox" name={"accept:"+p.id} checked={!!selected[p.id]} disabled={proposalStates[p.id]==="already-saved"} onChange={e=>setSelected(old=>({...old,[p.id]:e.target.checked}))}/> {proposalStates[p.id]==="already-saved"?"Already saved":"Include skill"}</label>
            <input aria-label={"Skill: "+p.fields.name} className="form-control" name={"field:"+p.id+":name"} value={skillValues[p.id]??""} maxLength={200} disabled={proposalStates[p.id]==="already-saved"} onChange={e=>setSkillValues(old=>({...old,[p.id]:e.target.value}))}/>
          </div>)}
        </div>
        {mergeNotice&&<p role="status" className="type-supporting">{mergeNotice}</p>}
        <a className="type-button dashboard-text-link" href="/client/career-profile">Add missing skills in Career Profile</a>
      </>:group.entries.map(proposal=><div key={proposal.id} className="resume-review-entry layout-stack">
        <strong>{proposal.fields.jobTitle||proposal.fields.qualification||proposal.fields.name||proposal.fields.heading||"Professional summary"}{proposal.fields.employerName?" — "+proposal.fields.employerName:""}</strong>
        {proposal.id.startsWith("correction:")&&<InlineAlert variant="warning">Verify the missing or conflicting source details before selecting this entry.</InlineAlert>}
        {proposalStates[proposal.id]==="conflict"&&<InlineAlert variant="warning">Compare this with previously confirmed profile information before adding it.</InlineAlert>}
        {proposalStates[proposal.id]==="already-saved"&&<InlineAlert variant="information">Already saved; this entry will not be duplicated.</InlineAlert>}
        <label className="type-label"><input type="checkbox" name={"accept:"+proposal.id} checked={!!selected[proposal.id]} disabled={proposalStates[proposal.id]==="already-saved"} onChange={e=>setSelected(old=>({...old,[proposal.id]:e.target.checked}))}/> Include this entry</label>
        <div className="resume-review-fields">{Object.entries(proposal.fields).map(([key,value])=><label className="form-field" key={key}>
          <span className="type-label form-label">{key.replace(/([A-Z])/g," $1")}</span>
          {["text","description","highlights"].includes(key)?<textarea className="form-control form-textarea" name={"field:"+proposal.id+":"+key} defaultValue={value} maxLength={5000}/>:key==="isCurrentRole"?<select className="form-control" name={"field:"+proposal.id+":"+key} defaultValue={value}><option value="false">No</option><option value="true">Yes</option></select>:<input className="form-control" name={"field:"+proposal.id+":"+key} defaultValue={value} maxLength={5000}/>}
        </label>)}</div>
        <details><summary className="type-supporting text-text-muted">Source evidence</summary><p className="type-supporting">Extracted source line(s): {proposal.sourceLines.join(", ")}</p></details>
      </div>)}
    </fieldset>)}
    <CoverageAcknowledgement coverage={coverage}/>
    <label className="type-body"><input type="checkbox" name="confirmReview" value="yes" required /> I checked the selected details and confirm they are accurate.</label>
    <button className="auth-submit type-button" type="submit" disabled={pending}>{pending ? "Saving..." : "Save confirmed details"}</button>
  </form>;
}

export function ClientCanonicalProfileConfirmation({ jobId, reviewRevision, coverage }: { jobId: string; reviewRevision:string; coverage?: ResumeReviewCoverage }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(confirmCanonicalResumeProfileAction, initial);
  useEffect(() => { if (state.ok) router.refresh(); }, [router, state.ok]);
  return <form action={action} className="dashboard-section">
    <input type="hidden" name="jobId" value={jobId} />
    <input type="hidden" name="reviewRevision" value={reviewRevision}/>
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

export function RefreshResumeReview({jobId,sourceFileId,reviewRevision,stale}:{jobId:string;sourceFileId:string;reviewRevision:string;stale:boolean}){
 const router=useRouter(),attempted=useRef(false);
 const [state,action,pending]=useActionState(reprocessClientResumeAction,initial);
 useEffect(()=>{
   if(!stale||attempted.current)return;
   attempted.current=true;
   const data=new FormData();data.set("jobId",jobId);data.set("sourceFileId",sourceFileId);data.set("reviewRevision",reviewRevision);data.set("confirmReprocess","yes");data.set("automatic","yes");
   startTransition(()=>action(data));
 },[action,stale,jobId,sourceFileId,reviewRevision]);
 useEffect(()=>{if(state.ok)router.refresh();},[router,state.ok]);
 return <form action={action} className="resume-review-entry layout-stack">
   <input type="hidden" name="jobId" value={jobId}/><input type="hidden" name="sourceFileId" value={sourceFileId}/><input type="hidden" name="reviewRevision" value={reviewRevision}/><input type="hidden" name="confirmReprocess" value="yes"/>
   {stale?<InlineAlert variant="information">Your saved extraction predates the latest engine. We are refreshing it before you can confirm details.</InlineAlert>:<p className="type-supporting">Something missing? Re-read the original resume without changing your verified profile.</p>}
   {state.message&&<InlineAlert variant={state.ok?"success":"warning"}>{state.message}</InlineAlert>}
   <button className="type-button dashboard-text-link" disabled={pending} type="submit">{pending?"Refreshing extraction…":"Reprocess original resume"}</button>
 </form>;
}
