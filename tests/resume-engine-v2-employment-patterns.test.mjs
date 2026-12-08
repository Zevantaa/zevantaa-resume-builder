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
