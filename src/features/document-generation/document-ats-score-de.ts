import { assessExtractedResumeDocument, type DocumentAtsAssessment } from "./document-ats-score.ts";

/**
 * Opt-in, German-language document-ATS assessment.
 *
 * The production v1 scorer is intentionally unchanged. A distinct algorithm
 * version is required because equivalent German section headings and dates
 * were previously under-detected. Text below is normalized only for scoring;
 * it is never written into the candidate's resume or stored as source text.
 * Scores remain indicative, not a prediction of any third-party ATS.
 */
export const GERMAN_DOCUMENT_ATS_ALGORITHM_VERSION = "zevantaa-document-ats-de-v1";

const HEADINGS: Readonly<Record<string, string>> = {
  "kurzprofil": "Professional Profile",
  "profil": "Professional Profile",
  "berufliches profil": "Professional Profile",
  "zusammenfassung": "Professional Profile",
  "berufserfahrung": "Professional Experience",
  "beruflicher werdegang": "Professional Experience",
  "beruflicher werdegang / berufserfahrung": "Professional Experience",
  "berufspraxis": "Professional Experience",
  "berufliche stationen": "Professional Experience",
  "ausbildung": "Education",
  "schulbildung": "Education",
  "studium": "Education",
  "ausbildung und studium": "Education",
  "bildung": "Education",
  "qualifikationen": "Education",
  "kenntnisse": "Core Skills",
  "fachkenntnisse": "Core Skills",
  "kompetenzen": "Core Skills",
  "fähigkeiten": "Core Skills",
  "fertigkeiten": "Core Skills",
  "technische kenntnisse": "Technical Skills",
  "zertifikate": "Certifications",
  "zertifizierungen": "Certifications",
  "weiterbildungen": "Certifications",
  "projekte": "Projects",
  "projektarbeit": "Projects",
  "sprachen": "Languages",
  "sprachkenntnisse": "Languages",
};

const ACTION_VERBS: Readonly<Record<string, string>> = {
  leitete: "led",
  führte: "led",
  verantwortete: "managed",
  koordinierte: "coordinated",
  entwickelte: "developed",
  implementierte: "implemented",
  optimierte: "improved",
  verbesserte: "improved",
  steigerte: "increased",
  reduzierte: "reduced",
  automatisierte: "implemented",
  erstellte: "created",
  konzipierte: "designed",
  betreute: "supported",
  realisierte: "delivered",
  erreichte: "achieved",
  "aufgebaut": "built",
};

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** Convert *observed* German section labels, verbs and dates into recognizable equivalents. */
export function normalizeGermanResumeForAssessment(source: string): string {
  const lines = source.replace(/\r\n?/gu, "\n").split("\n").map((line) => {
    const trimmed = line.trim();
    // An entire-line heading only: never rewrite the candidate's narrative.
    const mapped = HEADINGS[trimmed.toLocaleLowerCase("de")];
    if (mapped) return mapped;
    // Match the actual first German action verb in a bullet, not inferred accomplishments.
    return line.replace(/^(\s*(?:[•·▪◦*-]\s*)?)([\p{L}]+)\b/iu, (match, prefix: string, word: string) => {
      const english = ACTION_VERBS[word.toLocaleLowerCase("de")];
      return english ? `${prefix}${english}` : match;
    });
  });
  const normalized = lines.join("\n")
    .replace(/\b(?:Telefon|Mobiltelefon|Handynummer)\s*:/giu, "Phone:")
    .replace(/\bE-Mail\s*:/giu, "Email:")
    .replace(/\b(?:Anschrift|Wohnort)\s*:/giu, "Location:")
    // Only genuine MM/YYYY dates (valid month/year), not arbitrary slash tokens.
    .replace(/\b(0[1-9]|1[0-2])\/(19\d{2}|20\d{2})\b/gu,
      (_match, month: string, year: string) => `${MONTH_NAMES[Number(month) - 1]} ${year}`)
    .replace(/\b(0[1-9]|[12]\d|3[01])\.(0[1-9]|1[0-2])\.(19\d{2}|20\d{2})\b/gu,
      (_match, day: string, month: string, year: string) => `${day} ${MONTH_NAMES[Number(month) - 1]} ${year}`);
  return normalized;
}

export function assessGermanResumeDocument(input: {
  text: string;
  pageCount: number | null;
  warnings?: { code: string }[];
}): DocumentAtsAssessment {
  const assessment = assessExtractedResumeDocument({
    ...input,
    text: normalizeGermanResumeForAssessment(input.text),
  });
  if (assessment.status !== "ready") return assessment;
  return {
    ...assessment,
    findings: [...assessment.findings,
      "German section labels and explicitly written dates were normalized for document analysis; no missing candidate facts were inferred."],
  };
}
