import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
  if ((specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.endsWith(".ts") && !/\.[cm]?[jt]s$/.test(specifier)) {
    return nextResolve(specifier + ".ts", context);
  }
  return nextResolve(specifier, context);
} });

const { buildTemplateStudioPreviewModel } = await import("../src/features/document-generation/template-studio-preview-model.ts");
const { renderPdfDocument } = await import("../src/features/document-generation/pdf/render-pdf.ts");
const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");

const draft = (pageSize) => ({
  schemaVersion: 1, outputKind: "global-ats-resume", title: "Sample Draft",
  pageSize, accentColor: "#0F2042",
  blocks: [
    { kind: "field", field: "identity.fullName" },
    { kind: "field", field: "identity.email" },
    { kind: "section", title: "Professional Summary", fields: ["profile.summary"] },
    { kind: "section", title: "Professional Experience", fields: ["profile.experience"] },
    { kind: "section", title: "Education and Skills", fields: ["profile.education", "profile.skills"] },
  ],
});

for (const pageSize of ["A4", "LETTER"]) {
  test(`Template Studio ${pageSize} preview is actual searchable fictional PDF without clipped text`, async () => {
    const {model, accentColor} = buildTemplateStudioPreviewModel(draft(pageSize));
    const buffer = await renderPdfDocument(model, { accentColor });
    assert.equal(buffer.subarray(0,5).toString("ascii"), "%PDF-");
    assert.ok(buffer.length < 1024*1024);
    const task = getDocument({data:new Uint8Array(buffer), disableFontFace:true,isEvalSupported:false});
    const pdf = await task.promise;
    try {
      assert.ok(pdf.numPages >= 1 && pdf.numPages <= 6);
      const lines = [];
      for(let i=1;i<=pdf.numPages;i++){
        const page = await pdf.getPage(i);
        const expected=pageSize==="A4"?[595.28,841.89]:[612,792];
        assert.ok(Math.abs(page.view[2]-expected[0])<2);
        assert.ok(Math.abs(page.view[3]-expected[1])<2);
        const items=(await page.getTextContent()).items.filter(item=>"str" in item && item.str.trim());
        assert.ok(items.length > 4);
        for(const item of items){
          assert.ok(item.transform[4]>=20 && item.transform[4] + item.width <= page.view[2]-18,
            `Horizontal page overflow: ${item.str}`);
          assert.ok(item.transform[5]>=18 && item.transform[5] <= page.view[3]-18,
            `Vertical page overflow: ${item.str}`);
          lines.push(item.str);
        }
      }
      const text=lines.join(" ");
      assert.match(text,/Mira Sample/u);
      assert.match(text,/Fictional University/u);
      assert.match(text,/SAMPLE ONLY/u);
      assert.doesNotMatch(text,/Candidate confidential|Actual candidate/u);
    }finally{await task.destroy();}
  });
}

const { renderAndValidateStudioPreview } = await import(
  "../src/features/document-generation/template-studio-preview-validation.ts");
for (const paper of ["A4", "LETTER"]) {
  test(`Shared Studio publish gate accepts the same searchable fictional ${paper} preview`, async()=>{
    const checked=await renderAndValidateStudioPreview(draft(paper));
    assert.ok(checked.bytes.subarray(0,5).toString("ascii")==="%PDF-");
    assert.ok(checked.pageCount>=1 && checked.pageCount<=6);
  });
}
