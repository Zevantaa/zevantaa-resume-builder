import type { GermanyIntake } from "@/types/germany-intake";
import type { DocumentDataMappingResult } from "./profile-mapper";
import type { PdfBlock, PdfSection, PdfDocumentModel } from "./pdf/pdf-model";
import type { PdfThemeOverrides } from "./pdf/pdf-theme";
import { reviewGermanyCareerTimeline } from "./germany-career-review";

export const GERMANY_TEMPLATE_VERSION = "germany-master-v0.1-react-1";
const mm = (value: number) => value * 72 / 25.4;
export const GERMANY_THEME: PdfThemeOverrides = {
  pageSize: "A4", margins: { top: mm(16), left: mm(17), right: mm(17), bottom: mm(17) },
  typography: { bodySize: 10, smallSize: 9, heading1Size: 22, heading2Size: 11, lineHeight: 1.35, sectionGap: 12 },
  textColor: "#0F2042", accentColor: "#0F2042", secondaryAccentColor: "#2D6655",
};
const labels = {
  de: { profile: "Kurzprofil", experience: "Berufserfahrung", education: "Ausbildung", skills: "Kenntnisse",
    certifications: "Zertifikate", languages: "Sprachkenntnisse", projects: "Projekte", gaps: "Weitere Zeiträume",
    present: "Heute", nationality: "Staatsangehörigkeit", birth: "Geburtsdatum", birthPlace: "Geburtsort",
    authorization: "Arbeitserlaubnis", notice: "Kündigungsfrist", german: "Deutsch", english: "Englisch",
    closing: "Mit freundlichen Grüßen" },
  en: { profile: "Professional Profile", experience: "Professional Experience", education: "Education", skills: "Skills",
    certifications: "Certifications", languages: "Languages", projects: "Projects", gaps: "Other periods",
    present: "Present", nationality: "Nationality", birth: "Date of birth", birthPlace: "Place of birth",
    authorization: "Work authorization", notice: "Notice period", german: "German", english: "English",
    closing: "Yours sincerely" },
} as const;
const joined = (values: (string | undefined)[]) => values.filter(v => v?.trim()).join(" | ");
const date = (value?: string) => value?.replace(/^(\d{4})-(\d{2})$/, "$2/$1");
const dateRange = (start?: string, end?: string) => [start, end].filter(Boolean).join(" – ");
const paragraph = (text?: string): PdfBlock[] => text?.trim() ? [{ kind: "paragraph", text }] : [];
const section = (id: string, title: string, blocks: PdfBlock[]): PdfSection[] =>
  blocks.length ? [{ id, title, headingStyle: "ruled", blocks }] : [];

export class GermanyDocumentNotReadyError extends Error {
  readonly code: "profile" | "regional" | "timeline" | "photograph" | "letter";
  constructor(code: GermanyDocumentNotReadyError["code"]) {
    super(`Germany document requires client review: ${code}.`);
    this.code = code;
  }
}

/** Pure layout only. The caller must authorize entitlement and the exact confirmed revision.
 * No storage URLs, package decisions or publication side effects belong in this builder.
 */
