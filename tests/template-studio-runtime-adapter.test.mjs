import assert from "node:assert/strict";
import { test } from "node:test";
import { applyStudioGlobalAtsLayout } from "../src/features/document-generation/template-studio-global-ats-adapter.ts";

const draftId = "studio-draft-sha256-" + "a".repeat(64);
const draft = () => ({
  schemaVersion: 1, outputKind: "global-ats-resume",
  title: "Safe Corporate ATS", pageSize: "LETTER", accentColor: "#0f2042",
  blocks: [
    { kind: "field", field: "identity.fullName" },
    { kind: "section", title: "Work history", fields: ["profile.experience"] },
    { kind: "divider" },
    { kind: "section", title: "Overview", fields: ["profile.summary"] },
  ],
});
const original = () => ({
  sourceProfileId: "11111111-1111-4111-8111-111111111111",
  pageSize: "A4",
  sections: ["identity","availability","summary","experience","education","skills",
    "certifications","projects","languages","additional-facts"].map(id => ({
    id, title: id, blocks: [{ kind: "paragraph", text: "Verified fact: " + id }],
  })),
});
test("Studio changes order but preserves all verified canonical ATS facts and immutable version", () => {
  const canonical = original();
  const result = applyStudioGlobalAtsLayout(canonical, draft(), draftId);
  assert.equal(result.model.sections[0].id, "identity");
  assert.equal(result.model.sections[1].id, "experience");
  assert.equal(result.model.sections[1].title, "Work history");
  assert.equal(result.model.sections[3].id, "summary");
  assert.equal(result.model.pageSize, "LETTER");
  assert.equal(result.theme.accentColor, "#0F2042");
  assert.equal(result.model.templateVersion, "studio-v1:" + draftId);
  for (const section of canonical.sections) {
    assert.equal(result.model.sections.filter(s=>s.id===section.id).length,1);
    const copy=result.model.sections.find(s=>s.id===section.id);
    assert.equal(copy.blocks[0],section.blocks[0],
      "Canonical block identity and candidate facts must remain exact");
  }
  assert.equal(canonical.sections[1].title,"availability","Canonical input must remain immutable");
});
test("Studio rejects wrong family, unsafe draft IDs and incomplete canonical models", () => {
  assert.throws(()=>applyStudioGlobalAtsLayout(original(),{
    ...draft(),outputKind:"germany-anschreiben",
    blocks:[{kind:"field",field:"letter.body"}],
  },draftId),/incompatible/);
  assert.throws(()=>applyStudioGlobalAtsLayout(original(),draft(),"not-a-version"),/incompatible/);
  const incomplete=original();
  incomplete.sections.shift();
  assert.throws(()=>applyStudioGlobalAtsLayout(incomplete,draft(),draftId),/identity/);
});
test("A manifest mentioning only one field cannot remove certifications, projects or extra sections", () => {
  const input={...draft(),blocks:[{kind:"field",field:"identity.fullName"}]};
  const out=applyStudioGlobalAtsLayout(original(),input,draftId);
  assert.equal(out.model.sections.length,10);
  assert.ok(out.model.sections.some(s=>s.id==="certifications"));
  assert.ok(out.model.sections.some(s=>s.id==="projects"));
  assert.ok(out.model.sections.some(s=>s.id==="additional-facts"));
});
