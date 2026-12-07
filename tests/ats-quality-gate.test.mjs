import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateAtsQualityGate as evaluate } from "../src/features/document-generation/ats-quality-gate.ts";
const base = { generatedStatus:"ready", originalStatus:"ready",
  generatedAlgorithmVersion:"same-v1", originalAlgorithmVersion:"same-v1" };
test("93 target is a quality gate, never a fabricated score floor", () => {
  const result = evaluate({ ...base, generatedScore:41, originalScore:35 });
  assert.equal(result.state, "revision-required");
  assert.equal(result.reason, "below-target");
  assert.equal(result.generatedScore, 41);
});
test("non-decreasing measured score is required even at or above 93", () => {
  const result = evaluate({ ...base, generatedScore:94, originalScore:97 });
  assert.equal(result.state,"revision-required");
  assert.equal(result.reason,"below-original");
  assert.equal(result.generatedScore,94);
});
test("equality and 93 threshold qualify when algorithms are comparable", () => {
  assert.equal(evaluate({ ...base, generatedScore:93, originalScore:93 }).state,"passed");
  assert.equal(evaluate({ ...base, generatedScore:95, originalScore:60 }).state,"passed");
});
test("missing score or mismatched algorithm never asserts non-decrease", () => {
  assert.equal(evaluate({ ...base, generatedStatus:"pending", generatedScore:null, originalScore:60 }).state,"awaiting-assessment");
  assert.equal(evaluate({ ...base, generatedScore:95, originalScore:null }).state,"source-unavailable");
  assert.equal(evaluate({ ...base, generatedScore:95, originalScore:20, originalAlgorithmVersion:"previous-v0" }).state,"source-unavailable");
});
test("reject invalid target; never silently reinterpret scores", () => {
  assert.throws(() => evaluate({ ...base, generatedScore:95, originalScore:60, targetScore:110 }), RangeError);
  assert.equal(evaluate({ ...base, generatedScore:100, originalScore:100 }).state,"passed");
});
