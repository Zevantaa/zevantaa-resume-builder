import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { buildTemplateStudioPreviewModel } from "../src/features/document-generation/template-studio-preview-model.ts";

const sample=()=>({schemaVersion:1,outputKind:"global-ats-resume",title:"Resume Draft",
  pageSize:"A4",accentColor:"#0F2042",blocks:[
    {kind:"field",field:"identity.fullName",label:"Candidate"},
    {kind:"section",title:"Experience",fields:["profile.experience","profile.education"]},
    {kind:"divider"},
  ]});
test("Preview model contains fictional facts, not arbitrary manifest-provided content",()=>{
  const {model,accentColor}=buildTemplateStudioPreviewModel(sample());
  assert.equal(accentColor,"#0F2042");
  assert.equal(model.pageSize,"A4");
  assert.ok(model.sections.length >= 7, "Preview preserves unmentioned canonical sections");
  assert.equal(model.sections[0].id,"identity");
  assert.equal(model.sections[1].id,"experience");
  assert.ok(model.sections.some(section=>section.id==="skills"));
  const serialized=JSON.stringify(model);
  assert.match(serialized,/Mira Sample/);
  assert.match(serialized,/SAMPLE ONLY/);
  assert.match(serialized,/2023–2026/);
  assert.doesNotMatch(serialized,/example\.com\/profile/u);
});
test("Different static output kinds do not introduce actual candidate facts",()=>{
  const a=buildTemplateStudioPreviewModel({...sample(),outputKind:"germany-anschreiben",
    blocks:[{kind:"field",field:"letter.recipient"},{kind:"field",field:"letter.body"}]});
  assert.match(JSON.stringify(a.model),/Fictional Employer/);
  assert.equal(a.model.templateVersion,"studio-preview-only-v1");
});
test("Invalid design cannot reach the fake-data compiler",()=>{
  assert.throws(()=>buildTemplateStudioPreviewModel({...sample(),blocks:[
    {kind:"field",field:"identity.fullName",url:"https://example.invalid"}]}));
});
test("Admin preview path is guarded, in-memory, and does not publish",()=>{
  const action=readFileSync("src/features/document-generation/preview-template-studio-action.ts","utf8");
  const form=readFileSync("src/features/document-generation/template-studio-draft-form.tsx","utf8");
  const validator=readFileSync("src/features/document-generation/template-studio-preview-validation.ts","utf8");
  assert.match(action,/requireApplicationRole\("admin"\)/u);
  assert.match(action,/renderAndValidateStudioPreview/u);
  assert.match(validator,/renderPdfDocument/u);
  assert.match(validator,/pdf\.numPages/u);
  assert.match(validator,/getTextContent/u);
  assert.doesNotMatch(action,/createSupabaseAdminClient|\.insert\(|\.update\(|publishTemplate/u);
  assert.match(form,/Preview fictional PDF/u);
  assert.match(form,/zevantaa-fictional-template-preview\.pdf/u);
});
