import assert from "node:assert/strict";
import {test} from "node:test";
import {reconstructPdfPage} from "../src/features/document-generation/resume-layout.ts";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
const glyph=(str,x,y,width)=>({str,transform:[10,0,0,10,x,y],width,height:10});
test("joins adjacent glyph fragments without inserting false spaces",()=>{
 assert.equal(reconstructPdfPage([glyph("Market",10,100,30),glyph("ing",40,100,15),glyph("Strategy",60,100,40)]),"Marketing Strategy");
});
test("separates persistent independent columns",()=>{
 const rows=Array.from({length:5},(_,i)=>[glyph("Left "+i,10,100-i*15,80),glyph("Right "+i,220,100-i*15,80)]).flat();
 assert.equal(reconstructPdfPage(rows),[...Array.from({length:5},(_,i)=>"Left "+i),...Array.from({length:5},(_,i)=>"Right "+i)].join("\n"));
});
test("reads separate month-range line and wrapped responsibility",()=>{
 const d=parseResumeReview("WORK HISTORY\nMarketing Manager | Example Company\n08/2021 – 08/2025\n• Managed campaigns and\nreported results.");
 const e=d.proposals.find(x=>x.section==="employment");
 assert.equal(e.fields.startDate,"2021-08");
 assert.equal(e.fields.endDate,"2025-08");
 assert.equal(e.fields.highlights,"Managed campaigns and reported results.");
});

test("paired headings recover sparse staggered sidebars without reordering the contact header",()=>{
 const glyphs=[glyph("Example Person",10,150,160),glyph("KEY SKILLS",10,130,60),glyph("PROFILE",210,130,45),glyph("Reporting",10,114,60),glyph("Professional summary sentence",210,114,150),glyph("EDUCATION",10,98,65),glyph("PROFESSIONAL EXPERIENCE",210,95,160),glyph("Example College",10,82,80),glyph("Nurse | Example Hospital",210,79,140),glyph("2020-01 – Present",210,64,95),glyph("• Managed patient records.",210,49,150)];
 const text=reconstructPdfPage(glyphs);
 assert.equal(text.split("\n")[0],"Example Person");
 const draft=parseResumeReview(text);
 assert.equal(draft.proposals.find(p=>p.section==="employment").fields.employerName,"Example Hospital");
});
test("preserves date-first table cell boundaries and wraps an aligned employer continuation",()=>{
 const text=reconstructPdfPage([glyph("Work Experience",10,120,100),glyph("Jan 2020 – Present",10,100,90),glyph("Technician | Example",210,100,115),glyph("Services",210,85,50),glyph("• Maintained equipment.",10,65,110)]);
 const job=parseResumeReview(text).proposals.find(p=>p.section==="employment");
 assert.equal(job.fields.jobTitle,"Technician");
 assert.equal(job.fields.employerName,"Example Services");
 assert.equal(job.fields.startDate,"2020-01");
});
