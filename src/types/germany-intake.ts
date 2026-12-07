/** Candidate-authored regional facts; labels are localized, candidate prose is never translated. */
export interface GermanyIntake {
  language: "en" | "de";
  targetJobTitle: string;
  workAuthorization?: string;
  nationality?: string;
  birthDate?: string;
  birthPlace?: string;
  noticePeriod?: string;
  germanCefr?: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  englishCefr?: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  /** Exact private file whose use was consented to; replacement invalidates consent. */
  photograph?: { fileId: string; consentedFileId: string; consentAt: string };
  gapReviews: { key: string; reviewed: boolean; explanation?: string }[];
  letter?: {
    recipientLines: string[];
    city: string;
    date: string;
    subject: string;
    salutation: string;
    /** Candidate-approved paragraphs, not generated qualifications or motivation. */
    paragraphs: string[];
  };
}
