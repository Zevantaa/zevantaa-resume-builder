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
