"use server";

import { requireApplicationRole } from "@/features/authentication/authorization";
import { buildTemplateStudioPreviewModel } from "./template-studio-preview-model";
import { StudioDraftValidationError } from "./template-studio-draft.ts";

export type StudioPreviewState = {
  status: "idle" | "ready" | "error";
  message: string;
  pageCount?: number;
  pdfBase64?: string;
};

/** Admin-only, in-memory, fictional-only PDF preview. No database writes. */
export async function previewTemplateStudioAction(
  _previous: StudioPreviewState, form: FormData,
): Promise<StudioPreviewState> {
  const actor = await requireApplicationRole("admin");
  if (form.getAll("manifest").length !== 1 ||
      [...form.keys()].some(key => key !== "manifest")) {
    return { status: "error", message: "Only a single static JSON manifest is accepted." };
  }
  const source = form.get("manifest");
  if (typeof source !== "string" || !source.trim() || Buffer.byteLength(source, "utf8") > 24576) {
    return { status: "error", message: "Provide a JSON manifest no larger than 24 KB." };
  }
  try {
    if (process.env.NODE_ENV === "production") {
      const { enforceRateLimit } = await import("@/lib/security/rate-limit");
      await enforceRateLimit("career-save", actor.userId!, 8);
    }
    const { model, accentColor } = buildTemplateStudioPreviewModel(JSON.parse(source));
    const { renderPdfDocument } = await import("./pdf/render-pdf");
    const bytes = await renderPdfDocument(model, { accentColor });
    if (!bytes.length || bytes.length > 1024 * 1024 ||
        bytes.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return { status: "error", message: "Preview failed output-size or PDF integrity validation." };
    }
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({ data: new Uint8Array(bytes),
      disableFontFace: true, useSystemFonts: true, isEvalSupported: false });
    try {
      const pdf = await task.promise;
      const count = pdf.numPages;
      if (count < 1 || count > 6) {
        return { status: "error", message: "Preview exceeds the allowed six-page limit." };
      }
      let searchable = 0;
      for (let i = 1; i <= count; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1 });
        const expected = model.pageSize === "LETTER" ? [612, 792] : [595.28, 841.89];
        if (Math.abs(viewport.width - expected[0]) > 2 ||
            Math.abs(viewport.height - expected[1]) > 2) {
          return { status: "error", message: "Preview page size is invalid." };
        }
        const content = await page.getTextContent();
        searchable += content.items.reduce((sum, item) =>
          sum + ("str" in item ? item.str.replace(/\s/gu, "").length : 0), 0);
      }
      if (searchable < 60) {
        return { status: "error", message: "Preview has insufficient selectable text." };
      }
      return { status: "ready", message: "Fictional PDF preview validated. This does not publish the template.",
        pageCount: count, pdfBase64: bytes.toString("base64") };
    } finally { await task.destroy(); }
  } catch (error) {
    if (error instanceof StudioDraftValidationError || error instanceof SyntaxError) {
      return { status: "error", message: error instanceof StudioDraftValidationError
        ? error.message : "Template JSON is malformed." };
    }
    return { status: "error", message: "Preview could not be rendered or validated." };
  }
}
