import type { PdfDocumentModel, PdfBlock, PdfSection } from "./pdf/pdf-model";
import { createStudioDraftSnapshot, validateStudioDraft, type StudioField } from "./template-studio-draft.ts";
import { applyStudioGlobalAtsLayout } from "./template-studio-global-ats-adapter.ts";
import { applyStudioFamilyLayout } from "./template-studio-family-adapter.ts";

const SAMPLE: Record<StudioField, string | string[]> = {
  "identity.fullName": "Mira Sample",
  "identity.email": "mira.sample@example.invalid",
  "identity.phone": "+91 00000 00000",
  "identity.location": "Fictional City",
  "target.jobTitle": "Operations Analyst",
  "profile.summary": "Fictional candidate with documented operational and project coordination experience.",
  "profile.experience": ["2023–2026 — Operations Analyst at Example Company", "2021–2023 — Project Coordinator at Sample Organization"],
  "profile.education": ["Bachelor of Business Administration — Fictional University, 2021"],
  "profile.skills": ["Project Coordination", "Reporting", "Process Improvement"],
  "profile.languages": ["English", "Hindi"],
  "letter.recipient": "Hiring Manager, Fictional Employer",
  "letter.body": "I am applying for the Operations Analyst role. My verified sample experience includes project coordination and process documentation.",
};

function blocksForField(field: StudioField, label?: string): PdfBlock[] {
  const value = SAMPLE[field];
  if (Array.isArray(value)) return [
    ...(label ? [{ kind: "heading" as const, text: label, level: 2 as const }] : []),
    { kind: "bullets", items: value },
  ];
  return [
    ...(label ? [{ kind: "heading" as const, text: label, level: 2 as const }] : []),
    { kind: "paragraph", text: value },
  ];
}

/** Typed, fictional-only adapter: no user content or arbitrary source code. */
export function buildTemplateStudioPreviewModel(input: unknown): {
  model: PdfDocumentModel;
  accentColor: string;
} {
  const draft = validateStudioDraft(input);
  if (draft.outputKind === "global-ats-resume") {
    // Fictional yet structurally faithful to the canonical Global ATS runtime.
    // Both preview and production pass the same blocks through the same adapter.
    const baseline: PdfDocumentModel = {
      sourceProfileId: "11111111-1111-4111-8111-111111111111",
      title: "Mira Sample — Global ATS Resume",
      sections: [
        { id: "identity", blocks: [
          { kind: "premium-identity", style: "global-ats",
            name: String(SAMPLE["identity.fullName"]), headline: String(SAMPLE["target.jobTitle"]),
            contact: [String(SAMPLE["identity.location"]) + " | " + String(SAMPLE["identity.phone"]) +
              " | " + String(SAMPLE["identity.email"])] },
        ] },
        { id: "summary", title: "Professional Summary", blocks: [
          { kind: "paragraph", text: String(SAMPLE["profile.summary"]) },
        ] },
        { id: "experience", title: "Professional Experience", blocks: [
          { kind: "bullets", items: SAMPLE["profile.experience"] as string[] },
        ] },
        { id: "education", title: "Education", blocks: [
          { kind: "bullets", items: SAMPLE["profile.education"] as string[] },
        ] },
        { id: "skills", title: "Skills", blocks: [
          { kind: "bullets", items: SAMPLE["profile.skills"] as string[] },
        ] },
        { id: "languages", title: "Languages", blocks: [
          { kind: "bullets", items: SAMPLE["profile.languages"] as string[] },
        ] },
      ],
    };
    const selected = applyStudioGlobalAtsLayout(baseline, draft,
      createStudioDraftSnapshot(draft).id);
    return {
      model: {
        ...selected.model,
        title: "FICTIONAL PREVIEW — " + draft.title,
        templateVersion: "studio-preview-only-v1",
        footer: { text: "SAMPLE ONLY", pageNumbers: "current-of-total", alignment: "right" },
      },
      accentColor: draft.accentColor,
    };
  }
  const letter = draft.outputKind.endsWith("-cover-letter") ||
    draft.outputKind === "germany-anschreiben";
  // Fictional but canonical-like source sections: the same safe adapter used
  // by workers must preserve these sections rather than fabricating output
  // from user-specified manifest field names.
  const sourceSections: PdfSection[] = letter ? [
    { id: "letter", blocks: [
      { kind: "premium-identity", style: "cover-letter",
        name: String(SAMPLE["identity.fullName"]), headline: "Operations Analyst",
        contact: [String(SAMPLE["identity.email"]), String(SAMPLE["identity.phone"])] },
      ...blocksForField("letter.recipient", "Recipient"),
      ...blocksForField("letter.body", "Application"),
      { kind: "paragraph", text: "Yours sincerely, Mira Sample" },
    ] },
  ] : [
    { id: "identity", blocks: [
      { kind: "premium-identity", style: "global-ats",
        name: String(SAMPLE["identity.fullName"]),
        headline: String(SAMPLE["target.jobTitle"]),
        contact: [String(SAMPLE["identity.email"]), String(SAMPLE["identity.phone"])] },
    ] },
    { id: "regional-rights", title: "Application Preferences",
      blocks: [{ kind: "paragraph", text: "Fictional candidate preferences; no inferred work rights." }] },
    { id: "summary", title: "Professional Summary", blocks: blocksForField("profile.summary") },
    { id: "experience", title: "Professional Experience", blocks: blocksForField("profile.experience") },
    { id: "education", title: "Education", blocks: blocksForField("profile.education") },
    { id: "skills", title: "Skills", blocks: blocksForField("profile.skills") },
    { id: "languages", title: "Languages", blocks: blocksForField("profile.languages") },
  ];
  const baseline: PdfDocumentModel = {
    sourceProfileId: "11111111-1111-4111-8111-111111111111",
    title: "FICTIONAL PREVIEW — " + draft.title,
    sections: sourceSections,
    footer: { text: "SAMPLE ONLY", pageNumbers: "current-of-total", alignment: "right" },
  };
  const output = applyStudioFamilyLayout(baseline, {}, draft,
    createStudioDraftSnapshot(draft).id, draft.outputKind);
  return {
    model: { ...output.model, title: "FICTIONAL PREVIEW — " + draft.title,
      templateVersion: "studio-preview-only-v1",
      footer: { text: "SAMPLE ONLY", pageNumbers: "current-of-total", alignment: "right" } },
    accentColor: draft.accentColor,
  };
}
