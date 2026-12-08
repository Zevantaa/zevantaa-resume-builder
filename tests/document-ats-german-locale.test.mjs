import assert from "node:assert/strict";
import { test } from "node:test";
import { assessGermanResumeDocument, normalizeGermanResumeForAssessment,
  GERMAN_DOCUMENT_ATS_ALGORITHM_VERSION } from "../src/features/document-generation/document-ats-score-de.ts";
import { assessExtractedResumeDocument } from "../src/features/document-generation/document-ats-score.ts";

const sample = `Muster Person
Telefon: +49 151 12345678
E-Mail: muster@example.org
Wohnort: Berlin, Deutschland
LinkedIn: linkedin.com/in/muster
Kurzprofil
Projektmanager mit Erfahrung in internationalen Teams.
Berufserfahrung
03/2021 – Heute · Projektleitung bei Beispiel GmbH
• Leitete Projekte mit klar dokumentierter Verantwortung.
• Koordinierte verschiedene internationale Teams.
• Verantwortete ein Projektbudget.
10/2017 – 02/2021 · Projektmanagement
• Entwickelte Prozesse und verbesserte die Qualität.
Ausbildung
Betriebswirtschaft Studium Universität Berlin 09/2013 – 07/2017
Kenntnisse
Projektmanagement | Planung | Kommunikation | Excel | Analyse | Reporting
Zertifikate
Projektmanagement Zertifikat
Sprachkenntnisse
Deutsch C1, Englisch B2`;

test("German analyzer has its own explicit version", () => {
  assert.notEqual(GERMAN_DOCUMENT_ATS_ALGORITHM_VERSION, "zevantaa-document-ats-v1");
});
test("recognizes real German headings, dates, action verbs, and contact labels", () => {
  const normalized = normalizeGermanResumeForAssessment(sample);
  assert.match(normalized, /^Professional Experience$/m);
  assert.match(normalized, /^Education$/m);
  assert.match(normalized, /^Core Skills$/m);
  assert.match(normalized, /Mar 2021/u);
  assert.match(normalized, /Feb 2021/u);
  assert.match(normalized, /• led Projekte/u);
  assert.match(normalized, /Phone: \+49/u);
  assert.doesNotMatch(normalized, /^Unbekannte Berufserfahrung$/m);
});
test("German equivalent receives heading and date recognition without changing existing scorer", () => {
  const regular = assessExtractedResumeDocument({ text: sample, pageCount: 1 });
  const german = assessGermanResumeDocument({ text: sample, pageCount: 1 });
  assert.equal(regular.status, "ready");
  assert.equal(german.status, "ready");
  assert.ok(german.score > regular.score, "The locale-aware score should correct missed German structure");
  assert.equal(german.breakdown.reduce((sum, row) => sum + row.score, 0), german.score);
  assert.ok(german.score <= 100);
});
test("No synthetic achievements, headings, or quality-score floor", () => {
  const weak = "Muster Person\nTelefon: +49 151 12345678\nE-Mail: muster@example.org\n".repeat(5);
  const assessment = assessGermanResumeDocument({ text: weak, pageCount: 1 });
  assert.equal(assessment.status, "ready");
  assert.ok(assessment.score < 93);
  const normalized = normalizeGermanResumeForAssessment("Erfahrung bei einem Unternehmen.\nUnbekannte Angaben.");
  assert.equal(normalized, "Erfahrung bei einem Unternehmen.\nUnbekannte Angaben.");
});
test("No inferred explanation for an unexplained career gap", () => {
  const text = "Berufserfahrung\n01/2019 - 03/2019\n01/2023 - 04/2024";
  const result = normalizeGermanResumeForAssessment(text);
  assert.match(result, /Jan 2019/u);
  assert.match(result, /Jan 2023/u);
  assert.doesNotMatch(result, /Elternzeit|Weiterbildung|Beschäftigungslücke/u);
});
test("Insufficient real text remains unavailable", () => {
  assert.equal(assessGermanResumeDocument({ text: "Lebenslauf", pageCount: 1 }).status, "unavailable");
});
