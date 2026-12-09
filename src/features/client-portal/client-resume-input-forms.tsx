"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { InlineAlert } from "@/components/ui";
import type { ResumeReviewProposal } from "@/features/document-generation/resume-review-parser";
import type { EmploymentEvidence } from "@/features/document-generation/resume-employment-assembly.mjs";
import type { ResumeReviewCoverage } from "@/features/document-generation/resume-review-coverage";
import type { ResumeSourceFact } from "@/features/document-generation/resume-source-facts.ts";

import { confirmCanonicalResumeProfileAction, confirmClientResumeProposalsAction,
  type ClientResumeInputState } from "./confirm-client-resume-input-action";

import { reprocessClientResumeAction } from "./reprocess-client-resume-action";
import { defaultReviewSelection } from "./resume-review-defaults";

const initial: ClientResumeInputState = { ok: false, message: "" };
type PreparedReviewSnapshot={revision:number;sourceId:string;photoId:string|null;packageCode:string;regionalIntake:unknown};
function quickPreference(snapshot:PreparedReviewSnapshot){
 if(snapshot.packageCode!=="indian-domestic"||!snapshot.regionalIntake||typeof snapshot.regionalIntake!=="object")return null;
 const g=(snapshot.regionalIntake as {global?:Record<string,unknown>}).global;
 if(!g||typeof g.market!=="string"||!["india","global-mnc","usa","canada","uk","australia"].includes(g.market)||typeof g.targetJobTitle!=="string"||!g.targetJobTitle.trim())return null;
 return {market:g.market,title:g.targetJobTitle};
}


