import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  PHOTO_LIMIT_BYTES, RESUME_LIMIT_BYTES, IntakeFileValidationError, validateIntakeFileMetadata,
} from "../src/features/client-portal/intake-file-validation.ts";

function photo(size) { return { name: "portrait.jpg", type: "image/jpeg", size }; }

test("Regional photo upload has exact two-megabyte maximum, including size boundary", () => {
  assert.equal(PHOTO_LIMIT_BYTES, 2 * 1024 * 1024);
  assert.equal(validateIntakeFileMetadata(photo(PHOTO_LIMIT_BYTES), "gcc-profile-photo").sizeBytes, PHOTO_LIMIT_BYTES);
  assert.throws(() => validateIntakeFileMetadata(photo(PHOTO_LIMIT_BYTES + 1), "gcc-profile-photo"), IntakeFileValidationError);
  assert.throws(() => validateIntakeFileMetadata(photo(0), "gcc-profile-photo"), IntakeFileValidationError);
});
test("Original resume 10 MB limit remains unaffected", () => {
  assert.equal(RESUME_LIMIT_BYTES, 10 * 1024 * 1024);
  assert.equal(validateIntakeFileMetadata({
    name: "original.pdf", type: "application/pdf", size: RESUME_LIMIT_BYTES,
  }, "source-resume").sizeBytes, RESUME_LIMIT_BYTES);
});
test("UI copy matches server photo limit and regional, not GCC-only, shared input", () => {
  const source = readFileSync("src/features/client-portal/client-intake-form.tsx", "utf8");
  assert.match(source, /label="Regional profile photograph \(optional\)"/u);
  assert.match(source, /maximum 2 MB/u);
  assert.doesNotMatch(source, /maximum 5 MB/u);
});
test("GCC identity layout puts optional portrait left, sized 80 x 90, while absent portrait stays absent", () => {
  const source = readFileSync("src/features/document-generation/pdf/render-pdf.ts", "utf8");
  const start = source.indexOf('if (block.kind === "gcc-identity")');
  const end = source.indexOf('if (block.kind === "premium-identity")', start);
  assert.ok(start >= 0 && end > start);
  const section = source.slice(start, end);
  assert.ok(section.indexOf('block.photoDataUri ? jsx(Image') < section.indexOf('jsx(View, { style: { flex: 1 }'));
  assert.match(section, /width: 80, height: 90, objectFit: "cover"/u);
  assert.match(section, /block\.photoDataUri \? jsx\(Image/u);
});
