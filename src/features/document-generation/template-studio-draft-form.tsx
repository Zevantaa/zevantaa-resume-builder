"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { saveTemplateStudioDraftAction, type StudioDraftActionState } from "./save-template-studio-draft-action";
import { previewTemplateStudioAction, type StudioPreviewState } from "./preview-template-studio-action";

const initial: StudioDraftActionState = { status: "idle", message: "" };

const SAMPLE = JSON.stringify({
  schemaVersion: 1, outputKind: "global-ats-resume",
  title: "Professional Resume Draft", pageSize: "A4", accentColor: "#0F2042",
  blocks: [
    { kind: "field", field: "identity.fullName", label: "Full Name" },
    { kind: "section", title: "Professional Profile", fields: ["profile.summary"] },
    { kind: "section", title: "Experience", fields: ["profile.experience"] },
    { kind: "section", title: "Education", fields: ["profile.education"] },
    { kind: "section", title: "Skills", fields: ["profile.skills"] },
  ],
}, null, 2);

/** UI only handles a constrained JSON document; neither HTML nor executable scripts. */
export function TemplateStudioDraftForm() {
  const [state, action, pending] = useActionState(saveTemplateStudioDraftAction, initial);
  const [preview, previewAction, previewPending] = useActionState(previewTemplateStudioAction,
    { status: "idle", message: "" } as StudioPreviewState);
  const [source, setSource] = useState(SAMPLE);
  const [fileError, setFileError] = useState("");
  const [previewRequestedSource, setPreviewRequestedSource] = useState<string | null>(null);
  const [saveRequestedSource, setSaveRequestedSource] = useState<string | null>(null);
  const previewMatchesCurrent = previewRequestedSource === source;
  const savedDraftMatchesCurrent = saveRequestedSource === source;
  async function importJson(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".json") || file.size < 1 || file.size > 24576 ||
        (file.type && !["application/json", "text/json", "text/plain"].includes(file.type))) {
      setFileError("Use a JSON manifest file no larger than 24 KB.");
      event.target.value = "";
      return;
    }
    const text = await file.text();
    if (new TextEncoder().encode(text).length > 24576) {
      setFileError("The JSON file exceeds 24 KB.");
    } else {
      setSource(text);
      setFileError("");
    }
    event.target.value = "";
  }
  return <section className="dashboard-workspace-panel layout-stack" aria-labelledby="studio-draft-heading">
    <header>
      <h2 className="type-heading-3" id="studio-draft-heading">Create a safe template draft</h2>
      <p className="type-supporting">Import a structured JSON design manifest or edit the example. Only allowlisted fields
        and layout blocks are accepted. Uploading HTML, DOCX, scripts or external assets is not supported.</p>
    </header>
    <label className="regional-field" htmlFor="studio-json-file"><span>Import design manifest (.json)</span>
      <input accept=".json,application/json" disabled={pending} id="studio-json-file"
        onChange={importJson} type="file" />
    </label>
    {fileError && <p role="alert" className="type-supporting">{fileError}</p>}
    <form action={action} onSubmit={() => setSaveRequestedSource(source)} className="layout-stack">
      <label className="regional-field" htmlFor="studio-manifest"><span>Validated JSON design definition</span>
        <textarea id="studio-manifest" name="manifest" rows={14} spellCheck={false}
          value={source} onChange={event => setSource(event.target.value)} disabled={pending}
          maxLength={24576} required />
      </label>
      <p className="type-supporting">Editing the manifest after saving or previewing invalidates the displayed confirmation or preview until it is resubmitted.</p>
      <p className="type-supporting">Saved drafts are immutable and are not used for generated client documents until
        separately reviewed and explicitly published. Current live templates remain unchanged.</p>
      {savedDraftMatchesCurrent && state.message && <p role={state.status === "error" ? "alert" : "status"} className="type-supporting">
        {state.message}
      </p>}
      {savedDraftMatchesCurrent && state.draftId && <code>{state.draftId}</code>}
      <button className="type-button dashboard-primary-link" type="submit" disabled={pending || Boolean(fileError)}>
        {pending ? "Saving immutable draft…" : "Save template draft"}
      </button>
    </form>
    <form action={previewAction} onSubmit={() => setPreviewRequestedSource(source)} className="layout-stack">
      <input type="hidden" name="manifest" value={source} />
      <button className="type-button" type="submit"
        disabled={previewPending || pending || Boolean(fileError)}>
        {previewPending ? "Validating fictional PDF…" : "Preview fictional PDF"}
      </button>
      {previewMatchesCurrent && preview.message && <p className="type-supporting" role={preview.status === "error" ? "alert" : "status"}>
        {preview.message}
      </p>}
      {previewMatchesCurrent && preview.status === "ready" && preview.pdfBase64 && <>
        <p className="type-supporting">Validated {preview.pageCount} page(s) using fictional candidate data only.</p>
        <a className="type-button" download="zevantaa-fictional-template-preview.pdf"
          href={"data:application/pdf;base64," + preview.pdfBase64}>Download fictional preview PDF</a>
      </>}
    </form>
  </section>;
}
