import type { TimestampAuditFields } from "./audit";
import type { EntityId, YearMonth } from "./core";
import type { RegionalIntake } from "./regional-intake";
import type {
  PrivateFileReference,
  ProfilePhotoFileExtension,
  ProfilePhotoMimeType,
  ResumeFileExtension,
  ResumeFileMimeType,
} from "./file-upload";

export type RelocationPreference =
  | "open"
  | "not-open"
  | "conditional"
  | "not-specified";

export type TargetMarket =
  | "indian-domestic"
  | "gcc-middle-east"
  | "european-union";

/** Identifiers only; package configuration belongs to a later tracker task. */
export type V1PackageCode =
  | "indian-domestic"
  | "gcc-middle-east"
  | "europass-european-union"
  | "domestic-gcc"
  | "domestic-europass-european-union"
  | "global-mobility-master"
  | "executive-transition-agency-distribution";

export type LanguageProficiency =
  | "basic"
  | "conversational"
  | "professional-working"
  | "fluent"
  | "native-or-bilingual";

export interface OrderedProfileItem {
  id: EntityId;
  sortOrder: number;
}

/** Employment dates retain source precision: YYYY or YYYY-MM. */
export type EmploymentDate = string;

export interface WorkExperienceEntry extends OrderedProfileItem {
  employerName: string;
  jobTitle: string;
  startDate?: EmploymentDate;
  employmentType?: "full-time" | "part-time" | "contract" | "internship" | "freelance" | "other";
  currentRole: boolean;
  endDate?: EmploymentDate;
  location?: string;
  /** Candidate-supplied role narrative and responsibilities. */
  description?: string;
  /** Candidate-supplied, evidence-backed achievements; never inferred. */
  highlights: string[];
}

export interface EducationEntry extends OrderedProfileItem {
  institutionName: string;
  qualification: string;
  fieldOfStudy?: string;
  startDate?: YearMonth;
  endDate?: YearMonth;
  startYear?: number;
  endYear?: number;
  currentStudy?: boolean;
  modeOfStudy?: "offline" | "online" | "hybrid" | "correspondence";
  /** Exact completion year when only a year was supplied; never infer a month. */
  completionYear?: number;
  location?: string;
  /** Candidate-supplied grade, classification, GPA, or result, if relevant. */
  gradeResult?: string;
  highlights: string[];
}

export interface SkillEntry extends OrderedProfileItem {
  name: string;
  category?: string;
}

export interface CertificationEntry extends OrderedProfileItem {
  name: string;
  issuingOrganization: string;
  issuedOn?: YearMonth;
  /** Exact issue year when only a year was supplied. */
  issueYear?: number;
  expiresOn?: YearMonth;
  expiryYear?: number;
  issuedExactOn?: string;
  expiresExactOn?: string;
  validityStatus?: "until-date" | "no-expiry" | "unknown";
  credentialId?: string;
  credentialUrl?: string;
}

export interface LanguageEntry extends OrderedProfileItem {
  name: string;
  proficiency?: LanguageProficiency;
}

export interface ProjectEntry extends OrderedProfileItem {
  name: string;
  role?: string;
  startDate?: YearMonth;
  endDate?: YearMonth;
  ongoing?: boolean;
  description?: string;
  highlights: string[];
  technologies: string[];
  url?: string;
}

export interface AdditionalProfileSectionItem extends OrderedProfileItem {
  heading: string;
  subheading?: string;
  dateLabel?: string;
  description?: string;
  highlights: string[];
  url?: string;
}

/**
 * Flexible container for candidate-provided resume content that does not fit a
 * standard section. Consumers must not generate or infer missing content.
 */
export interface AdditionalProfileSection extends OrderedProfileItem {
  title: string;
  items: AdditionalProfileSectionItem[];
}

/**
 * Authoritative structured candidate record used by all later document
 * templates. Arrays are required but may be empty when a section is not
 * applicable or the candidate has not supplied content.
 */
export interface CandidateProfile extends TimestampAuditFields {
  id: EntityId;

  fullName: string;
  primaryEmail: string;
  mobileNumber: string;
  whatsappNumber?: string;
  linkedinUrl?: string;
  currentLocation: string;
  relocationPreference: RelocationPreference;

  selectedPackage: V1PackageCode;
  targetMarkets: TargetMarket[];
  /** Optional facts explicitly confirmed by this client for the existing regional outputs. */
  regionalIntake?: RegionalIntake;
  gccPhotoConsentAt?: string;

  /** Absent until the client makes the first private source-resume upload. */
  existingResume?: PrivateFileReference<
    ResumeFileMimeType,
    ResumeFileExtension
  >;
  gccPhoto?: PrivateFileReference<
    ProfilePhotoMimeType,
    ProfilePhotoFileExtension
  >;

  professionalSummary?: string;
  workExperience: WorkExperienceEntry[];
  education: EducationEntry[];
  skills: SkillEntry[];
  certifications: CertificationEntry[];
  languages: LanguageEntry[];
  projects: ProjectEntry[];
  additionalSections: AdditionalProfileSection[];

}

/** Client-facing naming for the same authoritative candidate record. */
export type ClientProfile = CandidateProfile;
