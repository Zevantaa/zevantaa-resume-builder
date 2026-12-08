import "server-only";
import type { GermanyIntake } from "@/types/germany-intake";
import type { DocumentDataMappingResult } from "./profile-mapper";
import { buildGermanyAnschreiben, buildGermanyLebenslauf } from "./germany-documents";
import { renderPdfDocument } from "./pdf/render-pdf";
import { renderBalancedGermanyResume } from "./germany-pagination";
import { extractResumeTextFromBytes, ExtractionInfrastructureError } from "./extract-resume-text";
import { assessGermanResumeDocument, GERMAN_DOCUMENT_ATS_ALGORITHM_VERSION } from "./document-ats-score-de";
import { assessExtractedResumeDocument, DOCUMENT_ATS_ALGORITHM_VERSION } from "./document-ats-score";
import { applyStudioFamilyLayout } from "./template-studio-family-adapter";
import type { StudioDraft } from "./template-studio-draft";

export class GermanyLetterOverflowError extends Error {
  constructor() { super("germany-letter-review-required: exceeds one page"); }
}

/** In-memory adapter. Authorization and transactional publication remain caller responsibilities.
 * Uses the same extraction runtime as background assessments, including retryable infrastructure errors.
 */
export async function renderGermanyDocument(input: {
  kind: "lebenslauf" | "anschreiben";
  mapping: DocumentDataMappingResult;
  intake: GermanyIntake;
  asOfMonth: string;
  photograph?: { fileId: string; dataUri: string };
  studio?: { id: string; manifest: StudioDraft };
}) {
  const output = input.kind === "lebenslauf"
    ? buildGermanyLebenslauf(input.mapping, input.intake, { asOfMonth: input.asOfMonth, photograph: input.photograph })
    : buildGermanyAnschreiben(input.mapping, input.intake);
  const selected = input.studio ? applyStudioFamilyLayout(output.model, output.theme,
    input.studio.manifest, input.studio.id,
    input.kind === "lebenslauf" ? "germany-lebenslauf" : "germany-anschreiben") : output;
  const bytes = input.kind === "lebenslauf" ? await renderBalancedGermanyResume(selected.model, selected.theme)
    : await renderPdfDocument(selected.model, selected.theme);
  const extraction = await extractResumeTextFromBytes({ sourceFileId: "in-memory-germany-output",
    sourceMimeType: "application/pdf", sourceExtension: "pdf", bytes });
  if (extraction.status !== "success" || !extraction.normalizedText || !extraction.pageCount) {
    throw new ExtractionInfrastructureError();
  }
  if (input.kind === "anschreiben" && extraction.pageCount !== 1) throw new GermanyLetterOverflowError();
  const assessmentInput = { text: extraction.normalizedText, pageCount: extraction.pageCount, warnings: extraction.warnings };
  return { bytes, pageCount: extraction.pageCount, templateVersion: selected.model.templateVersion,
    // Cover letters must never receive a resume ATS score.
    assessment: input.kind === "anschreiben" ? null : {
      algorithmVersion: input.intake.language === "de" ? GERMAN_DOCUMENT_ATS_ALGORITHM_VERSION : DOCUMENT_ATS_ALGORITHM_VERSION,
      result: input.intake.language === "de" ? assessGermanResumeDocument(assessmentInput) : assessExtractedResumeDocument(assessmentInput),
    },
  };
}
