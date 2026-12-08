import type { PdfDocumentModel, PdfSection } from "./pdf/pdf-model";
import type { PdfThemeOverrides } from "./pdf/pdf-theme";
import type { PdfOutputKind } from "./pdf/pdf-filename";
import { validateStudioDraft, type StudioField } from "./template-studio-draft.ts";
import { applyStudioGlobalAtsLayout } from "./template-studio-global-ats-adapter.ts";

/** A presentation adapter, not a data extractor. Preserve every canonical
 * block, including private photo/authorization details and custom sections.
 * It never interprets imported HTML, scripts, URLs or code.
 */
const SECTION_BY_FIELD: Partial<Record<StudioField, string>> = {
  "profile.summary": "summary",
  "profile.experience": "experience",
  "profile.education": "education",
  "profile.skills": "skills",
  "profile.languages": "languages",
};
const DRAFT_ID = /^studio-draft-sha256-[a-f0-9]{64}$/u;
export function applyStudioFamilyLayout(
  baseline: PdfDocumentModel,
  baseTheme: PdfThemeOverrides | undefined,
  manifest: unknown,
  draftId: string,
  output: PdfOutputKind,
): { model: PdfDocumentModel; theme: PdfThemeOverrides } {
  const draft = validateStudioDraft(manifest);
  if (draft.outputKind !== output || !DRAFT_ID.test(draftId) || !baseline.sections.length)
    throw new Error("Studio output/version is incompatible with this canonical document.");
  if (output === "global-ats-resume") {
    const result = applyStudioGlobalAtsLayout(baseline, draft, draftId);
    return { model: result.model, theme: { ...baseTheme, ...result.theme } };
  }
  const letter = output.endsWith("-cover-letter") || output === "germany-anschreiben";
  // The document builder owns the introduction and all regional/legal facts.
  // There is no client-editable or arbitrary source-data mapping in the Studio.
  if (!letter && baseline.sections[0].id !== "identity")
    throw new Error("Resume identity must be the first canonical section.");
  const indexed = new Map(baseline.sections.map(item => [item.id, item]));
  if (indexed.size !== baseline.sections.length) throw new Error("Duplicate source section.");
  const ordered: PdfSection[] = letter ? [] : [baseline.sections[0]];
  const seen = new Set(letter ? [] : [baseline.sections[0].id]);
  const take = (id: string, title?: string) => {
    const section = indexed.get(id);
    if (!section || seen.has(id)) return;
    seen.add(id);
    ordered.push(title ? { ...section, title } : section);
  };
  // For regional formats, order only intact canonical sections. An omitted
  // section is appended, never deleted. Letter blocks retain their exact order.
  if (!letter) for (const block of draft.blocks) {
    if (block.kind === "field") {
      const sectionId = SECTION_BY_FIELD[block.field];
      if (sectionId) take(sectionId, block.label);
    } else if (block.kind === "section") {
      const ids = [...new Set(block.fields.map(field => SECTION_BY_FIELD[field]).filter(
        (value): value is string => Boolean(value)))];
      for (const sectionId of ids) take(sectionId, ids.length === 1 ? block.title : undefined);
    }
  }
  for (const section of baseline.sections) take(section.id);
  const sourceBlocks = baseline.sections.flatMap(section => section.blocks);
  const renderedBlocks = ordered.flatMap(section => section.blocks);
  if (sourceBlocks.length !== renderedBlocks.length ||
      sourceBlocks.some(block => !renderedBlocks.includes(block)))
    throw new Error("Studio would discard candidate data.");
  return {
    model: {
      ...baseline,
      sections: ordered,
      pageSize: draft.pageSize,
      templateVersion: `studio-v1:${draftId}`,
    },
    theme: { ...baseTheme, pageSize: draft.pageSize, accentColor: draft.accentColor },
  };
}
