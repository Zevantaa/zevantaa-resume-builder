import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewGermanyCareerTimeline as review } from "../src/features/document-generation/germany-career-review.ts";

const role = (id, startDate, endDate, currentRole = false) => ({
  id, startDate, endDate, currentRole, employerName: "Fictional employer",
  jobTitle: "Engineer", highlights: [], sortOrder: 0,
});
test("Germany review flags strictly more than two complete months without inventing explanations", () => {
  assert.deepEqual(review([role("a", "2020-01", "2020-03"), role("b", "2020-06", "2020-12")], "2026-12").gaps, []);
  assert.deepEqual(review([role("b", "2020-07", "2020-12"), role("a", "2020-01", "2020-03")], "2026-12"), {
    gaps: [{ key: "2020-04/2020-06", start: "2020-04", end: "2020-06", months: 3 }], uncertainEntryIds: [],
  });
});
test("overlapping and nested roles merge before measuring gaps", () => {
  const entries = [role("a", "2020-01", "2022-12"), role("b", "2021-01", "2021-03"), role("c", "2023-01", undefined, true)];
  assert.deepEqual(review(entries, "2026-12"), { gaps: [], uncertainEntryIds: [] });
  assert.deepEqual(review([...entries].reverse(), "2026-12"), review(entries, "2026-12"));
});
test("unknown, reversed, future and contradictory dates require input, not gap assertions", () => {
  for (const entry of [role("x", "2020", "2022-12"), role("x", "2022-12", "2020-01"),
    role("x", "2027-01", undefined, true), role("x", "2020-01", "2028-01"),
    role("x", "2020-01", "2022-12", true), role("x", "2020-13", "2022-12")]) {
    assert.deepEqual(review([role("a", "2010-01", "2011-01"), entry, role("b", "2024-01", "2025-01")], "2026-12"),
      { gaps: [], uncertainEntryIds: ["x"] });
  }
});
test("no invented pre-career or post-career gaps; year boundary and empty history", () => {
  assert.deepEqual(review([], "2026-12"), { gaps: [], uncertainEntryIds: [] });
  assert.deepEqual(review([role("a", "2020-01", "2020-02")], "2026-12").gaps, []);
  assert.equal(review([role("a", "2020-01", "2020-11"), role("b", "2021-03", "2022-01")], "2026-12").gaps[0].months, 3);
  assert.throws(() => review([], "2026-13"), RangeError);
});
