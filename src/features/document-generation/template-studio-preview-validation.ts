import "server-only";

import { buildTemplateStudioPreviewModel } from "./template-studio-preview-model";
import { renderPdfDocument } from "./pdf/render-pdf";

/** Render only fictional information and reject weak, clipped or non-searchable
 * PDFs. Both preview and activation must use this same quality gate.
 * Never persists bytes and never loads a candidate record.
 */
export async function renderAndValidateStudioPreview(input: unknown) {
  const { model, accentColor } = buildTemplateStudioPreviewModel(input);
  const bytes = await renderPdfDocument(model, { accentColor });
  if (!bytes.length || bytes.length > 1024 * 1024 ||
      bytes.subarray(0,5).toString("ascii") !== "%PDF-") {
    throw new Error("Studio preview PDF failed its integrity or size limit.");
  }
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes),
    disableFontFace: true, useSystemFonts: true, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    if (pdf.numPages < 1 || pdf.numPages > 6) {
      throw new Error("Studio preview exceeds the six-page quality threshold.");
    }
    let totalText = 0;
    let sampleMarker = false;
    for (let i=1;i<=pdf.numPages;i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({scale:1});
      const expected = model.pageSize === "LETTER" ? [612,792] : [595.28,841.89];
      if (Math.abs(viewport.width-expected[0]) > 2 ||
          Math.abs(viewport.height-expected[1]) > 2) {
        throw new Error("Studio preview paper geometry mismatch.");
      }
      const content = await page.getTextContent();
      const parts: string[] = [];
      for (const item of content.items) {
        if (!("str" in item)) continue;
        if (item.str.trim()) {
          parts.push(item.str);
          const x=item.transform[4], y=item.transform[5];
          if (!Number.isFinite(x) || !Number.isFinite(y) ||
              x < 18 || x + item.width > viewport.width - 16 ||
              y < 16 || y > viewport.height - 16) {
            throw new Error("Studio preview content exceeds its page bounds.");
          }
        }
      }
      const text = parts.join(" ");
      sampleMarker ||= text.includes("SAMPLE ONLY");
      totalText += text.replace(/\s/gu,"").length;
    }
    if (totalText < 60 || !sampleMarker) {
      throw new Error("Studio preview lacks selectable fictional content or watermark.");
    }
    return { bytes, pageCount: pdf.numPages };
  } finally {
    await task.destroy();
  }
}
