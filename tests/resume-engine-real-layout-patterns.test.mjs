import assert from "node:assert/strict";
import test from "node:test";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
import {reconstructPdfPage} from "../src/features/document-generation/resume-layout.ts";
const employment=text=>parseResumeReview("Professional Experience\n"+text).proposals.filter(p=>p.section==="employment");
for(const header of [
 "Example Services | Fictional City\nOperations Manager | February 2020 – Present",
 "Operations Manager — Example Services February 2020 – Present",
 "Operations Manager | Example Services (February 2020 – Present)",
 "Example Services February, 2020 – Present\nOperations Manager",
 "Operations Manager February 2020 – Present\nExample Services | Fictional City",
 "Worked as Operations Manager for Example Services (February 2020 – Present)",
 "February 2020 – Present\nOperations Manager\nExample Services"
]){
 test("Alternative source header: "+header.replaceAll("\n"," / "),()=>{
  const jobs=employment(header+"\n• Prepared verified reports.");
  assert.equal(jobs.length,1);
  assert.equal(jobs[0].fields.jobTitle,"Operations Manager");
  assert.equal(jobs[0].fields.employerName,"Example Services");
  assert.equal(jobs[0].fields.startDate,"2020-02");
  assert.equal(jobs[0].fields.isCurrentRole,"true");
  assert.equal(jobs[0].fields.highlights,"Prepared verified reports.");
 });
}
test("A dated action sentence cannot become an invented employment entry",()=>{
 assert.equal(employment("Managed client accounts in 2020 – 2024\nReporting Specialist\n• Prepared records.").length,0);
});
test("Staggered columns preserve each section in its original column",()=>{
 const g=(str,x,y,width)=>({str,transform:[10,0,0,10,x,y],width,height:10});
 const left=["Education","Bachelor of Science","Example University","Skills","SQL","Reporting","Analysis","Languages","English"];
 const right=["Experience","Example Services","Operations Manager","2020 – Present","• Prepared records.","• Reviewed data.","• Verified reports.","• Coordinated teams."];
 const text=reconstructPdfPage([...left.map((s,i)=>g(s,10,150-i*13,Math.min(135,s.length*5))),...right.map((s,i)=>g(s,220,143-i*13,Math.min(190,s.length*5)))]);
 const jobs=parseResumeReview(text).proposals.filter(p=>p.section==="employment");
 assert.equal(jobs.length,1);
 assert.equal(jobs[0].fields.employerName,"Example Services");
 assert.equal(jobs[0].fields.jobTitle,"Operations Manager");
});
