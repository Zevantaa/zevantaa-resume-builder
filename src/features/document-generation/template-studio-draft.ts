import { createHash } from "node:crypto";
import { TEMPLATE_REFERENCE_STATUS } from "./template-version.ts";
import type { PdfOutputKind } from "./pdf/pdf-filename";

/**
 * Admin Template Studio v0: inert, validated design manifest only.
 * Never evaluates imported markup, remote assets, React components or source code.
 * No database writes, publication or active-version routing are implemented here.
 */
export type StudioField = "identity.fullName" | "identity.email" | "identity.phone" |
  "identity.location" | "target.jobTitle" | "profile.summary" |
  "profile.experience" | "profile.education" | "profile.skills" |
  "profile.languages" | "letter.recipient" | "letter.body";

export type StudioBlock =
  | { kind: "field"; field: StudioField; label?: string }
  | { kind: "section"; title: string; fields: StudioField[] }
  | { kind: "divider" };

export type StudioDraft = Readonly<{
  schemaVersion: 1;
  outputKind: PdfOutputKind;
  title: string;
  pageSize: "A4" | "LETTER";
  accentColor: string;
  blocks: StudioBlock[];
}>;

export type StudioDraftSnapshot = Readonly<{
  id: string;
  contentHash: string;
  status: "draft";
  manifest: StudioDraft;
}>;

const FIELDS = new Set<StudioField>([
  "identity.fullName", "identity.email", "identity.phone", "identity.location",
  "target.jobTitle", "profile.summary", "profile.experience", "profile.education",
  "profile.skills", "profile.languages", "letter.recipient", "letter.body",
]);
const OUTPUTS = new Set(Object.keys(TEMPLATE_REFERENCE_STATUS));
const LIMIT_BYTES = 24 * 1024;
const HEX = /^#[0-9a-fA-F]{6}$/u;
const LABEL = /^[\p{L}\p{N}\p{M}\s,.'()&:\-/]+$/u;

export class StudioDraftValidationError extends Error {
  constructor(message: string) { super(message); this.name = "StudioDraftValidationError"; }
}

function record(input: unknown, permitted: readonly string[], label: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.getPrototypeOf(input) !== Object.prototype ||
      Object.keys(input).some(key => !permitted.includes(key))) {
    throw new StudioDraftValidationError(`Invalid ${label} keys or object.`);
  }
  return input as Record<string, unknown>;
}
function boundedLabel(input: unknown, name: string, maximum: number): string {
  if (typeof input !== "string" || input.length > maximum || !input.trim() || [...input].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || !LABEL.test(input)) {
    throw new StudioDraftValidationError(`Invalid ${name}.`);
  }
  return input.trim();
}
function field(input: unknown): StudioField {
  if (typeof input !== "string" || !FIELDS.has(input as StudioField)) {
    throw new StudioDraftValidationError("Unknown or unsupported template field.");
  }
  return input as StudioField;
}

/** Strict, deterministic and repeatable parsing. Only known design primitives survive. */
export function validateStudioDraft(input: unknown): StudioDraft {
  const original = JSON.stringify(input);
  if (!original || Buffer.byteLength(original, "utf8") > LIMIT_BYTES) {
    throw new StudioDraftValidationError("Template manifest exceeds the allowed size.");
  }
  const draft = record(input, ["schemaVersion", "outputKind", "title", "pageSize", "accentColor", "blocks"], "manifest");
  if (draft.schemaVersion !== 1) throw new StudioDraftValidationError("Unsupported template schema version.");
  if (typeof draft.outputKind !== "string" || !OUTPUTS.has(draft.outputKind)) {
    throw new StudioDraftValidationError("Unknown template output category.");
  }
  if (draft.pageSize !== "A4" && draft.pageSize !== "LETTER") {
    throw new StudioDraftValidationError("Invalid page size.");
  }
  if (typeof draft.accentColor !== "string" || !HEX.test(draft.accentColor)) {
    throw new StudioDraftValidationError("Only six-digit static hex accent colors are allowed.");
  }
  if (!Array.isArray(draft.blocks) || !draft.blocks.length || draft.blocks.length > 24) {
    throw new StudioDraftValidationError("Supply 1–24 validated layout blocks.");
  }
  const blocks: StudioBlock[] = draft.blocks.map((item, i) => {
    const block = record(item, ["kind", "field", "label", "title", "fields"], `block ${i + 1}`);
    if (block.kind === "divider") {
      if (Object.keys(block).length !== 1) throw new StudioDraftValidationError("Divider cannot contain extra fields.");
      return { kind: "divider" };
    }
    if (block.kind === "field") {
      if (block.title !== undefined || block.fields !== undefined) throw new StudioDraftValidationError("Invalid field block.");
      return { kind: "field", field: field(block.field),
        ...(block.label === undefined ? {} : { label: boundedLabel(block.label, "field label", 64) }) };
    }
    if (block.kind === "section") {
      if (block.field !== undefined || block.label !== undefined || !Array.isArray(block.fields) ||
          block.fields.length < 1 || block.fields.length > 12) {
        throw new StudioDraftValidationError("Section must contain 1–12 fields.");
      }
      const fields = block.fields.map(field);
      if (new Set(fields).size !== fields.length) throw new StudioDraftValidationError("Duplicate section fields.");
      return { kind: "section", title: boundedLabel(block.title, "section title", 80), fields };
    }
    throw new StudioDraftValidationError("Unsupported layout block.");
  });
  const isLetter = String(draft.outputKind).endsWith("cover-letter") || draft.outputKind === "germany-anschreiben";
  const expectedField = isLetter ? "letter.body" : "identity.fullName";
  const allFields = blocks.flatMap(block => block.kind === "field" ? [block.field] : block.kind === "section" ? block.fields : []);
  if (!allFields.includes(expectedField)) {
    throw new StudioDraftValidationError(`Template requires ${expectedField}.`);
  }
  return {
    schemaVersion: 1, outputKind: draft.outputKind as PdfOutputKind,
    title: boundedLabel(draft.title, "template title", 120),
    pageSize: draft.pageSize, accentColor: draft.accentColor.toUpperCase(), blocks,
  };
}

/** Hash of validated, canonical content. Never overwrite previously created snapshots. */
export function createStudioDraftSnapshot(input: unknown): StudioDraftSnapshot {
  const manifest = validateStudioDraft(input);
  const contentHash = createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
  return { id: `studio-draft-sha256-${contentHash}`, contentHash, status: "draft", manifest };
}
