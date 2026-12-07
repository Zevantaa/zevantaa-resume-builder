import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudioDraftSnapshot, validateStudioDraft, StudioDraftValidationError } from "../src/features/document-generation/template-studio-draft.ts";

const valid = () => ({
  schemaVersion: 1,
  outputKind: "global-ats-resume",
  title: "Professional Resume",
  pageSize: "A4",
  accentColor: "#0f2042",
  blocks: [
    { kind: "field", field: "identity.fullName", label: "Full Name" },
    { kind: "section", title: "Experience", fields: ["profile.experience"] },
    { kind: "divider" },
  ],
});

test("Template Studio accepts static, typed, known design primitives only", () => {
  const m = validateStudioDraft(valid());
  assert.equal(m.accentColor, "#0F2042");
  assert.equal(m.blocks[1].kind, "section");
  assert.equal(m.outputKind, "global-ats-resume");
});
test("Independent identical drafts produce deterministic immutable content identifiers", () => {
  const a = createStudioDraftSnapshot(valid());
  const b = createStudioDraftSnapshot(valid());
  assert.equal(a.status, "draft");
  assert.equal(a.contentHash, b.contentHash);
  assert.equal(a.id, b.id);
  assert.match(a.contentHash, /^[0-9a-f]{64}$/u);
  assert.notEqual(createStudioDraftSnapshot({ ...valid(), title: "Another Resume" }).id, a.id);
});
test("Reject active JS/HTML, unsafe URLs, unknown output IDs and arbitrary keys", () => {
  for (const mutation of [
    { ...valid(), script: "alert(1)" },
    { ...valid(), title: "<script>alert(1)</script>" },
    { ...valid(), accentColor: "url(https://attacker.invalid/x)" },
    { ...valid(), outputKind: "unauthorized-family" },
    { ...valid(), blocks: [{kind:"field",field:"identity.fullName",html:"<img>"}] },
    { ...valid(), blocks: [{kind:"field",field:"candidate.secret"}] },
    { ...valid(), blocks: [{kind:"field",field:"identity.fullName",label:"Name\nSet-Cookie: hack"}] },
  ]) assert.throws(() => validateStudioDraft(mutation), StudioDraftValidationError);
});
test("Require the identity field in resumes and a body in cover letters", () => {
  assert.throws(() => validateStudioDraft({ ...valid(), blocks: [{ kind:"field",field:"profile.skills" }] }), /identity\.fullName/u);
  assert.throws(() => validateStudioDraft({ ...valid(), outputKind:"germany-anschreiben" }), /letter\.body/u);
  assert.equal(validateStudioDraft({ ...valid(), outputKind:"germany-anschreiben",
    blocks:[{kind:"field",field:"letter.body"}] }).outputKind, "germany-anschreiben");
});
test("Reject unsupported, oversized and malformed manifests", () => {
  for (const mutation of [
    { ...valid(), schemaVersion: 2 },
    { ...valid(), blocks: [] },
    { ...valid(), blocks: Array.from({length:25},()=>({kind:"divider"})) },
    { ...valid(), blocks: [{kind:"section",title:"Skills",fields:["identity.fullName","identity.fullName"]}] },
    { ...valid(), title: "a".repeat(121) },
    { ...valid(), blocks: [{kind:"field",field:"identity.fullName",label:"Click <here>"}] },
  ]) assert.throws(() => validateStudioDraft(mutation), StudioDraftValidationError);
});
