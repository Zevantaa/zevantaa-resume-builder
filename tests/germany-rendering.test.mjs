import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { test } from "node:test";

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
  if (specifier.startsWith("@/features/")) return nextResolve(new URL(`../src/features/${specifier.slice(11)}.ts`, import.meta.url).href, context);
  if (specifier.startsWith("@/types/")) return nextResolve(new URL(`../src/types/${specifier.slice(8)}.ts`, import.meta.url).href, context);
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.endsWith(".ts") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
  return nextResolve(specifier, context);
} });
const { buildGermanyLebenslauf, buildGermanyAnschreiben } = await import("../src/features/document-generation/germany-documents.ts");
const { renderPdfDocument } = await import("../src/features/document-generation/pdf/render-pdf.ts");
const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { renderGermanyDocument } = await import("../src/features/document-generation/render-germany-document.ts");
const { renderBalancedGermanyResume } = await import("../src/features/document-generation/germany-pagination.ts");
const { resolveGermanyEntitlement, GERMANY_PACKAGE_PROPOSALS } = await import("../src/features/document-generation/germany-entitlements.ts");
const { isDownloadableClientDocument } = await import("../src/features/client-portal/client-document-access.ts");

function fixture(count = 2) {
  return { canGenerate: true, findings: [], data: {
    sourceProfileId: "fictional-germany-qa", sourceUpdatedAt: "2026-12-07T00:00:00Z",
    identity: { fullName: "Mara Müller", primaryEmail: "fictional@example.invalid", mobileNumber: "+49 000 000000",
      currentLocation: "Berlin", relocationPreference: "not-specified" },
    packageContext: { selectedPackage: "indian-domestic", targetMarkets: ["indian-domestic"] },
    professionalSummary: { text: "Entwicklerin mit Erfahrung in Datenanalyse und Softwaretests.", source: "candidate-supplied" },
    employment: Array.from({ length: count }, (_, i) => ({ id: `job-${i}`, sortOrder: i,
      jobTitle: `Entwicklerin ${i}`, employerName: `Fiktive Firma ${i}`, startDate: `${2025-i}-01`, endDate: `${2025-i}-12`, currentRole: false,
      description: "Entwickelte Anwendungen und betreute dokumentierte Testverfahren.",
      highlights: ["Implementierte automatisierte Tests.", "Koordinierte die Fehleranalyse."] })),
    education: [{ id: "degree", qualification: "Informatik", institutionName: "Fiktive Hochschule", completionYear: 2010, highlights: [] }],
    skills: [{ name: "TypeScript" }, { name: "Datenanalyse" }], certifications: [], languages: [], projects: [], additionalSections: [],
  } };
}
const intake = (language) => ({ language, targetJobTitle: "Softwareentwicklerin", gapReviews: [], germanCefr: "C1", englishCefr: "B2",
  letter: { recipientLines: ["Fiktive Firma", "Personalabteilung", "Beispielstraße 1", "10115 Berlin"], city: "Berlin", date: "2026-12-07",
    subject: "Bewerbung als Softwareentwicklerin", salutation: "Sehr geehrte Damen und Herren,",
    paragraphs: ["Ich bewerbe mich auf die ausgeschriebene Stelle als Softwareentwicklerin.",
      "In meiner bisherigen Tätigkeit entwickelte ich Anwendungen und implementierte automatisierte Tests.",
      "Über die Gelegenheit zu einem persönlichen Gespräch freue ich mich."] } });

