import assert from "node:assert/strict";
import {test} from "node:test";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
test("joins explicit continuation without swallowing independent bullets",()=>{
 const d=parseResumeReview("SKILLS\n• Research &\nDevelopment\n• Financial Analysis\n• Planning and\nExecution");
 assert.deepEqual(d.proposals.map(x=>x.fields.name),["Research & Development","Financial Analysis","Planning and Execution"]);
 assert.deepEqual(d.proposals[0].sourceLines,[2,3]);
});
