import type {
  AdditionalProfileSection, CandidateProfile, CertificationEntry,
  EducationEntry, LanguageEntry, OrderedProfileItem, ProjectEntry,
  SkillEntry, WorkExperienceEntry,
} from "@/types/client-profile";
import type { EntityId, IsoDateTime } from "@/types/core";
import type { DocumentCategory } from "@/types/document-record";
import type { RegionalIntake } from "@/types/regional-intake";
import { comparisonKey, cleanListItem, displayLocation, displayPhone } from "./document-display";
import { packageAllowsOutput } from "./package-routing";
import { normalizeSkillName } from "../client-portal/skill-name";

/** Transient, layout-neutral projection; never a second persisted profile. */
export interface DocumentData {
  sourceProfileId: EntityId;
  sourceUpdatedAt: IsoDateTime;
  identity: {
    fullName: string;
    primaryEmail?: string;
    mobileNumber?: string;
    whatsappNumber?: string;
    linkedinUrl?: string;
    currentLocation?: string;
    relocationPreference: CandidateProfile["relocationPreference"];
  };
  professionalSummary?: { text: string; source: "candidate-supplied" };
  employment?: WorkExperienceEntry[];
  education?: EducationEntry[];
  skills?: SkillEntry[];
  certifications?: CertificationEntry[];
  languages?: LanguageEntry[];
  projects?: ProjectEntry[];
  additionalSections?: AdditionalProfileSection[];
  packageContext: {
    selectedPackage: CandidateProfile["selectedPackage"];
    targetMarkets: CandidateProfile["targetMarkets"];
  };
  /** Private file ID only; a later server-side renderer must resolve access. */
  gccPhotoFileId?: EntityId;
  regionalIntake?: RegionalIntake;
  gccPhotoConsentAt?: string;
}

export type DocumentDataPurpose = Exclude<DocumentCategory, "source-resume">;
export type DocumentDataFindingCode =
  | "missing_full_name" | "missing_primary_email" | "missing_mobile_number"
  | "missing_package" | "missing_target_market" | "missing_resume_content"
  | "missing_cover_letter_context" | "incomplete_section_item" | "inconsistent_current_role"
  | "duplicate_skill" | "regional_confirmation_required";

export interface DocumentDataFinding {
  code: DocumentDataFindingCode;
  severity: "warning" | "error";
  path: string;
  message: string;
}

export interface DocumentDataMappingResult {
  data: DocumentData;
  findings: DocumentDataFinding[];
  canGenerate: boolean;
}

const hasText = (value: string | undefined | null): value is string =>
  typeof value === "string" && value.trim().length > 0;
const bullets = (values: readonly string[] | undefined): string[] =>
  (values ?? []).filter(hasText).map(cleanListItem).filter(hasText);
