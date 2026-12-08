import test from "node:test";
import assert from "node:assert/strict";
import {isEmploymentDate,employmentPeriodOrdered} from "../src/features/document-generation/employment-date.ts";
import {reviewedEntries} from "../src/features/document-generation/resume-review-validation.ts";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
for(const [start,end,valid] of [["2020","2024",true],["2024-12","2024",true],["2024","2024-01",true],["2024-12","2024-01",false],["2025","2024-12",false]]){
 test("Mixed precision chronology "+start+" / "+end,()=>assert.equal(employmentPeriodOrdered(start,end),valid));
}
test("Date syntax rejects impossible months and incomplete years",()=>{
 for(const value of ["0000","2024-00","2024-13","24","2024-1","2024-01-01"])assert.equal(isEmploymentDate(value),false);
 for(const value of ["2024","2024-01","1000","9999"])assert.equal(isEmploymentDate(value),true);
});
test("Valid year-level date reaches explicit reviewed fields without inferred month",()=>{
 const [proposal]=parseResumeReview("Employment History\nAnalyst | Example Company | 2020 – 2024").proposals;
 const form=new FormData();form.set("accept:"+proposal.id,"on");
 for(const [key,value] of Object.entries(proposal.fields))form.set("field:"+proposal.id+":"+key,value);
 assert.equal(reviewedEntries(form,[proposal])[0].fields.startDate,"2020");
 assert.equal(reviewedEntries(form,[proposal])[0].fields.endDate,"2024");
 form.set("field:"+proposal.id+":startDate","2025");
 assert.equal(reviewedEntries(form,[proposal]),null);
});
