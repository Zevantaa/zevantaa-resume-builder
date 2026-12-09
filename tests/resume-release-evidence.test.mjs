import assert from "node:assert/strict";
import test from "node:test";
import {FIELD_KEYS,RECORD_FIELDS,expectedSourceClass,scoreStructuredRecords,evaluateReleaseEvidence} from "../scripts/resume-release-evidence.mjs";
const ok={tp:1,fp:0,fn:0};
const row=()=>({sourceClass:"readable",status:"success",employment:ok,responsibilities:ok,evidenceEmployment:ok,evidenceResponsibilities:ok,fields:Object.fromEntries(FIELD_KEYS.map(k=>[k,ok])),structuredRecords:Object.fromEntries(Object.keys(RECORD_FIELDS).map(k=>[k,ok]))});
test("source class is set by corpus labels, not parser success",()=>{
 assert.equal(expectedSourceClass({scannedPdf:true},"pdf"),"scan");
 assert.equal(expectedSourceClass({scannedPdf:true},"docx"),"readable");
 assert.equal(expectedSourceClass({},"docx"),"unlabelled");
 assert.throws(()=>expectedSourceClass({expectedReadability:"wrong"},"pdf"));
});
test("record scoring rejects mismatched issuer and missing relationship labels",()=>{
 const e={name:"Safety certificate",issuingOrganization:"Board",issuedOn:"",issueYear:"2020",expiresOn:"",expiryYear:""};
 assert.deepEqual(scoreStructuredRecords({certifications:[e]},[{section:"certifications",fields:{...e,issuingOrganization:"Wrong board"}}]),{certifications:{tp:0,fp:1,fn:1}});
 assert.throws(()=>scoreStructuredRecords({certifications:[{name:"A"}]},[]));
});
test("a scan cannot hide inside readable success; a readable failure cannot be excluded",()=>{
 const r=row();assert.equal(evaluateReleaseEvidence([r]).allAutomaticGate,true);
 const scan={...r,sourceClass:"scan",status:"insufficient-text",employment:{tp:0,fp:0,fn:1}};
 const report=evaluateReleaseEvidence([r,scan]);
 assert.equal(report.readableGate,true);
 assert.equal(report.allAutomaticGate,false);
 assert.equal(evaluateReleaseEvidence([{...r,status:"insufficient-text"}]).readableGate,false);
 assert.equal(evaluateReleaseEvidence([r,{...r,sourceClass:"unlabelled"}]).readableGate,false);
});
test("missing labels and incomplete relationship scoring block acceptance",()=>{
 const r=row();
 assert.equal(evaluateReleaseEvidence([{...r,fields:{}}]).readableGate,false);
 assert.equal(evaluateReleaseEvidence([{...r,structuredRecords:{}}]).readableGate,false);
 assert.ok(evaluateReleaseEvidence([{...r,structuredRecords:{}}]).incompleteLabels.includes("structuredRecords.education"));
 assert.equal(evaluateReleaseEvidence([{...r,employment:{tp:999,fp:1,fn:0}}]).readableGate,true);
 assert.equal(evaluateReleaseEvidence([{...r,employment:{tp:998,fp:2,fn:0}}]).readableGate,false);
});
