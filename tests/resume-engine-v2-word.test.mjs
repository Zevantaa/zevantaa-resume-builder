import assert from "node:assert/strict";
import {test} from "node:test";
import {structuredWordText} from "../src/features/document-generation/resume-word-structure.ts";
test("preserves table cell relationships and list boundaries",()=>{
 assert.equal(structuredWordText("<h1>Education</h1><table><tr><td><p>Bachelor of Arts</p></td><td><p>Example University</p></td></tr></table><h2>Skills</h2><ul><li>Research &amp; Development</li><li>C++</li></ul>"),"Education\nBachelor of Arts | Example University\nSkills\n• Research & Development\n• C++");
});
