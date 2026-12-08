import assert from "node:assert/strict";
import {test} from "node:test";
import {segmentSkillPhrases,skillIdentity} from "../src/features/document-generation/resume-skill-phrases.ts";
import {parseResumeReview} from "../src/features/document-generation/resume-review-parser.ts";
test("preserves professional phrases and technical punctuation",()=>{
  assert.deepEqual(segmentSkillPhrases("Digital Marketing Strategy | C++ | C# | .NET | SAP S/4HANA | Research & Development | SEO (technical, on-page)"),["Digital Marketing Strategy","C++","C#",".NET","SAP S/4HANA","Research & Development","SEO (technical, on-page)"]);
});
test("recognizes competency headings and preserves uppercase acronyms",()=>{
  const draft=parseResumeReview("CORE COMPETENCIES\nDigital Marketing Strategy | Business Development\nSEO\nMicrosoft Excel\nMS Excel");
  assert.deepEqual(draft.proposals.filter(x=>x.section==="skills").map(x=>x.fields.name),["Digital Marketing Strategy","Business Development","SEO","Microsoft Excel"]);
  assert.deepEqual(draft.proposals.at(-1).sourceLines,[4,5]);
});
test("unknown phrases are not fragmented and aliases are conservative",()=>{
  assert.deepEqual(segmentSkillPhrases("Novel Industrial Process Optimization"),["Novel Industrial Process Optimization"]);
  assert.equal(skillIdentity("MS Excel"),skillIdentity("Microsoft Excel"));
  assert.notEqual(skillIdentity("Java"),skillIdentity("JavaScript"));
});
