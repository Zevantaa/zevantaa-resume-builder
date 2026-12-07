import type { GermanyIntake } from "@/types/germany-intake";

export class GermanyIntakeValidationError extends Error {}
const fail = (): never => { throw new GermanyIntakeValidationError("Review the Germany fields, dates and explicit confirmations."); };
const fields = ["language", "targetJobTitle", "workAuthorization", "nationality", "birthDate", "birthPlace", "noticePeriod",
  "germanCefr", "englishCefr", "photograph", "gapReviews", "letter"];
function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(k => !keys.includes(k))) return fail();
  return value as Record<string, unknown>;
}
function text(value: unknown, max: number, required = false): string | undefined {
  if ((value === undefined || value === "") && !required) return undefined;
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) return fail();
  return value.trim();
}
const date = (value: unknown) => {
  const result = text(value, 10, true)!;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || !Number.isFinite(Date.parse(result)) || new Date(result).toISOString().slice(0, 10) !== result) return fail();
  return result;
};
const uuid = (value: unknown) => {
  const result = text(value, 36, true)!;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(result)) return fail();
  return result;
};

/** Strict request parser. No default language/CEFR, visa claims or gap explanations. */
export function validateGermanyIntake(value: unknown): GermanyIntake {
  const v = object(value, fields);
  if (v.language !== "en" && v.language !== "de") return fail();
  const result: GermanyIntake = { language: v.language, targetJobTitle: text(v.targetJobTitle, 200, true)!, gapReviews: [] };
  for (const key of ["workAuthorization", "nationality", "birthPlace", "noticePeriod"] as const) {
    const content = text(v[key], 200); if (content) result[key] = content;
  }
  if (v.birthDate) result.birthDate = date(v.birthDate);
  for (const key of ["germanCefr", "englishCefr"] as const) {
    if (v[key] !== undefined && !["A1", "A2", "B1", "B2", "C1", "C2"].includes(String(v[key]))) return fail();
    if (v[key]) result[key] = v[key] as GermanyIntake[typeof key];
  }
  if (!Array.isArray(v.gapReviews) || v.gapReviews.length > 100) return fail();
  result.gapReviews = v.gapReviews.map(value => {
    const gap = object(value, ["key", "reviewed", "explanation"]);
    const key = text(gap.key, 15, true)!;
    if (!/^\d{4}-(0[1-9]|1[0-2])\/\d{4}-(0[1-9]|1[0-2])$/.test(key) || typeof gap.reviewed !== "boolean") return fail();
    return { key, reviewed: gap.reviewed, ...(gap.explanation ? { explanation: text(gap.explanation, 500)! } : {}) };
  });
  if (new Set(result.gapReviews.map(g => g.key)).size !== result.gapReviews.length) return fail();
  if (v.photograph !== undefined) {
    const photo = object(v.photograph, ["fileId", "consentedFileId", "consentAt"]);
    const fileId = uuid(photo.fileId);
    if (uuid(photo.consentedFileId) !== fileId || typeof photo.consentAt !== "string" || !Number.isFinite(Date.parse(photo.consentAt))) return fail();
    result.photograph = { fileId, consentedFileId: fileId, consentAt: photo.consentAt };
  }
  if (v.letter !== undefined) {
    const l = object(v.letter, ["recipientLines", "city", "date", "subject", "salutation", "paragraphs"]);
    const list = (value: unknown, max: number, length: number) => {
      if (!Array.isArray(value) || !value.length || value.length > max) return fail();
      return value.map(v => text(v, length, true)!);
    };
    result.letter = { recipientLines: list(l.recipientLines, 6, 160), city: text(l.city, 100, true)!, date: date(l.date),
      subject: text(l.subject, 200, true)!, salutation: text(l.salutation, 200, true)!, paragraphs: list(l.paragraphs, 6, 2500) };
  }
  return result;
}
