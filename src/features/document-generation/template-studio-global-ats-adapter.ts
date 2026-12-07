import type { PdfDocumentModel, PdfSection } from "./pdf/pdf-model";
import type { PdfThemeOverrides } from "./pdf/pdf-theme";
import { validateStudioDraft, type StudioField } from "./template-studio-draft.ts";

/**
 * Global ATS Studio V1 is a safe layout adapter, NOT a second resume parser.
 * It reuses every section and every block from the canonical ATS generator.
 * The manifest can change ordering, section captions, accent, and paper size,
 * but cannot delete a candidate fact or introduce executable content.
 */
const FIELD_SECTIONS: Partial<Record<StudioField, string>> = {
  "identity.fullName": "identity",
  "identity.email": "identity",
  "identity.phone": "identity",
  "identity.location": "identity",
  "target.jobTitle": "identity",
  "profile.summary": "summary",
  "profile.experience": "experience",
  "profile.education": "education",
  "profile.skills": "skills",
  "profile.languages": "languages",
};

export function applyStudioGlobalAtsLayout(
  baseline: PdfDocumentModel,
  input: unknown,
  immutableDraftId: string,
): { model: PdfDocumentModel; theme: PdfThemeOverrides } {
  const draft = validateStudioDraft(input);
  if (draft.outputKind !== "global-ats-resume" ||
      !/^studio-draft-sha256-[a-f0-9]{64}$/u.test(immutableDraftId)) {
    throw new Error("Global ATS Studio version is incompatible.");
  }
  if (baseline.sections[0]?.id !== "identity") {
    throw new Error("Canonical ATS identity section is missing.");
  }
  const indexed = new Map(baseline.sections.map(section => [section.id, section]));
  if (indexed.size !== baseline.sections.length) throw new Error("Duplicate canonical ATS section.");
  const ordered: PdfSection[] = [baseline.sections[0]];
  const visited = new Set(["identity"]);
  const take = (id: string, caption?: string) => {
    const original = indexed.get(id);
    if (!original || visited.has(id)) return;
    visited.add(id);
    ordered.push(caption ? { ...original, title: caption } : original);
  };
  for (const [index, block] of draft.blocks.entries()) {
    if (block.kind === "divider") {
      ordered.push({ id: `studio-rule-${index}`, blocks: [{ kind: "rule" }] });
      continue;
    }
    if (block.kind === "field") {
      const id = FIELD_SECTIONS[block.field];
      if (id && id !== "identity") take(id, block.label);
      continue;
    }
    // A multi-field block keeps each original section heading. A single-field
    // section can be renamed without disturbing the original verified blocks.
    const ids = [...new Set(block.fields.map(field => FIELD_SECTIONS[field])
      .filter((value): value is string => typeof value === "string"))];
    for (const id of ids) {
      if (id !== "identity") take(id, ids.length === 1 ? block.title : undefined);
    }
  }
  // Critical invariant: append every unmentioned canonical section unchanged,
  // including target authorization, certifications, projects and custom data.
  for (const section of baseline.sections) {
    if (!visited.has(section.id)) take(section.id);
  }
  const canonicalContent = baseline.sections.flatMap(s => s.blocks);
  const studioContent = ordered.filter(s => !s.id.startsWith("studio-rule-")).flatMap(s => s.blocks);
  if (canonicalContent.length !== studioContent.length ||
      canonicalContent.some(block => !studioContent.includes(block))) {
    throw new Error("Studio renderer would remove verified candidate data.");
  }
  return {
    model: {
      ...baseline,
      sections: ordered,
      pageSize: draft.pageSize,
      templateVersion: `studio-v1:${immutableDraftId}`,
    },
    theme: { pageSize: draft.pageSize, accentColor: draft.accentColor },
  };
}