const ordered = <T extends OrderedProfileItem>(items: readonly T[] | undefined): T[] =>
  [...(items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

/** Map reviewed canonical facts only; never insert default claims or prose. */
export function mapCandidateProfileToDocumentData(
  profile: CandidateProfile,
  purpose: DocumentDataPurpose,
): DocumentDataMappingResult {
  const findings: DocumentDataFinding[] = [];
  const finding = (code: DocumentDataFindingCode, severity: DocumentDataFinding["severity"], path: string, message: string) =>
    findings.push({ code, severity, path, message });
  const incomplete = (path: string) =>
    finding("incomplete_section_item", "warning", path, "An incomplete item was omitted; review the stored candidate data.");

  const employment = ordered(profile.workExperience).flatMap((item): WorkExperienceEntry[] => {
    if (!hasText(item.employerName) || !hasText(item.jobTitle)) {
      incomplete(`workExperience.${item.id}`);
      return [];
    }
    if (item.currentRole && hasText(item.endDate)) {
      finding("inconsistent_current_role", "warning", `workExperience.${item.id}.endDate`, "A current role had an end date; the date was omitted.");
    }
    return [{
      id: item.id, sortOrder: item.sortOrder, employerName: item.employerName,
      jobTitle: item.jobTitle, currentRole: item.currentRole,
      ...(hasText(item.startDate) ? { startDate: item.startDate } : {}),
      ...(item.employmentType ? { employmentType: item.employmentType } : {}),
      ...(!item.currentRole && hasText(item.endDate) ? { endDate: item.endDate } : {}),
      ...(hasText(item.location) ? { location: item.location } : {}),
      ...(hasText(item.description) ? { description: item.description } : {}),
      highlights: bullets(item.highlights),
    }];
  });
  const education = ordered(profile.education).flatMap((item): EducationEntry[] => {
    if (!hasText(item.institutionName) || !hasText(item.qualification)) {
      incomplete(`education.${item.id}`);
      return [];
    }
    return [{
      id: item.id, sortOrder: item.sortOrder, institutionName: item.institutionName,
      qualification: item.qualification,
      ...(hasText(item.fieldOfStudy) ? { fieldOfStudy: item.fieldOfStudy } : {}),
      ...(hasText(item.startDate) ? { startDate: item.startDate } : {}),
      ...(hasText(item.endDate) ? { endDate: item.endDate } : {}),
      ...(item.startYear !== undefined ? { startYear: item.startYear } : {}),
      ...(item.endYear !== undefined ? { endYear: item.endYear } : {}),
      ...(item.currentStudy ? { currentStudy: true } : {}),
      ...(item.modeOfStudy ? { modeOfStudy: item.modeOfStudy } : {}),
      ...(item.completionYear !== undefined ? { completionYear: item.completionYear } : {}),
      ...(hasText(item.location) ? { location: item.location } : {}),
      ...(hasText(item.gradeResult) ? { gradeResult: item.gradeResult } : {}),
      highlights: bullets(item.highlights),
    }];
  });
  const seenSkillKeys = new Set<string>();
  const skills = ordered(profile.skills).flatMap((item): SkillEntry[] => {
    if (!hasText(item.name)) { incomplete(`skills.${item.id}`); return []; }
    const name = cleanListItem(item.name);
    if (!name) { incomplete(`skills.${item.id}`); return []; }
    const normalizedKey = normalizeSkillName(name).key;
    if (seenSkillKeys.has(normalizedKey)) {
      finding("duplicate_skill", "warning", `skills.${item.id}`,
        "A duplicate skill was omitted from document output; review the stored candidate data.");
      return [];
    }
    seenSkillKeys.add(normalizedKey);
    return [{ id: item.id, sortOrder: item.sortOrder, name,
      ...(hasText(item.category) ? { category: item.category } : {}) }];
  });
  const certifications = ordered(profile.certifications).flatMap((item): CertificationEntry[] => {
    if (!hasText(item.name) || !hasText(cleanListItem(item.name)) || !hasText(item.issuingOrganization)) {
      incomplete(`certifications.${item.id}`);
      return [];
    }
    return [{
      id: item.id, sortOrder: item.sortOrder, name: cleanListItem(item.name),
      issuingOrganization: item.issuingOrganization,
      ...(hasText(item.issuedOn) ? { issuedOn: item.issuedOn } : {}),
      ...(item.issueYear !== undefined ? { issueYear: item.issueYear } : {}),
      ...(item.issuedExactOn ? { issuedExactOn: item.issuedExactOn } : {}),
      ...(hasText(item.expiresOn) ? { expiresOn: item.expiresOn } : {}),
      ...(item.expiryYear !== undefined ? { expiryYear: item.expiryYear } : {}),
      ...(item.expiresExactOn ? { expiresExactOn: item.expiresExactOn } : {}),
      ...(item.validityStatus ? { validityStatus: item.validityStatus } : {}),
      ...(hasText(item.credentialId) ? { credentialId: item.credentialId } : {}),
      ...(hasText(item.credentialUrl) ? { credentialUrl: item.credentialUrl } : {}),
    }];
  });
  const languages = ordered(profile.languages).flatMap((item): LanguageEntry[] => {
    if (!hasText(item.name)) { incomplete(`languages.${item.id}`); return []; }
    return [{ id: item.id, sortOrder: item.sortOrder, name: item.name,
      ...(item.proficiency ? { proficiency: item.proficiency } : {}) }];
  });
  const employmentFacts = new Set(employment.flatMap(item =>
    [item.description, ...item.highlights].map(comparisonKey).filter(Boolean)));
  const projects = ordered(profile.projects).flatMap((item): ProjectEntry[] => {
    if (!hasText(item.name)) { incomplete(`projects.${item.id}`); return []; }
    return [{
      id: item.id, sortOrder: item.sortOrder, name: item.name,
      ...(hasText(item.role) ? { role: item.role } : {}),
      ...(hasText(item.startDate) ? { startDate: item.startDate } : {}),
      ...(hasText(item.endDate) ? { endDate: item.endDate } : {}),
      ...(item.ongoing ? { ongoing: true } : {}),
      ...(hasText(item.description) && !employmentFacts.has(comparisonKey(item.description)) ? { description: item.description } : {}),
      highlights: bullets(item.highlights).filter(value => !employmentFacts.has(comparisonKey(value))), technologies: bullets(item.technologies),
      ...(hasText(item.url) ? { url: item.url } : {}),
    }];
  });
  const additionalSections = ordered(profile.additionalSections).flatMap((section): AdditionalProfileSection[] => {
    const items = ordered(section.items).flatMap((item) => {
      if (!hasText(item.heading)) {
        incomplete(`additionalSections.${section.id}.items.${item.id}`);
        return [];
      }
      return [{
        id: item.id, sortOrder: item.sortOrder, heading: item.heading,
        ...(hasText(item.subheading) ? { subheading: item.subheading } : {}),
        ...(hasText(item.dateLabel) ? { dateLabel: item.dateLabel } : {}),
        ...(hasText(item.description) ? { description: item.description } : {}),
        highlights: bullets(item.highlights),
        ...(hasText(item.url) ? { url: item.url } : {}),
      }];
    });
    if (!hasText(section.title) || items.length === 0) {
      incomplete(`additionalSections.${section.id}`);
      return [];
    }
    return [{ id: section.id, sortOrder: section.sortOrder, title: section.title, items }];
  });

  const residenceCountry = purpose === "resume" && packageAllowsOutput(profile.selectedPackage, "gcc-resume") ? profile.regionalIntake?.gcc?.currentResidenceCountry : undefined;
  const currentLocation = displayLocation(profile.currentLocation, residenceCountry);
  const mobileNumber = displayPhone(profile.mobileNumber, residenceCountry, currentLocation);
  const whatsappNumber = displayPhone(profile.whatsappNumber, residenceCountry, currentLocation);
  const regional = profile.regionalIntake;
  if (/^(yes|no|true|false)$/iu.test(regional?.gcc?.visaWorkStatus?.trim() ?? "")) {
    finding("regional_confirmation_required", "warning", "regionalIntake.gcc.visaWorkStatus",
      "Specify the actual visa or sponsorship status; a yes/no response is not printed.");
  }
  for (const eqf of regional?.eu?.eqf ?? []) {
    const item = education.find(entry => entry.id === eqf.educationId);
    if (item && /\b(?:master(?:'s)?|bachelor(?:'s)?|mba|m\.?com|b\.?com|m\.?sc|b\.?sc|ph\.?d)\b/iu.test(item.qualification) && eqf.level <= 2)
      finding("regional_confirmation_required", "warning", "regionalIntake.eu.eqf",
        "Review the qualification's verified EQF classification; an implausible level has been omitted from the European CV.");
  }
  const motherKey = comparisonKey(regional?.eu?.motherTongue);
  const native = languages.filter(item => item.proficiency === "native-or-bilingual");
  if (motherKey && native.length && !native.some(item => comparisonKey(item.name) === motherKey))
    finding("regional_confirmation_required", "warning", "regionalIntake.eu.motherTongue",
      "Review the mother-tongue entry against the confirmed language profile.");
  for (const cefr of regional?.eu?.cefr ?? []) {
    const key = comparisonKey(cefr.language);
    const listed = languages.find(item => comparisonKey(item.name) === key);
    if (key === motherKey || listed?.proficiency === "native-or-bilingual" ||
      (listed?.proficiency === "fluent" && [cefr.listening, cefr.reading, cefr.spokenInteraction, cefr.spokenProduction, cefr.writing].every(axis => /^(A[12]|B1)$/u.test(axis))))
      finding("regional_confirmation_required", "warning", "regionalIntake.eu.cefr",
        "Review the CEFR entry against the confirmed language profile before publishing the language assessment.");
  }
  const data: DocumentData = {
    sourceProfileId: profile.id, sourceUpdatedAt: profile.updatedAt,
    identity: {
      fullName: profile.fullName,
      ...(hasText(profile.primaryEmail) ? { primaryEmail: profile.primaryEmail } : {}),
      ...(mobileNumber ? { mobileNumber } : {}),
      ...(whatsappNumber ? { whatsappNumber } : {}),
      ...(hasText(profile.linkedinUrl) ? { linkedinUrl: profile.linkedinUrl } : {}),
      ...(currentLocation ? { currentLocation } : {}),
      relocationPreference: profile.relocationPreference,
    },
    ...(hasText(profile.professionalSummary) ? {
      professionalSummary: { text: profile.professionalSummary, source: "candidate-supplied" as const },
    } : {}),
    ...(employment.length ? { employment } : {}),
    ...(education.length ? { education } : {}),
    ...(skills.length ? { skills } : {}),
    ...(certifications.length ? { certifications } : {}),
    ...(languages.length ? { languages } : {}),
    ...(projects.length ? { projects } : {}),
    ...(additionalSections.length ? { additionalSections } : {}),
    packageContext: {
      selectedPackage: profile.selectedPackage,
      targetMarkets: [...(profile.targetMarkets ?? [])],
    },
    ...(hasText(profile.gccPhoto?.id) ? { gccPhotoFileId: profile.gccPhoto.id } : {}),
    ...(profile.regionalIntake ? { regionalIntake: profile.regionalIntake } : {}),
    ...(profile.gccPhotoConsentAt ? { gccPhotoConsentAt: profile.gccPhotoConsentAt } : {}),
  };

  if (!hasText(profile.fullName)) finding("missing_full_name", "error", "identity.fullName", "A full name is required for document output.");
  if (!hasText(profile.primaryEmail)) finding("missing_primary_email", "error", "identity.primaryEmail", "A primary contact email is required for document output.");
  if (!hasText(profile.mobileNumber)) finding("missing_mobile_number", "error", "identity.mobileNumber", "A mobile number is required for document output.");
  if (!hasText(profile.selectedPackage)) finding("missing_package", "error", "packageContext.selectedPackage", "A selected package is required.");
  if (!profile.targetMarkets?.length) finding("missing_target_market", "error", "packageContext.targetMarkets", "At least one target market is required.");

  const hasCareerFacts = employment.length > 0 || education.length > 0 || skills.length > 0 ||
    certifications.length > 0 || projects.length > 0 || languages.length > 0 || additionalSections.length > 0;
  if (purpose === "resume" && !hasCareerFacts) {
    finding("missing_resume_content", "error", "sections", "At least one structured career section is required for a resume.");
  }
  if (purpose === "cover-letter" && !hasCareerFacts && !data.professionalSummary) {
    finding("missing_cover_letter_context", "error", "sections", "A summary or structured career section is required for a cover letter.");
  }
  return { data, findings, canGenerate: !findings.some((item) => item.severity === "error") };
}

