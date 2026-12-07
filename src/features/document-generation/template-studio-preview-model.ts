import type { PdfDocumentModel, PdfBlock, PdfSection } from "./pdf/pdf-model";
import { createStudioDraftSnapshot, validateStudioDraft, type StudioField } from "./template-studio-draft.ts";
import { applyStudioGlobalAtsLayout } from "./template-studio-global-ats-adapter.ts";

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
  const sections: PdfSection[] = draft.blocks.map((block, index) => {
    let blocks: PdfBlock[];
    if (block.kind === "divider") blocks = [{ kind: "rule" }];
    else if (block.kind === "field") blocks = blocksForField(block.field, block.label);
    else blocks = block.fields.flatMap(field => blocksForField(field));
    return {
      id: `studio-section-${index}`,
      ...(block.kind === "section" ? { title: block.title, headingStyle: "ruled" as const } : {}),
      blocks,
    };
  });
  return {
    model: {
      sourceProfileId: "11111111-1111-4111-8111-111111111111",
      title: `FICTIONAL PREVIEW — ${draft.title}`,
      templateVersion: "studio-preview-only-v1",
      pageSize: draft.pageSize,
      sections,
      footer: { text: "SAMPLE ONLY", pageNumbers: "current-of-total", alignment: "right" },
    },
    accentColor: draft.accentColor,
  };
}
