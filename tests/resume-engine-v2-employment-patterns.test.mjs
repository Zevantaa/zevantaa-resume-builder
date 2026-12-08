import test from "node:test";
import assert from "node:assert/strict";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
const employment=text=>parseResumeReview("Work Experience\n"+text).proposals.filter(p=>p.section==="employment");
for(const header of [
 "Nurse | City Hospital | Jan 2020 – Mar 2024",
 "City Hospital | Nurse | Jan 2020 – Mar 2024",
 "Jan 2020 – Mar 2024 | City Hospital | Nurse",
 "Jan 2020 – Mar 2024\nCity Hospital\nNurse",
 "Nurse\nCity Hospital\nJan 2020 – Mar 2024"
]){
 test("Employment header: "+header.replaceAll("\n"," / "),()=>{
 const records=employment(header+"\n• Managed patient records");
 assert.equal(records.length,1);
 assert.equal(records[0].fields.jobTitle,"Nurse");
 assert.equal(records[0].fields.employerName,"City Hospital");
 assert.equal(records[0].fields.startDate,"2020-01");
 assert.equal(records[0].fields.endDate,"2024-03");
 assert.equal(records[0].fields.highlights,"Managed patient records");
 });
}
test("Year-only dates must not manufacture canonical months",()=>{
 const draft=parseResumeReview("Work Experience\nNurse | City Hospital | 2020 – 2024");
 assert.equal(draft.proposals.filter(p=>p.section==="employment").length,0);
 assert.ok(draft.coverage.unresolved.includes(2));
});

test("A structurally explicit header does not require occupational keywords",()=>{
 const jobs=employment("Signage fabricator | Example Advertising Services\nJan 2020 – Present\n• Installed acrylic signage.");
 assert.equal(jobs.length,1);
 assert.equal(jobs[0].fields.jobTitle,"Signage fabricator");
 assert.equal(jobs[0].fields.highlights,"Installed acrylic signage.");
});
test("A wrapped responsibility never becomes the next employment title",()=>{
 const jobs=employment("Analyst | First Company | Jan 2019 – Dec 2020\n• Prepared reports and\ncoordinated reviews.\nManager | Second Company | Jan 2021 – Present\n• Led weekly operations.");
 assert.equal(jobs.length,2);
 assert.equal(jobs[0].fields.highlights,"Prepared reports and coordinated reviews.");
 assert.equal(jobs[1].fields.jobTitle,"Manager");
 assert.equal(jobs[1].fields.employerName,"Second Company");
});
test("Source year-level evidence is structured but excluded from canonical proposals",()=>{
 const d=parseResumeReview("Employment History\nSignage fabricator | Example Services\n2020 – 2024\n• Installed signage.");
 assert.equal(d.proposals.filter(p=>p.section==="employment").length,0);
 assert.equal(d.reviewOnlyEmployment.length,1);
 assert.equal(d.reviewOnlyEmployment[0].fields.startDate,"2020");
 assert.equal(d.reviewOnlyEmployment[0].fields.endDate,"2024");
 assert.equal(d.reviewOnlyEmployment[0].fields.highlights,"Installed signage.");
 assert.deepEqual(d.reviewOnlyEmployment[0].reviewReasons,["year-precision"]);
});
test("Contradictory source dates are preserved but cannot be confirmed as canonical",()=>{
 const d=parseResumeReview("Employment History\nEngineer | Example Services\nJan 2022 – Dec 2021\n• Maintained records.");
 assert.equal(d.proposals.filter(p=>p.section==="employment").length,0);
 assert.equal(d.reviewOnlyEmployment[0].fields.startDate,"2022-01");
 assert.equal(d.reviewOnlyEmployment[0].fields.endDate,"2021-12");
 assert.deepEqual(d.reviewOnlyEmployment[0].reviewReasons,["chronology-conflict"]);
});
test("Known section boundaries prevent project headings being attached as achievements",()=>{
 const d=parseResumeReview("Work experiance\nMortgage underwriter | Example Services\nJan 2022 – Present\nHandled credit files and applications.\nSelected project experience\nInternal improvement project: reviewed procedures.");
 const job=d.proposals.find(p=>p.section==="employment");
 assert.equal(job.fields.highlights,"Handled credit files and applications.");
 assert.equal(d.proposals.some(p=>p.section==="projects"),true);
});

test("lowercase action verb after a semicolon remains part of the wrapped responsibility",()=>{
 const jobs=employment("Analyst | Example Company | Jan 2020 – Present\n• Used reporting tools in daily assignments;\nmaintained records for supervisor review.\n• Improved turnaround times.");
 assert.equal(jobs[0].fields.highlights,"Used reporting tools in daily assignments; maintained records for supervisor review.\nImproved turnaround times.");
});