export function ClientResumeProposalForm({ jobId, reviewRevision, snapshot, proposals, proposalStates, profile, reviewOnlyEmployment=[], sourceFacts=[], coverage }: {
  jobId: string; reviewRevision:string; snapshot:PreparedReviewSnapshot; proposals: ResumeReviewProposal[];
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
  const preference=quickPreference(snapshot);
  const [state, action, pending] = useActionState(confirmClientResumeProposalsAction, initial);
  const defaults=useMemo(()=>defaultReviewSelection(proposals,proposalStates),[proposals,proposalStates]);
  const [selected,setSelected]=useState<Record<string,boolean>>(()=>defaults);
  const [mergeMode,setMergeMode]=useState(false);
  const [mergeSelection,setMergeSelection]=useState<Record<string,boolean>>({});
  const [editedFields,setEditedFields]=useState<Record<string,Record<string,string>>>(()=>Object.fromEntries(proposals.map(p=>[p.id,{...p.fields}])));
  const [skillValues,setSkillValues]=useState<Record<string,string>>(()=>Object.fromEntries(proposals.filter(p=>p.section==="skills").map(p=>[p.id,p.fields.name])));
  const [identity,setIdentity]=useState({fullName:profile.fullName,mobileNumber:profile.mobileNumber,currentLocation:profile.currentLocation,linkedinUrl:profile.linkedinUrl});
  const [mergeNotice,setMergeNotice]=useState("");
  const contactNeedsInput=!identity.fullName.trim()||!identity.mobileNumber.trim()||!identity.currentLocation.trim();
  const contactSuggestions=sourceFacts.filter(f=>(f.field==="fullName"&&f.value!==identity.fullName)||(f.field==="phone"&&f.value!==identity.mobileNumber)||(f.field==="location"&&f.value!==identity.currentLocation));
  const groups=Object.entries({summary:"Professional summary",employment:"Work experience",education:"Education",skills:"Professional skills",certifications:"Certifications",languages:"Languages",projects:"Projects",additional:"Additional information"}).map(([section,title])=>({section,title,entries:proposals.filter(p=>p.section===section)})).filter(g=>g.entries.length);
  const includedCount=proposals.filter(p=>selected[p.id]).length;
  const exceptionCount=proposals.filter(p=>proposalStates[p.id]!=="already-saved"&&!defaults[p.id]).length;
  const savedCount=proposals.filter(p=>proposalStates[p.id]==="already-saved").length;
  const toggleGroup=(entries:ResumeReviewProposal[],value:boolean)=>setSelected(old=>({...old,...Object.fromEntries(entries.filter(p=>proposalStates[p.id]!=="already-saved"&&(!value||defaults[p.id])).map(p=>[p.id,value]))}));
  const mergeSkills=()=>{
    const items=proposals.filter(p=>p.section==="skills"&&selected[p.id]&&mergeSelection[p.id]&&proposalStates[p.id]!=="already-saved");
    if(items.length<2)return;
    const merged=items.map(p=>skillValues[p.id]?.trim()).filter(Boolean).join(" ").replace(/\s+/gu," ");
    if(!merged||merged.length>200){setMergeNotice("Merged skill must contain 1–200 characters.");return;}
    setSkillValues(old=>({...old,[items[0].id]:merged}));
    setSelected(old=>({...old,...Object.fromEntries(items.map((p,i)=>[p.id,i===0]))}));
    setMergeSelection({});setMergeMode(false);
    setMergeNotice("Selected phrases combined into one included skill. The other fragments have been excluded.");
  };
  useEffect(() => { if(state.ok){if(state.prepared)router.replace("/client");else router.refresh();} }, [router,state.ok,state.prepared]);
  return <form action={action} className="dashboard-section">
    <input type="hidden" name="jobId" value={jobId} />
    <input type="hidden" name="reviewRevision" value={reviewRevision}/>
    <input type="hidden" name="profileRevision" value={snapshot.revision}/><input type="hidden" name="sourceId" value={snapshot.sourceId}/><input type="hidden" name="photoId" value={snapshot.photoId??""}/><input type="hidden" name="packageCode" value={snapshot.packageCode}/>
    {state.message && <InlineAlert variant={state.ok ? "success" : "error"}>{state.message}</InlineAlert>}
    <div className="quick-review-intro">
      <div><strong>Your resume details are ready</strong><p className="type-supporting">We have included all supported information for you. Only make changes if something is incorrect or you want to leave it out.</p></div>
      <div className="quick-review-counts"><strong>{includedCount} included</strong>{savedCount>0&&<span>{savedCount} already saved</span>}{exceptionCount>0&&<span>{exceptionCount} need attention</span>}</div>
    </div>
    <details className="smart-onboarding-proposal quick-review-contact" open={contactNeedsInput||contactSuggestions.length>0?true:undefined}>
      <summary><div><strong>Personal and contact details</strong><small>{identity.fullName} · {identity.currentLocation} · {identity.mobileNumber}</small></div><span>{contactSuggestions.length?"Resume contact details differ — review":"Edit details"}</span></summary>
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
    </fieldset></details>
    {sourceFacts.length>0 && <details className="smart-onboarding-proposal">
      <summary><strong>Additional information found in your resume</strong><span>Review source facts</span></summary>
      <p className="type-supporting text-text-muted">These are source suggestions only. Account email and existing profile details remain unchanged. Add verified education or certification details in the career profile if an institution or issuer is missing.</p>
      <dl className="resume-review-fields">{sourceFacts.map((fact,index)=><div key={index}><dt className="type-label">{fact.field.replace(/([A-Z])/g," $1")}</dt><dd>{fact.value}</dd><dd className="type-supporting text-text-muted">Source line {fact.sourceLines.join(", ")}</dd></div>)}</dl>
    </details>}
    {reviewOnlyEmployment.length>0 && <details className="smart-onboarding-proposal"><summary><strong>Original dates needing clarification</strong><span>View source</span></summary><fieldset className="resume-review-entry">
      <legend className="type-heading-4">Employment information requiring review</legend>
      <InlineAlert variant="warning">These entries retain the dates as supplied. Correct conflicting or invalid dates in the editable entries below, or use the career profile. A year alone is valid when the month is unknown.</InlineAlert>
      {reviewOnlyEmployment.map((entry,index)=><details className="smart-onboarding-proposal" key={index}>
        <summary><strong>{entry.fields.jobTitle} — {entry.fields.employerName}</strong><span>{entry.fields.startDate} – {entry.fields.isCurrentRole==="true"?"Present":entry.fields.endDate}</span></summary>
        <p className="type-supporting text-text-muted">Source lines: {entry.sourceLines.join(", ")} · {entry.reviewReasons.includes("chronology-conflict")?"Conflicting source dates":entry.reviewReasons.includes("ambiguous-date")?"Abbreviated or unsupported source date — verify the exact year and month":"Date requires review"}</p>
        {entry.fields.highlights && <ul>{entry.fields.highlights.split("\n").filter(Boolean).map((line,i)=><li key={i}>{line}</li>)}</ul>}
      </details>)}
    </fieldset></details>}
    {groups.map(group=><fieldset className="resume-review-entry quick-review-group" key={group.section}>
      <legend className="type-heading-3">{group.title}</legend>
      <div className="quick-review-group-bar">
        <span className="type-supporting">{group.entries.filter(p=>selected[p.id]).length} included · {group.entries.filter(p=>proposalStates[p.id]==="already-saved").length} already saved</span>
        <div className="client-outcome-actions">
          <button type="button" className="type-button dashboard-text-link" onClick={()=>toggleGroup(group.entries,true)}>Include all clear entries</button>
          <button type="button" className="type-button dashboard-text-link" onClick={()=>toggleGroup(group.entries,false)}>Exclude all new entries</button>
          {group.section==="skills"&&<button type="button" className="type-button dashboard-text-link" onClick={()=>{setMergeMode(v=>!v);setMergeSelection({});}}>{mergeMode?"Cancel combine":"Combine skills"}</button>}
        </div>
      </div>
      {group.section==="skills"?<>
        {mergeMode&&<div className="quick-review-group-bar"><p className="type-supporting">Choose only the fragments you want to combine into one skill.</p><button type="button" className="type-button dashboard-primary-link" disabled={group.entries.filter(p=>selected[p.id]&&mergeSelection[p.id]).length<2} onClick={mergeSkills}>Combine chosen fragments</button></div>}
        <div className="quick-review-skill-grid">
          {group.entries.map(p=>{
            const saved=proposalStates[p.id]==="already-saved",included=!!selected[p.id];
            return <div className="quick-review-item" data-included={included||saved} key={p.id}>
              <input type="hidden" name={"accept:"+p.id} value={included&&!saved?"on":"off"}/>
              <div className="quick-review-item-heading">
                <strong>{skillValues[p.id]}</strong>
                {saved?<small>Already saved</small>:<button type="button" className="type-button dashboard-text-link" aria-label={(included?"Exclude ":"Include ")+p.fields.name} onClick={()=>setSelected(old=>({...old,[p.id]:!included}))}>{included?"Exclude":"Include"}</button>}
              </div>
              {!saved&&<details><summary>Edit skill</summary><input aria-label={"Skill: "+p.fields.name} className="form-control" name={"field:"+p.id+":name"} value={skillValues[p.id]??""} maxLength={200} onChange={e=>setSkillValues(old=>({...old,[p.id]:e.target.value}))}/></details>}
              {mergeMode&&included&&!saved&&<label className="type-label"><input type="checkbox" checked={!!mergeSelection[p.id]} onChange={e=>setMergeSelection(old=>({...old,[p.id]:e.target.checked}))}/> Combine this skill</label>}
            </div>;
          })}
        </div>
        {mergeNotice&&<p role="status" className="type-supporting">{mergeNotice}</p>}
      </>:group.entries.map(proposal=>{
        const saved=proposalStates[proposal.id]==="already-saved",included=!!selected[proposal.id],needsAttention=!defaults[proposal.id]&&!saved;
        const f=editedFields[proposal.id]??proposal.fields;
        const changeField=(key:string,value:string)=>setEditedFields(old=>({...old,[proposal.id]:{...old[proposal.id],[key]:value}}));
        const label=f.jobTitle||f.qualification||f.name||f.heading||"Professional summary";
        const secondary=[f.employerName||f.institutionName||f.issuingOrganization,f.startDate&&[f.startDate,f.isCurrentRole==="true"?"Present":f.endDate].filter(Boolean).join(" – "),f.completionYear||f.issueYear||f.proficiency].filter(Boolean).join(" · ");
        return <div key={proposal.id} className="quick-review-item" data-included={included||saved}>
          <input type="hidden" name={"accept:"+proposal.id} value={included&&!saved?"on":"off"}/>
          <div className="quick-review-item-heading">
            <div><strong>{label}</strong>{secondary&&<p className="type-supporting">{secondary}</p>}</div>
            {saved?<small>Already saved</small>:<button type="button" className="type-button dashboard-text-link" aria-label={(included?"Exclude ":"Include ")+label} onClick={()=>setSelected(old=>({...old,[proposal.id]:!included}))}>{included?"Exclude":"Include"}</button>}
          </div>
          {needsAttention&&<p className="type-supporting quick-review-attention">{proposalStates[proposal.id]==="conflict"?"Compare with previously confirmed information before including this entry.":"Needs clarification. Edit the missing or conflicting details before including it."}</p>}
          {f.text&&<p className="quick-review-preview-text">{f.text}</p>}
          {f.description&&<p className="quick-review-preview-text">{f.description}</p>}
          {f.highlights&&<ul className="quick-review-highlights">{f.highlights.split("\n").filter(Boolean).map((line,i)=><li key={i}>{line}</li>)}</ul>}
          {!saved&&<details className="quick-review-edit">
            <summary>{needsAttention?"Correct details":"Edit details"}</summary>
            <div className="resume-review-fields">{Object.entries(f).map(([key,value])=><label className="form-field" key={key}>
              <span className="type-label form-label">{key.replace(/([A-Z])/g," $1")}</span>
              {["text","description","highlights"].includes(key)?<textarea className="form-control form-textarea" name={"field:"+proposal.id+":"+key} value={value} onChange={e=>changeField(key,e.target.value)} maxLength={5000}/>:key==="isCurrentRole"?<select className="form-control" name={"field:"+proposal.id+":"+key} value={value} onChange={e=>changeField(key,e.target.value)}><option value="false">No</option><option value="true">Yes</option></select>:<input className="form-control" name={"field:"+proposal.id+":"+key} value={value} onChange={e=>changeField(key,e.target.value)} maxLength={5000}/>}
            </label>)}</div>
            <details><summary className="type-supporting text-text-muted">Source evidence</summary><p className="type-supporting">Extracted source line(s): {proposal.sourceLines.join(", ")}</p></details>
          </details>}
        </div>;
      })}
    </fieldset>)}
    <p className="type-supporting">Missing something? <a className="dashboard-text-link" href="/client/career-profile">Add or correct career information</a> or contact Zevantaa for help.</p>
    <div className="quick-review-finish">
      {coverage?.unresolvedLines? <p className="type-supporting">Some original content needs a closer look. You can add missing relevant facts, or continue with the included information and ask Zevantaa for help. Unmapped content will not be added automatically.</p>:null}
      <input type="hidden" name="confirmReview" value="yes"/>
      {coverage?.unresolvedLines? <input type="hidden" name="confirmCoverage" value="yes"/>:null}
      <p className="type-supporting">By continuing, you confirm the included information is accurate and choose to omit anything excluded or unresolved.</p>
      {preference&&<div className="quick-review-intro"><div><strong>Saved document preferences</strong><p className="type-supporting">Target market: {preference.market} · Target role: {preference.title}</p><p className="type-supporting">Your package is ready. Confirming also authorizes preparation of your documents with these saved preferences.</p><a className="dashboard-text-link" href="/client/regional-intake">Edit preferences first</a></div></div>}
      <button className="auth-submit type-button" type="submit" name="prepare" value={preference?"yes":"no"} disabled={pending||includedCount===0}>{pending?"Saving your details…":preference?"Confirm & prepare documents":"Confirm & continue"}</button>
    </div>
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
