import type { CoverLetterType } from "@/types/document-record";
import { displayPlace } from "./document-display";
import { packageAllowsOutput } from "./package-routing";

import type { PdfBlock, PdfDocumentModel } from "./pdf/pdf-model";
import type { PdfThemeOverrides } from "./pdf/pdf-theme";
import type { DocumentData, DocumentDataMappingResult } from "./profile-mapper";

export const COVER_LETTER_TYPES = ["general-corporate", "international-relocation", "technology-startup"] as const satisfies readonly CoverLetterType[];

export const COVER_LETTER_LABELS: Record<CoverLetterType, string> = {
  "general-corporate": "General Corporate",
  "international-relocation": "International Relocation",
  "technology-startup": "Technology & Startup",
};

export function isCoverLetterType(value: unknown): value is CoverLetterType {
  return typeof value === "string" && COVER_LETTER_TYPES.some((type) => type === value);
}

export interface SourcedLetterParagraph { text: string; sourcePaths: string[] }
export interface CoverLetterContent {
  type: CoverLetterType;
  candidateName: string;
  contactLines: string[];
  salutation: "Dear Hiring Manager,";
  paragraphs: SourcedLetterParagraph[];
  signOff: "Sincerely,";
}
export interface CoverLetterOutput {
  content: CoverLetterContent;
  model: PdfDocumentModel;
  theme: PdfThemeOverrides;
}
export class CoverLetterNotReadyError extends Error {
  constructor() { super("The reviewed candidate profile or package is not ready for this cover letter."); }
}

