import assert from "node:assert/strict";
import {test} from "node:test";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
test("recognizes spaced headings and separate degree and institution",()=>{
 const d=parseResumeReview("Example Candidate\nE D U C A T I O N\nBachelor of Commerce\nExample University\nSKILLS\nFinancial Analysis");
 assert.equal(d.proposals.find(x=>x.section==="education").fields.institutionName,"Example University");
 assert.deepEqual(d.coverage.unresolved,[1]);
 assert.deepEqual(d.coverage.headings,[2,5]);
 assert.deepEqual(d.coverage.mapped,[3,4,6]);
});
test("ambiguous content is accounted for rather than invented",()=>{
 const d=parseResumeReview("EDUCATION\nBachelor of Science\nUnclear entry");
 assert.equal(d.proposals.length,0);
 assert.deepEqual(d.coverage.evidence,[2]);
 assert.deepEqual(d.coverage.unresolved,[3]);
 assert.deepEqual(d.sourceFacts.map(f=>f.value),["Bachelor of Science"]);
});
