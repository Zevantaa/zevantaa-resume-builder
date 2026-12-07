import "server-only";
import type { PdfDocumentModel } from "./pdf/pdf-model";
import type { PdfThemeOverrides } from "./pdf/pdf-theme";
import { renderPdfDocument } from "./pdf/render-pdf";

async function geometry(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), disableFontFace: true, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    const occupancy: number[] = [];
    for (let i = Math.max(1, pdf.numPages - 1); i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const ys = content.items.flatMap(item => "str" in item && item.str.trim() ? [item.transform[5]] : []);
      occupancy.push(ys.length ? (Math.max(...ys) - Math.min(...ys)) / page.view[3] : 0);
    }
    return { pages: pdf.numPages, occupancy };
  } finally { await task.destroy(); }
}

/** Bounded measured reflow: move whole final roles, never shorten facts or reduce fonts.
 * Keep a candidate only if it improves the least-filled trailing page without adding pages.
 */
export async function renderBalancedGermanyResume(model: PdfDocumentModel, theme: PdfThemeOverrides) {
  let bytes = await renderPdfDocument(model, theme);
  let measured = await geometry(bytes);
  const experience = model.sections.find(section => section.id === "experience");
  if (measured.pages < 2 || measured.occupancy.at(-1)! >= 0.4 || !experience || experience.blocks.length < 4) return bytes;
  let quality = Math.min(...measured.occupancy);
  for (let trailing = 2; trailing <= Math.min(5, experience.blocks.length - 1); trailing++) {
    const index = experience.blocks.length - trailing;
    const candidate: PdfDocumentModel = { ...model, sections: model.sections.map(section => section === experience
      ? { ...section, blocks: [...section.blocks.slice(0, index), { kind: "page-break" }, ...section.blocks.slice(index)] } : section) };
    const rendered = await renderPdfDocument(candidate, theme);
    const next = await geometry(rendered);
    const nextQuality = Math.min(...next.occupancy);
    if (next.pages === measured.pages && nextQuality > quality) {
      bytes = rendered; measured = next; quality = nextQuality;
    }
    if (quality >= 0.6) break;
  }
  return bytes;
}
