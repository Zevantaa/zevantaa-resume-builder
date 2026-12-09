import test from "node:test";
import assert from "node:assert/strict";
import { parseResumeReview } from "../src/features/document-generation/resume-review-parser.ts";
import { reconstructPdfPage } from "../src/features/document-generation/resume-layout.ts";
import { docxHeaderLines, mergeDocxHeaders } from "../src/features/document-generation/resume-docx-headers.ts";
test("source contact and table boundaries preserve fields without fabricating facts",()=>{
  const source=mergeDocxHeaders("Example Candidate\nEngineer\nLanguages\n• English\n• Hindi | PROFILE\nExample profile.\nCapabilities\nSQL | Reporting\nEducation and Training\nBPT | Example University | 2020 | 7.8/10 CGPA\nSafety workshop\nCertificates\nCIPP/E\nDeclaration\nI declare this accurate.",["London, UK • candidate(at)example.com","Mobile +44 7700 900010"]);
  const draft=parseResumeReview(source);
  assert.equal(draft.sourceFacts.find(f=>f.field==="fullName").value,"Example Candidate");
  assert.equal(draft.sourceFacts.find(f=>f.field==="email").value,"candidate(at)example.com");
  assert.equal(draft.sourceFacts.find(f=>f.field==="phone").value,"+44 7700 900010");
  assert.deepEqual(draft.proposals.filter(p=>p.section==="languages").map(p=>p.fields.name),["English","Hindi"]);
  assert.equal(draft.proposals.find(p=>p.section==="summary").fields.text,"Example profile.");
  assert.deepEqual(draft.proposals.filter(p=>p.section==="skills").map(p=>p.fields.name),["SQL","Reporting"]);
  assert.equal(draft.proposals.find(p=>p.section==="education").fields.gradeResult,"7.8/10 CGPA");
  assert.ok(draft.sourceFacts.some(f=>f.field==="certificateName"&&f.value==="Safety workshop"));
  assert.ok(draft.sourceFacts.some(f=>f.field==="certificateName"&&f.value==="CIPP/E"));
});
test("PDF skill table preserves cell boundaries using coordinates",()=>{
  const glyph=(str,x,y,width)=>({str,transform:[10,0,0,10,x,y],width,height:10});
  const text=reconstructPdfPage([glyph("Skills",50,100,30),glyph("Data analysis",50,80,55),glyph("SQL",220,80,15),glyph("Reporting",390,80,40),glyph("Education",50,60,45)]);
  assert.deepEqual(parseResumeReview(text).proposals.filter(p=>p.section==="skills").map(p=>p.fields.name),["Data analysis","SQL","Reporting"]);
});
test("bounded ZIP header reader handles internal XML and refuses malformed archive",()=>{
  const name=Buffer.from("word/header1.xml"),data=Buffer.from('<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>London &amp; South</w:t></w:r></w:p></w:hdr>');
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(name.length,28);
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(local.length+name.length+data.length,16);
  assert.deepEqual(docxHeaderLines(Buffer.concat([local,name,data,central,name,end])),["London & South"]);
  assert.throws(()=>docxHeaderLines(Buffer.from("invalid")));
});
