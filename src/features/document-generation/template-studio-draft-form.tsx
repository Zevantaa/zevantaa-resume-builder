"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import type { PdfOutputKind } from "./pdf/pdf-filename";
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


type VisualField = "identity.fullName" | "identity.email" | "identity.phone" |
  "identity.location" | "target.jobTitle" | "profile.summary" |
  "profile.experience" | "profile.education" | "profile.skills" | "profile.languages" |
  "letter.recipient" | "letter.body";
type VisualBlock =
  | { kind: "field"; field: VisualField; label?: string }
  | { kind: "section"; title: string; fields: VisualField[] }
  | { kind: "divider" };
type VisualDraft = {
  schemaVersion: 1; outputKind: PdfOutputKind; title: string;
  pageSize: "A4" | "LETTER"; accentColor: string; blocks: VisualBlock[];
};
const FIELD_CHOICES: { value: VisualField; label: string }[] = [
  { value: "identity.fullName", label: "Full name" },
  { value: "identity.email", label: "Email" },
  { value: "identity.phone", label: "Phone" },
  { value: "identity.location", label: "Location" },
  { value: "target.jobTitle", label: "Target job title" },
  { value: "profile.summary", label: "Professional summary" },
  { value: "profile.experience", label: "Experience" },
  { value: "profile.education", label: "Education" },
  { value: "profile.skills", label: "Skills" },
  { value: "profile.languages", label: "Languages" },
  { value: "letter.recipient", label: "Letter recipient" },
  { value: "letter.body", label: "Letter body" },
];
const SECTION_CHOICES: VisualField[] = [
  "profile.summary", "profile.experience", "profile.education",
  "profile.skills", "profile.languages",
];
const OUTPUT_CHOICES: { value: PdfOutputKind; label: string }[] = [
  { value: "global-ats-resume", label: "Global ATS Resume" },
  ...([1,2,3,4,5] as const).map(index => ({
    value: `domestic-resume-${index}` as PdfOutputKind,
    label: `Domestic Resume ${index}`,
  })),
  { value: "gcc-resume", label: "GCC Resume" },
  { value: "europass-eu-resume", label: "Europass Resume" },
  { value: "germany-lebenslauf", label: "Germany Lebenslauf" },
  { value: "germany-anschreiben", label: "Germany Anschreiben" },
  { value: "general-corporate-cover-letter", label: "General Corporate Cover Letter" },
  { value: "international-relocation-cover-letter", label: "International Relocation Letter" },
  { value: "technology-startup-cover-letter", label: "Technology & Startup Letter" },
];
function isLetter(kind: PdfOutputKind): boolean {
  return kind.endsWith("-cover-letter") || kind === "germany-anschreiben";
}
function defaultBlocks(kind: PdfOutputKind): VisualBlock[] {
  return isLetter(kind)
    ? [{ kind: "field", field: "letter.body", label: "Application Letter" }]
    : [{ kind: "field", field: "identity.fullName", label: "Full Name" },
      { kind: "section", title: "Professional Experience", fields: ["profile.experience"] },
      { kind: "section", title: "Education", fields: ["profile.education"] },
      { kind: "section", title: "Skills", fields: ["profile.skills"] }];
}

function parseVisualDraft(source: string): VisualDraft | null {
  try {
    const value: unknown = JSON.parse(source);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const item = value as Record<string, unknown>;
    if (typeof item.outputKind !== "string" ||
        !OUTPUT_CHOICES.some(choice => choice.value === item.outputKind) ||
        item.schemaVersion !== 1 ||
        !Array.isArray(item.blocks)) return null;
    // The server remains the authority for final strict validation.
    if (typeof item.title !== "string" ||
        (item.pageSize !== "A4" && item.pageSize !== "LETTER") ||
        typeof item.accentColor !== "string" || !/^#[0-9a-fA-F]{6}$/u.test(item.accentColor) ||
        item.blocks.length < 1 || item.blocks.length > 24) return null;
    const known = new Set(FIELD_CHOICES.map(choice => choice.value));
    if (!item.blocks.every(block => {
      if (!block || typeof block !== "object" || Array.isArray(block)) return false;
      const entry = block as Record<string, unknown>;
      if (entry.kind === "divider") return true;
      if (entry.kind === "field") return typeof entry.field === "string" && known.has(entry.field as VisualField);
      if (entry.kind === "section") return typeof entry.title === "string" &&
        Array.isArray(entry.fields) && entry.fields.length > 0 &&
        entry.fields.every((field: unknown) => typeof field === "string" && known.has(field as VisualField));
      return false;
    })) return null;
    return value as VisualDraft;
  } catch { return null; }
}
function formatVisualDraft(value: VisualDraft): string {
  return JSON.stringify(value, null, 2);
}

