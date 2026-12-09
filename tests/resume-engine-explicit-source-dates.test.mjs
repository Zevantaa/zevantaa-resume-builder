import assert from "node:assert/strict";
import test from "node:test";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
import {buildReviewProposals} from "../src/features/document-generation/resume-correction-proposals.ts";
import {reviewedEntries} from "../src/features/document-generation/resume-review-validation.ts";

test("role-first employment preserves employer, date and trailing location",()=>{
  const d=parseResumeReview("Experience\nOperations Manager\nExample@Home 08/2021 - 08/2025 Fictional City\n• Managed verified work.");
  const [p]=d.proposals.filter(p=>p.section==="employment");
  assert.deepEqual(p.fields,{jobTitle:"Operations Manager",employerName:"Example@Home",location:"Fictional City",startDate:"2021-08",endDate:"2025-08",isCurrentRole:"false",highlights:"Managed verified work.",description:""});
});
test("abbreviated year is review-only and must be explicitly corrected",()=>{
  const d=parseResumeReview("Experience\nSEO Executive | Example Services | March 23 - Jan 24\n• Prepared verified reports.");
  assert.equal(d.proposals.filter(p=>p.section==="employment").length,0);
  const [r]=d.reviewOnlyEmployment;
  assert.deepEqual(r.reviewReasons,["ambiguous-date"]);
  assert.equal(r.fields.startDate,"March 23");
  assert.equal(r.fields.endDate,"Jan 24");
  assert.equal(r.fields.highlights,"Prepared verified reports.");
  const [proposal]=buildReviewProposals(d);
  assert.ok(proposal.id.startsWith("correction:"));
  const f=new FormData();f.set("accept:"+proposal.id,"on");
  for(const [k,v] of Object.entries(proposal.fields))f.set("field:"+proposal.id+":"+k,v);
  assert.equal(reviewedEntries(f,[proposal]),null);
  f.set("field:"+proposal.id+":startDate","2023-03");
  f.set("field:"+proposal.id+":endDate","2024-01");
  assert.equal(reviewedEntries(f,[proposal])[0].fields.highlights,"Prepared verified reports.");
});
test("bullet narrative with explicit employer, role and period preserves wrapped prose",()=>{
  const d=parseResumeReview("Experience\n• Worked with Example Company as an SEO Executive from Feb\n2022 to Jan 2023 – SEO and reporting,\nwebsite optimization.\n• Working with Other Company as Digital Marketer from May 2024 to Present – Verified planning.");
  const jobs=d.proposals.filter(p=>p.section==="employment");
  assert.equal(jobs.length,2);
  assert.equal(jobs[0].fields.employerName,"Example Company");
  assert.equal(jobs[0].fields.jobTitle,"SEO Executive");
  assert.equal(jobs[0].fields.startDate,"2022-02");
  assert.equal(jobs[0].fields.description,"SEO and reporting, website optimization.");
  assert.equal(jobs[1].fields.jobTitle,"Digital Marketer");
  assert.equal(jobs[1].fields.isCurrentRole,"true");
});
test("exact day source date is retained for correction; no day precision is silently discarded",()=>{
  const d=parseResumeReview("Experience\n• Worked with Example Company as Analyst from 23rdApril’ 2019 To April 2020 – Verified reporting.");
  assert.equal(d.proposals.length,0);
  const [r]=d.reviewOnlyEmployment;
  assert.equal(r.fields.startDate,"23rdApril’ 2019");
  assert.equal(r.fields.endDate,"2020-04");
  assert.deepEqual(r.reviewReasons,["ambiguous-date"]);
});
test("a dated task without explicit role and employer is not converted into employment",()=>{
  const d=parseResumeReview("Experience\n• Worked with customers from March 2020 to Present – Verified reporting.");
  assert.equal(d.proposals.filter(p=>p.section==="employment").length,0);
});
