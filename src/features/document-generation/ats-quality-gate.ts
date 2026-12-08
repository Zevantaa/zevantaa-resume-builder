/**
 * Pure release gate for *actual measured* document ATS scores.
 * Never changes or clamps the assessment itself.
 * This is an acceptance classification, not a claim of third-party ATS acceptance.
 */
export type AtsQualityGate =
  | { state: "awaiting-assessment"; reason: "generated-not-ready" }
  | { state: "revision-required"; reason: "below-target" | "below-original"; targetScore: number; generatedScore: number; originalScore: number | null }
  | { state: "source-unavailable"; reason: "comparison-not-possible"; generatedScore: number; targetScore: number }
  | { state: "passed"; reason: "target-and-nondecrease"; generatedScore: number; originalScore: number; targetScore: number };

function validScore(value: number | null): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
}

/** A scorer change makes comparison invalid unless algorithm versions match. */
export function evaluateAtsQualityGate(input: {
  generatedScore: number | null;
  originalScore: number | null;
  generatedStatus: string;
  originalStatus: string;
  generatedAlgorithmVersion: string | null;
  originalAlgorithmVersion: string | null;
  targetScore?: number;
}): AtsQualityGate {
  const target = input.targetScore ?? 93;
  if (!Number.isInteger(target) || target < 0 || target > 100) {
    throw new RangeError("Invalid ATS quality target");
  }
  if (input.generatedStatus !== "ready" || !validScore(input.generatedScore)) {
    return { state: "awaiting-assessment", reason: "generated-not-ready" };
  }
  const generated = input.generatedScore;
  const comparable = input.originalStatus === "ready" && validScore(input.originalScore) &&
    !!input.originalAlgorithmVersion &&
    input.generatedAlgorithmVersion === input.originalAlgorithmVersion;
  // Evaluate against the actual target even when original is missing.
  if (generated < target) {
    return { state: "revision-required", reason: "below-target", targetScore: target,
      generatedScore: generated, originalScore: comparable ? input.originalScore : null };
  }
  if (!comparable) {
    return { state: "source-unavailable", reason: "comparison-not-possible",
      generatedScore: generated, targetScore: target };
  }
  const original = input.originalScore as number;
  if (generated < original) {
    return { state: "revision-required", reason: "below-original", targetScore: target,
      generatedScore: generated, originalScore: original };
  }
  return { state: "passed", reason: "target-and-nondecrease",
    generatedScore: generated, originalScore: original, targetScore: target };
}