async function inspect(output, filename) {
  const bytes = output.model.title.endsWith("Lebenslauf") ? await renderBalancedGermanyResume(output.model, output.theme) : await renderPdfDocument(output.model, output.theme);
  const task = getDocument({ data: new Uint8Array(bytes), disableFontFace: true, isEvalSupported: false });
  const pdf = await task.promise;
  const pages = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      assert.ok(Math.abs(page.view[2] - 595.28) < 1);
      assert.ok(Math.abs(page.view[3] - 841.89) < 1);
      const content = await page.getTextContent();
      const items = content.items.filter(item => "str" in item && item.str.trim());
      if (filename.includes("15-resume") && i === pdf.numPages) {
        const ys = items.map(item => item.transform[5]);
        assert.ok((Math.max(...ys) - Math.min(...ys)) / page.view[3] >= 0.4, "Extensive profile must not strand a sparse final page");
      }
      assert.ok(items.length > 3, `empty page ${i}`);
      for (const item of items) {
        assert.ok(item.transform[4] >= 47 && item.transform[4] + item.width <= 549, `horizontal clipping: ${item.str}`);
        assert.ok(item.transform[5] >= 45 && item.transform[5] <= 802, `vertical clipping: ${item.str}`);
      }
      pages.push(items.map(item => item.str).join(" "));
    }
  } finally { await task.destroy(); }
  if (process.env.GERMANY_QA_ARTIFACTS === "1") {
    await mkdir("output/germany-qa/pdf", { recursive: true });
    await writeFile(`output/germany-qa/pdf/${filename}.pdf`, bytes);
  }
  return pages;
}
for (const language of ["de", "en"]) {
  for (const count of [1, 4, 15]) test(`Germany ${language} ${count} roles: searchable A4 without page clipping`, async () => {
    const mapping = fixture(count);
    const output = buildGermanyLebenslauf(mapping, intake(language), { asOfMonth: "2026-12" });
    const pages = await inspect(output, `${language}-${count}-resume`);
    assert.match(pages.join(" "), /Mara Müller/);
    for (let i = 0; i < count; i++) assert.ok(pages.join(" ").includes(`Fiktive Firma ${i}`));
    assert.ok(pages.join(" ").includes(language === "de" ? "Berufserfahrung" : "Professional Experience"));
  });
  test(`Germany ${language} business letter is one page`, async () => {
    const pages = await inspect(buildGermanyAnschreiben(fixture(), intake(language)), `${language}-letter`);
    assert.equal(pages.length, 1);
    assert.ok(pages[0].includes(language === "de" ? "Mit freundlichen Grüßen" : "Yours sincerely"));
  });
}
test("incomplete profiles and unreviewed timeline gaps fail closed", () => {
  const mapping = fixture(); mapping.canGenerate = false;
  assert.throws(() => buildGermanyLebenslauf(mapping, intake("de"), { asOfMonth: "2026-12" }), /profile/);
  mapping.canGenerate = true;
  mapping.data.employment[1].endDate = "2024-08";
  assert.throws(() => buildGermanyLebenslauf(mapping, intake("de"), { asOfMonth: "2026-12" }), /timeline/);
  const reviewed = intake("de"); reviewed.gapReviews = [{ key: "2024-09/2024-12", reviewed: true }];
  assert.doesNotThrow(() => buildGermanyLebenslauf(mapping, reviewed, { asOfMonth: "2026-12" }));
  assert.ok(!JSON.stringify(buildGermanyLebenslauf(mapping, reviewed, { asOfMonth: "2026-12" })).includes("unemploy"));
});
test("photo consent must match the resolved private file; remote URLs never accepted", () => {
  const regional = intake("de");
  const photograph = { fileId: "photo", dataUri: "https://external.invalid/photo.png" };
  assert.throws(() => buildGermanyLebenslauf(fixture(), regional, { asOfMonth: "2026-12", photograph }), /photograph/);
  regional.photograph = { fileId: "photo", consentedFileId: "old-photo", consentAt: "2026-12-07T00:00:00Z" };
  assert.throws(() => buildGermanyLebenslauf(fixture(), regional, { asOfMonth: "2026-12" }), /photograph/);
  photograph.dataUri = "data:image/png;base64,aGVsbG8=";
  assert.throws(() => buildGermanyLebenslauf(fixture(), regional, { asOfMonth: "2026-12", photograph }), /photograph/);
});

