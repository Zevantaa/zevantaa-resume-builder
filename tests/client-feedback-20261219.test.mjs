import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.endsWith(".ts") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
  return nextResolve(specifier, context);
} });
const { displayPhone, displayLocation, displayNotice, explicitStatus } = await import("../src/features/document-generation/document-display.ts");
const { mapCandidateProfileToDocumentData } = await import("../src/features/document-generation/profile-mapper.ts");
const { createCoverLetterQaProfile } = await import("../src/features/document-generation/cover-letter-qa-fixture.ts");
const { buildCoverLetterContent, COVER_LETTER_TYPES } = await import("../src/features/document-generation/cover-letters.ts");
const { buildGlobalAtsResumeModel } = await import("../src/features/document-generation/global-ats-resume.ts");
const { buildGccResumeModel } = await import("../src/features/document-generation/gcc-resume.ts");
const { buildEuropeanResumeModel } = await import("../src/features/document-generation/european-resume.ts");
const { buildDomesticResume2, buildDomesticResume4 } = await import("../src/features/document-generation/domestic-resumes.ts");
const profile = () => {
  const p = createCoverLetterQaProfile();
  p.currentLocation = "fictional city";
  p.mobileNumber = "06000000001";
  p.regionalIntake = {version:1, global:{targetJobTitle:"Sales", noticePeriod:"30"}, gcc:{currentResidenceCountry:"india",nationality:"indian",visaWorkStatus:"yes",noticePeriod:"30",targetGccCountry:"uae",relocationAvailability:"yes"}};
  p.workExperience[0].highlights = ["Monthly dashboard reporting."];
  p.projects[0].highlights = ["Monthly dashboard reporting", "Unique delivery"];
  p.skills[0].name = "Project Coordination | |";
  return p;
};
const map = p => mapCandidateProfileToDocumentData(p,"resume");
test("country-informed phone formatting does not guess an unknown country", () => {
  assert.equal(displayPhone("06000000001","india"), "+91 60000 00001");
  assert.equal(displayPhone("06000000001"), "06000000001");
  assert.equal(displayLocation("fictional city","india"),"Fictional City, India");
  assert.equal(displayNotice("30"),"30 days");
  assert.equal(displayNotice("2 months"),"2 months");
  assert.equal(explicitStatus("yes"),undefined);
});
test("normalizes shared contact and deduplicates exact project evidence without changing stored profile", () => {
  const p = profile(), m = map(p);
  assert.equal(m.data.identity.currentLocation,"Fictional City, India");
  assert.equal(m.data.identity.mobileNumber,"+91 60000 00001");
  assert.deepEqual(m.data.projects[0].highlights,["Unique delivery"]);
  assert.equal(m.data.skills[0].name,"Project Coordination");
  assert.equal(p.mobileNumber,"06000000001");
  assert.equal(p.projects[0].highlights.length,2);
});
test("global preserves current role and identifies target separately; GCC suppresses ambiguous visa", () => {
  const m = map(profile()), global = buildGlobalAtsResumeModel(m), gcc = buildGccResumeModel(m).model;
  assert.notEqual(global.sections[0].blocks[0].headline,"Target role: Sales");
  assert.match(JSON.stringify(global),/Target role: Sales/);
  assert.match(JSON.stringify(global),/Notice period: 30 days/);
  assert.match(JSON.stringify(gcc),/Nationality: Indian/);
  assert.doesNotMatch(JSON.stringify(gcc),/Visa \/ work status: yes/);
});
test("domestic 2 contact is emitted once; short lists have no empty additional headings", () => {
  const m = map(profile());
  const d2 = JSON.stringify(buildDomesticResume2(m.data).model);
  assert.equal(d2.split("+91 60000 00001").length-1,1);
  const d4 = buildDomesticResume4(m.data).model;
  assert.ok(d4.sections.every(s=>s.blocks.length>0));
  assert.doesNotMatch(JSON.stringify(d4),/Project Coordination \|/);
});
test("cover letter hooks and closings differ and mobility is prose without unsupported visa claims", () => {
  const m = mapCandidateProfileToDocumentData(profile(),"cover-letter");
  const letters = COVER_LETTER_TYPES.map(t=>buildCoverLetterContent(m,t));
  assert.equal(new Set(letters.map(l=>l.paragraphs[0].text)).size,3);
  assert.equal(new Set(letters.map(l=>l.paragraphs.at(-1).text)).size,3);
  const relocation = JSON.stringify(letters.find(l=>l.type==="international-relocation"));
  assert.match(relocation,/I am targeting opportunities in United Arab Emirates/);
  assert.doesNotMatch(JSON.stringify(letters.find(l=>l.type==="general-corporate")), /Fictional City, India/);
  assert.doesNotMatch(relocation,/Target GCC country:|Relocation availability: yes|Visa \/ work status/);
});
test("EU hides implausible unverified equivalence and mother-tongue CEFR duplication without assigning new levels", () => {
  const p=profile();
  p.education[0].qualification="Master of Business Administration";
  p.regionalIntake.eu={motherTongue:"English",eqf:[{educationId:p.education[0].id,level:1,verificationBasis:"Unreviewed"}],
    cefr:[{language:"English",listening:"A1",reading:"A1",spokenInteraction:"B1",spokenProduction:"B1",writing:"A2"}]};
  const model=buildEuropeanResumeModel(map(p)).model;
  assert.doesNotMatch(JSON.stringify(model),/EQF level 1|EQF level 7|"kind":"cefr-assessment"/);
  assert.match(JSON.stringify(model),/Mother tongue: English/);
});
