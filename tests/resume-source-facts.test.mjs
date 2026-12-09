import test from "node:test";
import assert from "node:assert/strict";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
import {scoreResumeFields,aggregateFieldScores} from "../scripts/resume-field-scoring.mjs";
test("Header source evidence preserves names, email, telephone, location and links without profile mutation",()=>{
 const d=parseResumeReview("Asha Example\nOperations specialist\nPune, India | asha@example.com | +91 00000 12345 | https://www.linkedin.com/in/asha-example/\nSkills\nData analysis");
 const f=Object.fromEntries(d.sourceFacts.map(x=>[x.field,x.value]));
 assert.equal(f.fullName,"Asha Example");assert.equal(f.email,"asha@example.com");assert.equal(f.phone,"+91 00000 12345");assert.equal(f.location,"Pune, India");assert.equal(f.profileUrl,"https://www.linkedin.com/in/asha-example/");
 assert.equal(d.proposals.filter(x=>x.section==="skills").length,1);
});
test("Education date-first columns retain correct institution and year",()=>{
 const d=parseResumeReview("Academic Background\nDiploma Electronics | 2018 | Example Institute");
 const e=d.proposals.find(p=>p.section==="education");
 assert.equal(e.fields.institutionName,"Example Institute");assert.equal(e.fields.completionYear,"2018");
});
test("Incomplete credentials are evidence rather than invented issuers",()=>{
 const d=parseResumeReview("Education\nDiploma Electronics | 2018\nCertifications\nSafety training");
 assert.equal(d.proposals.length,0);
 assert.deepEqual(d.sourceFacts.map(x=>[x.field,x.value]),[["qualification","Diploma Electronics"],["educationYear","2018"],["certificateName","Safety training"]]);
});
test("Field scoring counts missing expected facts and unexpected proposals without assuming unknown fields",()=>{
 const d=parseResumeReview("Skills\nData analysis, Reporting");
 const s=scoreResumeFields({skills:["Data analysis","SQL"],email:[]},d);
 assert.deepEqual(s.skills,{tp:1,fp:1,fn:1});assert.deepEqual(s.email,{tp:0,fp:0,fn:0});assert.equal(s.languages,undefined);
 assert.equal(aggregateFieldScores([{fields:s}]).skills.recall,.5);
});