test("render adapter rejects overlong letters without truncating candidate text", async () => {
  const regional = intake("de");
  regional.letter.paragraphs = Array.from({ length: 30 }, () => "Candidate supplied narrative. ".repeat(15));
  await assert.rejects(renderGermanyDocument({ kind: "anschreiben", mapping: fixture(), intake: regional, asOfMonth: "2026-12" }), /exceeds one page/);
  assert.equal(regional.letter.paragraphs.length, 30);
});
test("render adapter uses measured German ATS provenance and does not assess letters as resumes", async () => {
  const result = await renderGermanyDocument({ kind: "lebenslauf", mapping: fixture(), intake: intake("de"), asOfMonth: "2026-12" });
  assert.equal(result.assessment.algorithmVersion, "zevantaa-document-ats-de-v1");
  assert.equal(result.assessment.result.status, "ready");
  const letter = await renderGermanyDocument({ kind: "anschreiben", mapping: fixture(), intake: intake("de"), asOfMonth: "2026-12" });
  assert.equal(letter.pageCount, 1);
  assert.equal(letter.assessment, null);
});
test("letter date must be real, with no silent rollover", () => {
  const regional = intake("de"); regional.letter.date = "2026-02-30";
  assert.throws(() => buildGermanyAnschreiben(fixture(), regional), /letter/);
});
test("Germany standalone and combo proposals grant nothing without an explicit trusted approval", () => {
  for (const proposal of GERMANY_PACKAGE_PROPOSALS) {
    assert.equal(resolveGermanyEntitlement(proposal.code), null);
    const allowed = resolveGermanyEntitlement(proposal.code, [proposal.code]);
    assert.ok(allowed.outputs.includes("germany-lebenslauf"));
    assert.ok(allowed.outputs.includes("germany-anschreiben"));
    assert.equal(new Set(allowed.outputs).size, allowed.outputs.length);
    if (proposal.basePackage) assert.equal(resolveGermanyEntitlement(proposal.basePackage, [proposal.basePackage]), null);
  }
  assert.equal(resolveGermanyEntitlement("unknown", ["unknown"]), null);
  assert.deepEqual(resolveGermanyEntitlement("germany", ["germany"]).outputs, ["germany-lebenslauf", "germany-anschreiben"]);
});
test("Germany private document access requires current ownership, approval, revision and immutable path", () => {
  const document = { id: "d", candidate_profile_id: "p", origin: "generated", status: "available", is_privacy_masked: false,
    file_name_stem: "Fictional", file_record_id: "f", output_kind: "germany-lebenslauf", source_career_revision: 4 };
  const file = { id: "f", candidate_profile_id: "p", purpose: "generated-document", status: "available", access_level: "private",
    mime_type: "application/pdf", file_extension: "pdf", size_bytes: 1000, storage_bucket_name: "candidate-documents-private",
    stored_file_name: "f.pdf", storage_object_key: "p/d/f.pdf" };
  const allowed = (d=document,f=file,id="p",revision=4,approvals=["germany"]) => isDownloadableClientDocument(d,f,id,"germany",revision,approvals);
  assert.equal(allowed(),true);
  assert.equal(allowed(document,file,"p",4,[]),false);
  assert.equal(allowed(document,file,"other"),false);
  assert.equal(allowed(document,file,"p",5),false);
  assert.equal(allowed({...document,status:"superseded"}),false);
  assert.equal(allowed(document,{...file,access_level:"public"}),false);
  assert.equal(allowed(document,{...file,candidate_profile_id:"other"}),false);
  assert.equal(allowed(document,{...file,storage_object_key:"other/d/f.pdf"}),false);
});
test("long names, URLs and a consented formal portrait remain within page geometry", async () => {
  const { default: sharp } = await import("sharp");
  const png = await sharp({ create: { width: 350, height: 450, channels: 3, background: "#cbd5e1" } }).png().toBuffer();
  const mapping = fixture(1);
  mapping.data.identity.fullName = "Mara Müller von Beispiel Langnamige Testperson mit weiterem Familiennamen";
  mapping.data.identity.linkedinUrl = `https://linkedin.com/in/${"long-name-".repeat(10)}`;
  const regional = intake("de"); regional.photograph = { fileId: "photo", consentedFileId: "photo", consentAt: "2026-12-07T00:00:00Z" };
  const output = buildGermanyLebenslauf(mapping, regional, { asOfMonth: "2026-12", photograph: {
    fileId: "photo", dataUri: `data:image/png;base64,${png.toString("base64")}`,
  } });
  await inspect(output, "de-long-header-photo");
});
