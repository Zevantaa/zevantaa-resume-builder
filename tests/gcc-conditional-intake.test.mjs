import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { validateRegionalIntake } from "../src/features/client-portal/regional-intake-validation.ts";

const input = () => ({ version: 1, gcc: { nationality: "Indian", visaWorkStatus: "Not yet issued",
  noticePeriod: "45 days", currentResidenceCountry: "India",
  targetGccCountry: "uae", relocationAvailability: "Available after notice period",
  drivingLicence: "Indian driving licence", photoConsent: false } });

test("GCC confirmed residence and destination round-trip without inferred work authorization", () => {
  const result = validateRegionalIntake(input());
  assert.equal(result.gcc.currentResidenceCountry, "India");
  assert.equal(result.gcc.targetGccCountry, "uae");
  assert.equal(result.gcc.relocationAvailability, "Available after notice period");
  assert.equal(result.gcc.visaWorkStatus, "Not yet issued");
  assert.equal(result.gcc.photoConsent, undefined);
  assert.equal(result.eu, undefined);
});
test("GCC only supports verified destination options, never invented countries", () => {
  assert.throws(() => validateRegionalIntake({ version: 1, gcc: { targetGccCountry: "unlisted" } }), /destination country/u);
  for (const value of ["uae","saudi-arabia","qatar","kuwait","bahrain","oman"]) {
    assert.equal(validateRegionalIntake({ version: 1, gcc: { targetGccCountry: value } }).gcc.targetGccCountry, value);
  }
});
test("GCC text bounds and unknown keys remain fail-closed", () => {
  assert.throws(() => validateRegionalIntake({ version: 1, gcc: { currentResidenceCountry: "A".repeat(101) } }), /too long/u);
  assert.throws(() => validateRegionalIntake({ version: 1, gcc: { relocationAvailability: "\u0000invalid" } }), /unsupported characters/u);
  assert.throws(() => validateRegionalIntake({ version: 1, gcc: { issuedGccVisa: true } }), /unsupported field/u);
});
test("Client UI exposes the new optional fields but never asserts a visa entitlement", () => {
  const ui = readFileSync("src/features/client-portal/client-regional-intake-editor.tsx", "utf8");
  assert.match(ui, /gcc-residence/u);
  assert.match(ui, /gcc-target-country/u);
  assert.match(ui, /gcc-relocation/u);
  assert.match(ui, /Only details you confirm appear in the GCC resume/u);
});