export function buildGermanyLebenslauf(mapping: DocumentDataMappingResult, intake: GermanyIntake,
  context: { asOfMonth: string; photograph?: { fileId: string; dataUri: string } }):
  { model: PdfDocumentModel; theme: PdfThemeOverrides } {
  const { data } = mapping;
  if (!mapping.canGenerate || !data.identity.fullName.trim() || mapping.findings.some(f =>
    f.code === "incomplete_section_item" || f.code === "inconsistent_current_role")) throw new GermanyDocumentNotReadyError("profile");
  if (!Object.hasOwn(labels, intake.language) || !intake.targetJobTitle.trim()) throw new GermanyDocumentNotReadyError("regional");
  const l = labels[intake.language];
  const timeline = reviewGermanyCareerTimeline(data.employment ?? [], context.asOfMonth);
  if (timeline.uncertainEntryIds.length || timeline.gaps.some(gap =>
    !intake.gapReviews.some(review => review.key === gap.key && review.reviewed))) throw new GermanyDocumentNotReadyError("timeline");
  if (intake.photograph && !context.photograph) throw new GermanyDocumentNotReadyError("photograph");
  if (context.photograph && (!intake.photograph || intake.photograph.fileId !== context.photograph.fileId ||
    intake.photograph.consentedFileId !== context.photograph.fileId || !Number.isFinite(Date.parse(intake.photograph.consentAt)) ||
    !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(context.photograph.dataUri))) throw new GermanyDocumentNotReadyError("photograph");
  const sections: PdfSection[] = [{ id: "identity", blocks: [{ kind: "germany-identity",
    name: data.identity.fullName, headline: intake.targetJobTitle,
    contact: [data.identity.currentLocation, data.identity.primaryEmail, data.identity.mobileNumber, data.identity.linkedinUrl].filter((v): v is string => Boolean(v)),
    details: [[l.nationality, intake.nationality], [l.birth, intake.birthDate], [l.birthPlace, intake.birthPlace],
      [l.authorization, intake.workAuthorization], [l.notice, intake.noticePeriod]].flatMap(([label, value]) => value?.trim() ? [`${label}: ${value}`] : []),
    photoDataUri: context.photograph?.dataUri,
  }] }, ...section("summary", l.profile, paragraph(data.professionalSummary?.text)),
  ...section("experience", l.experience, (data.employment ?? []).map(item => ({ kind: "germany-entry" as const,
    date: dateRange(date(item.startDate), item.currentRole ? l.present : date(item.endDate)), title: item.jobTitle,
    subtitle: joined([item.employerName, item.location]), description: item.description, bullets: item.highlights }))),
  ...section("gaps", l.gaps, timeline.gaps.flatMap(gap => {
    const review = intake.gapReviews.find(item => item.key === gap.key && item.reviewed);
    return review?.explanation?.trim() ? [{ kind: "germany-entry" as const, date: `${date(gap.start)} – ${date(gap.end)}`, title: review.explanation }] : [];
  })),
  ...section("education", l.education, (data.education ?? []).map(item => ({ kind: "germany-entry" as const,
    date: item.completionYear ? String(item.completionYear) : dateRange(date(item.startDate), date(item.endDate)),
    title: item.qualification, subtitle: joined([item.institutionName, item.fieldOfStudy, item.location, item.gradeResult]), bullets: item.highlights }))),
  ...section("skills", l.skills, paragraph((data.skills ?? []).map(item => item.name).join(" · "))),
  ...section("certifications", l.certifications, (data.certifications ?? []).map(item => ({ kind: "paragraph" as const,
    text: joined([item.name, item.issuingOrganization, date(item.issuedOn) ?? (item.issueYear ? String(item.issueYear) : undefined),
      date(item.expiresOn) ?? (item.expiryYear ? String(item.expiryYear) : undefined), item.credentialId, item.credentialUrl]) }))),
  ...section("languages", l.languages, paragraph(joined([...(data.languages ?? []).map(item => joined([item.name, item.proficiency])),
    intake.germanCefr ? `${l.german}: ${intake.germanCefr}` : undefined, intake.englishCefr ? `${l.english}: ${intake.englishCefr}` : undefined]))),
  ...section("projects", l.projects, (data.projects ?? []).map(item => ({ kind: "entry" as const, title: item.name,
    subtitle: joined([item.role, item.url, ...item.technologies]), date: dateRange(date(item.startDate), item.ongoing ? l.present : date(item.endDate)),
    description: item.description, bullets: item.highlights, keepTogether: false }))),
  ...(data.additionalSections ?? []).flatMap(item => section(`additional-${item.id}`, item.title,
    item.items.map(entry => ({ kind: "entry" as const, title: entry.heading, subtitle: joined([entry.subheading, entry.url]),
      date: entry.dateLabel, description: entry.description, bullets: entry.highlights, keepTogether: false })))),
  ];
  return { model: { sourceProfileId: data.sourceProfileId, pageSize: "A4", templateVersion: GERMANY_TEMPLATE_VERSION,
    title: `${data.identity.fullName} — Lebenslauf`, sections }, theme: GERMANY_THEME };
}

export function buildGermanyAnschreiben(mapping: DocumentDataMappingResult, intake: GermanyIntake):
  { model: PdfDocumentModel; theme: PdfThemeOverrides } {
  const { data } = mapping;
  const letter = intake.letter;
  if (!mapping.canGenerate || !data.identity.fullName.trim()) throw new GermanyDocumentNotReadyError("profile");
  if (!Object.hasOwn(labels, intake.language) || !letter || !letter.recipientLines.length ||
    letter.recipientLines.some(line => !line.trim()) || !letter.city.trim() ||
    !/^\d{4}-\d{2}-\d{2}$/.test(letter.date) || !Number.isFinite(Date.parse(letter.date)) ||
    new Date(letter.date).toISOString().slice(0, 10) !== letter.date || !letter.subject.trim() || !letter.salutation.trim() ||
    !letter.paragraphs.length || letter.paragraphs.some(p => !p.trim())) throw new GermanyDocumentNotReadyError("letter");
  return { model: { sourceProfileId: data.sourceProfileId, pageSize: "A4", templateVersion: GERMANY_TEMPLATE_VERSION,
    title: `${data.identity.fullName} — Anschreiben`, sections: [{ id: "letter", blocks: [
      { kind: "germany-letter-heading", name: data.identity.fullName,
        contact: joined([data.identity.currentLocation, data.identity.primaryEmail, data.identity.mobileNumber]),
        recipientLines: letter.recipientLines, cityDate: `${letter.city}, ${letter.date.split("-").reverse().join(".")}` },
      { kind: "heading", level: 2, text: letter.subject, keepWithNext: true },
      { kind: "paragraph", text: letter.salutation, keepWithNext: true },
      ...letter.paragraphs.map(text => ({ kind: "paragraph" as const, text })),
      { kind: "paragraph", text: labels[intake.language].closing, keepWithNext: true },
      { kind: "paragraph", text: data.identity.fullName },
    ] }] }, theme: { ...GERMANY_THEME, typography: { ...GERMANY_THEME.typography, paragraphGap: 12, heading1Size: 15 } } };
}