/** UI only handles a constrained JSON document; neither HTML nor executable scripts. */
export function TemplateStudioDraftForm({initialKind}: {initialKind?: string} = {}) {
  const [state, action, pending] = useActionState(saveTemplateStudioDraftAction, initial);
  const [preview, previewAction, previewPending] = useActionState(previewTemplateStudioAction,
    { status: "idle", message: "" } as StudioPreviewState);
  const [source, setSource] = useState(() => { const kind = OUTPUT_CHOICES.find(x => x.value === initialKind); return kind ? formatVisualDraft({schemaVersion:1, outputKind:kind.value,title:kind.label,pageSize:"A4",accentColor:"#0F2042",blocks:defaultBlocks(kind.value)}) : SAMPLE; });
  const [advanced, setAdvanced] = useState(false);
  const visual = parseVisualDraft(source);
  const letterFields = visual ? isLetter(visual.outputKind) : false;
  const allowedChoices = letterFields ? FIELD_CHOICES.filter(field => field.value.startsWith("letter."))
    : FIELD_CHOICES.filter(field => !field.value.startsWith("letter."));
  const allowedSections = letterFields ? (["letter.recipient", "letter.body"] as VisualField[])
    : SECTION_CHOICES;
  function changeVisual(change: (draft: VisualDraft) => VisualDraft) {
    if (!visual) return;
    setSource(formatVisualDraft(change(visual)));
  }
  function updateBlock(index: number, block: VisualBlock) {
    changeVisual(draft => ({ ...draft, blocks: draft.blocks.map((item, i) => i === index ? block : item) }));
  }
  function moveBlock(index: number, offset: number) {
    changeVisual(draft => {
      const blocks = [...draft.blocks];
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= blocks.length) return draft;
      [blocks[index], blocks[nextIndex]] = [blocks[nextIndex], blocks[index]];
      return { ...draft, blocks };
    });
  }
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
      <h2 className="type-heading-3" id="studio-draft-heading">Customize your design</h2>
      <p className="type-supporting">Choose the page format, colors and sections, then preview and save your design.</p>
    </header>
    <div className="studio-split"><div className="studio-controls layout-stack">
    <details><summary>Advanced import</summary><label className="regional-field" htmlFor="studio-json-file"><span>Import design manifest (.json)</span>
      <input accept=".json,application/json" disabled={pending} id="studio-json-file"
        onChange={importJson} type="file" />
    </label>
    </details>
    {fileError && <p role="alert" className="type-supporting">{fileError}</p>}

    <div className="layout-stack final-studio-editor" aria-label="Visual document template editor">
      <h3 className="type-heading-3">Design your document template</h3>
      <p className="type-supporting">Use these controls to organize headings, resume sections, page format and accent color. Candidate information is always taken from the confirmed career profile; these controls cannot edit or delete candidate facts.</p>
      {visual ? <>
        <div className="regional-field">
          <label htmlFor="studio-visual-family">Document format</label>
          <select id="studio-visual-family" value={visual.outputKind} onChange={event => {
            const kind = event.target.value as PdfOutputKind;
            changeVisual(draft => ({ ...draft, outputKind: kind,
              title: OUTPUT_CHOICES.find(choice => choice.value === kind)?.label ?? draft.title,
              blocks: defaultBlocks(kind) }));
          }}>
            {OUTPUT_CHOICES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <div className="regional-field">
          <label htmlFor="studio-visual-title">Template name</label>
          <input id="studio-visual-title" maxLength={120} value={visual.title}
            onChange={event => changeVisual(draft => ({ ...draft, title: event.target.value }))} />
        </div>
        <div className="regional-field">
          <label htmlFor="studio-visual-page">Paper size</label>
          <select id="studio-visual-page" value={visual.pageSize}
            onChange={event => changeVisual(draft => ({ ...draft, pageSize: event.target.value as "A4" | "LETTER" }))}>
            <option value="A4">A4 — international</option>
            <option value="LETTER">Letter — North America</option>
          </select>
        </div>
        <div className="regional-field">
          <label htmlFor="studio-visual-accent">Accent color</label>
          <input id="studio-visual-accent" type="color" value={visual.accentColor}
            onChange={event => changeVisual(draft => ({ ...draft, accentColor: event.target.value.toUpperCase() }))} />
        </div>
        <h4 className="type-heading-3">Layout order</h4>
        {visual.blocks.map((block, index) => <div key={index}
          className="dashboard-workspace-panel layout-stack">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{block.kind === "section" ? block.title : block.kind === "field" ? FIELD_CHOICES.find(x => x.value === block.field)?.label : "Divider"}</strong>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="type-button" aria-label={"Move block " + (index + 1) + " up"}
                disabled={index === 0} onClick={() => moveBlock(index, -1)}>Up</button>
              <button type="button" className="type-button" aria-label={"Move block " + (index + 1) + " down"}
                disabled={index === visual.blocks.length - 1} onClick={() => moveBlock(index, 1)}>Down</button>
              <button type="button" className="type-button"
                disabled={visual.blocks.length <= 1}
                onClick={() => changeVisual(draft => ({ ...draft, blocks: draft.blocks.filter((_, i) => i !== index) }))}>Remove</button>
            </div>
          </div>
          {block.kind === "section" && <>
            <label className="regional-field">Section heading
              <input maxLength={80} value={block.title}
                onChange={event => updateBlock(index, { ...block, title: event.target.value })} />
            </label>
            <label className="regional-field">Career information shown in this section
              <select value={block.fields[0] ?? (letterFields ? "letter.body" : "profile.summary")}
                onChange={event => updateBlock(index, { ...block, fields: [event.target.value as VisualField] })}>
                {allowedSections.map(field => <option key={field} value={field}>
                  {FIELD_CHOICES.find(choice => choice.value === field)?.label}
                </option>)}
              </select>
            </label>
          </>}
          {block.kind === "field" && <label className="regional-field">Information
            <select value={block.field} onChange={event => updateBlock(index,
              { kind: "field", field: event.target.value as VisualField, ...(block.label ? { label: block.label } : {}) })}>
              {allowedChoices.map(field => <option key={field.value} value={field.value}>{field.label}</option>)}
            </select>
          </label>}
          {block.kind === "divider" && <p className="type-supporting">Decorative horizontal divider, without candidate data.</p>}
        </div>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="type-button" disabled={visual.blocks.length >= 24}
            onClick={() => changeVisual(draft => ({ ...draft, blocks: [...draft.blocks,
              { kind: "section", title: letterFields ? "Letter Body" : "Additional Details", fields: [letterFields ? "letter.body" : "profile.languages"] }] }))}>Add section</button>
          <button type="button" className="type-button" disabled={visual.blocks.length >= 24}
            onClick={() => changeVisual(draft => ({ ...draft, blocks: [...draft.blocks,
              { kind: "divider" }] }))}>Add divider</button>
        </div>
        <p className="type-supporting">Even when a section is not listed above, the real Global ATS renderer retains every verified candidate section. Use Preview and Save below to validate and version your design. Activating a saved version requires separate administrator approval and the runtime release switch.</p>
      </> : <p role="status" className="type-supporting">The imported manifest cannot be represented safely in the visual editor. Inspect it in Advanced JSON, or choose a supported design.</p>}
      <button type="button" className="type-button" onClick={() => setAdvanced(value => !value)}
        aria-expanded={advanced} aria-controls="studio-json-editor">
        {advanced ? "Hide advanced JSON" : "Show advanced JSON"}
      </button>
    </div>
    <form action={action} onSubmit={() => setSaveRequestedSource(source)} className="layout-stack">
      <label className="regional-field" htmlFor="studio-manifest" id="studio-json-editor" hidden={!advanced}><span>Validated JSON design definition</span>
        <textarea id="studio-manifest" name="manifest" rows={14} spellCheck={false}
          value={source} onChange={event => setSource(event.target.value)} disabled={pending}
          maxLength={24576} required />
      </label>
      <p className="type-supporting">After editing, refresh the preview before publishing.</p>
      <p className="type-supporting">Saved drafts are immutable and are not used for generated client documents until
        separately reviewed and explicitly published. Current live templates remain unchanged.</p>
      {savedDraftMatchesCurrent && state.message && <p role={state.status === "error" ? "alert" : "status"} className="type-supporting">
        {state.message}
      </p>}
      {savedDraftMatchesCurrent && state.draftId && <code>{state.draftId}</code>}
      <button className="type-button dashboard-primary-link" type="submit" disabled={pending || Boolean(fileError)}>
        {pending ? "Saving draft…" : "Save template draft"}
      </button>
    </form>
    </div><aside className="studio-preview layout-stack"><h3 className="type-heading-3">Document preview</h3><p className="type-supporting">Generate a sample using fictional candidate information.</p>
    <form action={previewAction} onSubmit={() => setPreviewRequestedSource(source)} className="layout-stack">
      <input type="hidden" name="manifest" value={source} />
      <button className="type-button" type="submit"
        disabled={previewPending || pending || Boolean(fileError)}>
        {previewPending ? "Validating fictional PDF…" : "Preview sample PDF"}
      </button>
      {previewMatchesCurrent && preview.message && <p className="type-supporting" role={preview.status === "error" ? "alert" : "status"}>
        {preview.message}
      </p>}
      {previewMatchesCurrent && preview.status === "ready" && preview.pdfBase64 && <>
        <p className="type-supporting">Validated {preview.pageCount} page(s) using fictional candidate data only.</p>
        <iframe title="Generated sample PDF" className="studio-pdf-frame" src={"data:application/pdf;base64," + preview.pdfBase64} />
        <a className="type-button" download="zevantaa-fictional-template-preview.pdf"
          href={"data:application/pdf;base64," + preview.pdfBase64}>Download sample PDF</a>
      </>}
    </form>
    </aside></div>
  </section>;
}