const hasText = (value: string | undefined | null): value is string => Boolean(value?.trim());
const clean = (value: string): string => value.trim().replace(/\s+/gu, " ");
const sentence = (value: string): string => /[.!?]$/u.test(value.trim()) ? clean(value) : `${clean(value)}.`;
const list = (items: readonly string[]): string => items.length < 2 ? items.join("")
  : items.length === 2 ? `${items[0]} and ${items[1]}`
    : `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
/** Use supplied prose whole or omit it: truncating a clause could reverse its meaning. */
function conciseSupplied(value: string | undefined, maxLength: number): string | undefined {
  if (!hasText(value)) return undefined;
  const normalized = clean(value);
  if (normalized.length > maxLength || /candidate[\s-]+supplied/iu.test(normalized)) return undefined;
  return sentence(normalized);
}

/** The frozen scope explicitly grants all included outputs only to Executive All-Inclusive.
 * No other frozen package has a cover-letter configuration reference. */
export function isCoverLetterPackageEligible(data: DocumentData): boolean {
  return packageAllowsOutput(data.packageContext.selectedPackage, "general-corporate-cover-letter");
}

function hasCredibleContext(data: DocumentData): boolean {
  const summary = data.professionalSummary?.text;
  return Boolean(
    (hasText(summary) && clean(summary).split(" ").length >= 7 && clean(summary).length >= 40) ||
    data.employment?.some((item) => hasText(item.jobTitle) && hasText(item.employerName)) ||
    data.projects?.some((item) => hasText(item.name) && hasText(item.description)) ||
    (data.education?.some((item) => hasText(item.qualification) && hasText(item.institutionName)) &&
      data.skills?.some((item) => hasText(item.name))),
  );
}

/** Choose the most recent reviewed role; current roles win only when still current. */
function recentRole(data: DocumentData) {
  const roles = data.employment ?? [];
  return [...roles].sort((a, b) => Number(b.currentRole) - Number(a.currentRole) ||
    (b.startDate ?? "").localeCompare(a.startDate ?? "") || a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))[0];
}

function source(text: string, path: string): SourcedLetterParagraph {
  return { text: sentence(text), sourcePaths: [path] };
}
function combined(parts: SourcedLetterParagraph[]): SourcedLetterParagraph | null {
  return parts.length ? { text: parts.map((part) => part.text).join(" "),
    sourcePaths: [...new Set(parts.flatMap((part) => part.sourcePaths))] } : null;
}

function firstPersonEvidence(value: string): string {
  if (/^(?:I |My )/u.test(value)) return value;
  return /^(?:Led|Lead|Managed|Manage|Coordinated|Coordinate|Prepared|Prepare|Developed|Develop|Delivered|Deliver|Supported|Support|Created|Create|Implemented|Implement|Conducted|Conduct|Analyzed|Analyze|Analysed|Analyse|Maintained|Maintain|Monitored|Monitor|Produced|Produce|Oversaw|Oversee|Organized|Organize|Organised|Organise|Reviewed|Review|Worked|Work)\b/u.test(value)
    ? `I ${value[0].toLowerCase()}${value.slice(1)}` : value;
}
function contactLines(data: DocumentData): string[] {
  const identity = data.identity;
  return [
    [identity.primaryEmail, identity.mobileNumber].filter(hasText).join(" | "),
    ...(identity.linkedinUrl ? [identity.linkedinUrl] : []),
    ...(identity.currentLocation ? [identity.currentLocation] : []),
  ].filter(hasText);
}

/** Deterministic prose assembled from reviewed facts, with paths to every factual source. */
export function buildCoverLetterContent(mapping: DocumentDataMappingResult, type: CoverLetterType): CoverLetterContent {
  const { data } = mapping;
  if (!isCoverLetterType(type) || !mapping.canGenerate || !isCoverLetterPackageEligible(data) ||
      !hasCredibleContext(data) || !hasText(data.identity.fullName) ||
      !hasText(data.identity.primaryEmail) || !hasText(data.identity.mobileNumber)) {
    throw new CoverLetterNotReadyError();
  }

  const openings: Record<CoverLetterType, (role: string, employer: string, skills: string) => string> = {
    "general-corporate": (role, employer, skills) => `I would welcome the opportunity to bring my experience as ${role} at ${employer} to your organization${skills}`,
    "international-relocation": (role, employer, skills) => `I am seeking an international opportunity where my experience as ${role} at ${employer} can be put to use${skills}`,
    "technology-startup": (role, employer, skills) => `I am interested in contributing to a technology or startup team, drawing on my experience as ${role} at ${employer}${skills}`,
  };
  const opportunities: Record<CoverLetterType, string> = {
    "general-corporate": "a professional opportunity",
    "international-relocation": "an international opportunity",
    "technology-startup": "a technology or startup opportunity",
  };
  const paragraphs: SourcedLetterParagraph[] = [];
  const role = recentRole(data);
  const skills = (data.skills ?? []).filter((item) => hasText(item.name) && clean(item.name).length <= 60 &&
    !/candidate[\s-]+supplied/iu.test(item.name)).slice(0, 3);
  if (role) {
    const skillClause = skills.length ? `, alongside work involving ${list(skills.map((item) => item.name))}` : "";
    const main: SourcedLetterParagraph[] = [{
      text: sentence(openings[type](role.jobTitle, role.employerName, skillClause)),
      sourcePaths: [`employment.${role.id}`, ...skills.map((item) => `skills.${item.id}.name`)],
    }];
    const evidence = conciseSupplied(role.description, 160);
    const highlight = evidence ? undefined : role.highlights.find((item) => conciseSupplied(item, 160));
    if (evidence) main.push({ text: firstPersonEvidence(evidence), sourcePaths: [`employment.${role.id}.description`] });
    else if (highlight) main.push({ text: firstPersonEvidence(conciseSupplied(highlight, 160)!),
      sourcePaths: [`employment.${role.id}.highlights.${role.highlights.indexOf(highlight)}`] });
    const firstBody = combined(main);
    if (firstBody) paragraphs.push(firstBody);
  } else if (skills.length) {
    paragraphs.push({ text: sentence(`I am interested in ${opportunities[type]}. My skills include ${list(skills.map((item) => item.name))}`),
      sourcePaths: skills.map((item) => `skills.${item.id}.name`) });
  } else {
    paragraphs.push({ text: sentence(`I am interested in ${opportunities[type]} with your organization`), sourcePaths: [] });
  }

  const details: SourcedLetterParagraph[] = [];
  const summary = conciseSupplied(data.professionalSummary?.text, 560);
  if (summary) details.push({ text: summary, sourcePaths: ["professionalSummary.text"] });

  if (type === "general-corporate") {
    const education = data.education?.[0];
    const certification = data.certifications?.[0];
    const educationText = education && clean(education.qualification).length + clean(education.institutionName).length <= 125
      ? `My education includes ${education.qualification} from ${education.institutionName}` : undefined;
    const certificationText = certification && clean(certification.name).length + clean(certification.issuingOrganization).length <= 125
      ? `${educationText ? "my" : "My"} certifications include ${certification.name} from ${certification.issuingOrganization}` : undefined;
    if (educationText || certificationText) details.push({
      text: sentence([educationText, certificationText].filter(hasText).join("; ")),
      sourcePaths: [educationText ? `education.${education!.id}` : undefined,
        certificationText ? `certifications.${certification!.id}` : undefined].filter(hasText),
    });
  }
  if (type === "international-relocation") {
    // Historic GCC fields must not leak into a letter for a subsequently changed package.
    const gcc = packageAllowsOutput(data.packageContext.selectedPackage, "gcc-resume") ? data.regionalIntake?.gcc : undefined;
    const countries = { uae: "United Arab Emirates", "saudi-arabia": "Saudi Arabia", qatar: "Qatar", kuwait: "Kuwait", bahrain: "Bahrain", oman: "Oman" } as const;
    if (gcc?.currentResidenceCountry && !data.identity.currentLocation?.toLocaleLowerCase("en").includes(gcc.currentResidenceCountry.toLocaleLowerCase("en")))
      details.push(source(`I currently reside in ${displayPlace(gcc.currentResidenceCountry)}`, "regionalIntake.gcc.currentResidenceCountry"));
    if (gcc?.targetGccCountry && countries[gcc.targetGccCountry])
      details.push(source(`I am targeting opportunities in ${countries[gcc.targetGccCountry]}`, "regionalIntake.gcc.targetGccCountry"));
    if (/^yes$/iu.test(gcc?.relocationAvailability?.trim() ?? "") && data.identity.relocationPreference === "not-specified")
      details.push(source("I am available to relocate", "regionalIntake.gcc.relocationAvailability"));
    if (/^no$/iu.test(gcc?.relocationAvailability?.trim() ?? "") && data.identity.relocationPreference === "not-specified")
      details.push(source("I am not currently available to relocate", "regionalIntake.gcc.relocationAvailability"));
    const timing = gcc?.relocationAvailability?.trim();
    if (timing && !/^(yes|no|unknown|n\/a)$/iu.test(timing)) {
      const timingSentence = /^(after|within|from|in)\b/iu.test(timing)
        ? `I can relocate ${timing[0].toLowerCase()}${timing.slice(1)}`
        : `My stated relocation availability is ${timing}`;
      details.push(source(timingSentence, "regionalIntake.gcc.relocationAvailability"));
    }
    const preference = data.identity.relocationPreference;
    if (preference === "open") details.push({
      text: sentence(data.identity.currentLocation
        ? `I am currently based in ${data.identity.currentLocation} and am open to relocation`
        : "I am open to relocation"),
      sourcePaths: ["identity.relocationPreference", ...(data.identity.currentLocation ? ["identity.currentLocation"] : [])],
    });
    if (preference === "conditional") details.push({
      text: sentence(data.identity.currentLocation
        ? `I am currently based in ${data.identity.currentLocation}; my relocation preference is conditional`
        : "My relocation preference is conditional"),
      sourcePaths: ["identity.relocationPreference", ...(data.identity.currentLocation ? ["identity.currentLocation"] : [])],
    });
  }
  if (type === "technology-startup") {
    const project = data.projects?.find((item) => hasText(item.name));
    if (project && clean(project.name).length <= 100) {
      const firstTechnology = project.technologies.find((item) => hasText(item) && clean(item).length <= 70);
      details.push({ text: sentence(`My profile also includes project experience involving ${project.name}${firstTechnology ? ` and ${firstTechnology}` : ""}`),
        sourcePaths: [`projects.${project.id}`,
          ...(firstTechnology ? [`projects.${project.id}.technologies.${project.technologies.indexOf(firstTechnology)}`] : [])],
      });
    }
  }
  if (!role && !summary && !skills.length && type !== "technology-startup") {
    const project = data.projects?.find((item) => hasText(item.name));
    if (project) details.push(source(`My experience includes the project ${project.name}`, `projects.${project.id}`));
  }
  const secondBody = combined(details);
  if (secondBody) paragraphs.push(secondBody);
  if (!paragraphs.length) throw new CoverLetterNotReadyError();
  const closings: Record<CoverLetterType, string> = {
    "general-corporate": "Thank you for considering my application. I would welcome the opportunity to discuss my background further.",
    "international-relocation": "Thank you for your consideration. I would welcome a conversation about the role and its location requirements.",
    "technology-startup": "Thank you for your consideration. I would welcome a discussion of your team's priorities and where my experience could contribute.",
  };
  paragraphs.push({ text: closings[type], sourcePaths: [] });
  return { type, candidateName: data.identity.fullName, contactLines: contactLines(data),
    salutation: "Dear Hiring Manager,", paragraphs, signOff: "Sincerely," };
}

/** Corporate and relocation use their approved references; Technology & Startup stays on the existing
 * restrained layout until a category-matched reference is approved. */
export function buildCoverLetterModel(mapping: DocumentDataMappingResult, type: CoverLetterType): CoverLetterOutput {
  const content = buildCoverLetterContent(mapping, type);
  const role = recentRole(mapping.data);
  if (type === "technology-startup") {
    const blocks: PdfBlock[] = [
      { kind: "heading", level: 1, text: content.candidateName, keepWithNext: true },
      ...content.contactLines.map((text): PdfBlock => ({ kind: "paragraph", text, small: true })),
      { kind: "rule" },
      { kind: "heading", level: 2, text: "Re: Technology & Startup Opportunity", keepWithNext: true },
      { kind: "paragraph", text: content.salutation, keepWithNext: true },
      ...content.paragraphs.map((item): PdfBlock => ({ kind: "paragraph", text: item.text })),
      { kind: "paragraph", text: content.signOff, keepWithNext: true },
      { kind: "paragraph", text: content.candidateName },
    ];
    return { content, model: { sourceProfileId: mapping.data.sourceProfileId,
      title: `${content.candidateName} - ${COVER_LETTER_LABELS[type]} Cover Letter`,
      sections: [{ id: "letter", blocks }], footer: { text: "Zevantaa Careers", pageNumbers: "current", alignment: "right" } }, theme: {
        margins: { top: 52, right: 58, bottom: 52, left: 58 },
        typography: { bodySize: 10.4, smallSize: 8.8, heading1Size: 18, heading2Size: 11.4,
          lineHeight: 1.5, paragraphGap: 11, sectionGap: 1, bulletIndent: 12 },
        accentColor: "#274965", textColor: "#17263C", mutedColor: "#46566A",
      } };
  }
  const blocks: PdfBlock[] = [
    { kind: "premium-identity", style: "cover-letter", name: content.candidateName,
      headline: role?.jobTitle, contact: content.contactLines },
    { kind: "heading", level: 2,
      text: type === "general-corporate" ? "Re: Professional Opportunity" : "Re: International Opportunity",
      keepWithNext: true },
    { kind: "paragraph", text: content.salutation, keepWithNext: true },
    ...content.paragraphs.map((item): PdfBlock => ({ kind: "paragraph", text: item.text })),
    { kind: "paragraph", text: content.signOff, keepWithNext: true },
    { kind: "paragraph", text: content.candidateName },
  ];
  return { content, model: { sourceProfileId: mapping.data.sourceProfileId,
    title: `${content.candidateName} - ${COVER_LETTER_LABELS[type]} Cover Letter`,
    sections: [{ id: "letter", blocks }], footer: { text: "Zevantaa Careers", pageNumbers: "current", alignment: "right" } }, theme: {
      margins: { top: 55, right: 55, bottom: 55, left: 55 },
      typography: { bodySize: 10.4, smallSize: 8.8, heading1Size: 19, heading2Size: 11.4,
        lineHeight: 1.5, paragraphGap: 11, sectionGap: 1, bulletIndent: 12 },
      accentColor: "#0F172A", secondaryAccentColor: "#0284C7", surfaceColor: "#F8FAFC",
      textColor: "#1E293B", mutedColor: "#475569",
    } };
}

