import type { WorkExperienceEntry } from "@/types/client-profile";

export interface GermanyCareerGap {
  /** Inclusive full months between roles. Stable across employment ordering. */
  key: string;
  start: string;
  end: string;
  months: number;
}

function month(value: string | undefined): number | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value ?? "");
  if (!match || Number(match[1]) < 1900) return null;
  return Number(match[1]) * 12 + Number(match[2]) - 1;
}
function formatted(value: number): string {
  return `${Math.floor(value / 12)}-${String(value % 12 + 1).padStart(2, "0")}`;
}

/** Flags timeline questions, never infers unemployment or invents explanations.
 * An uncertain interval prevents definitive gap claims: it may cover a gap.
 * No gap is inferred before the first or after the last reported role.
 */
export function reviewGermanyCareerTimeline(
  employment: readonly WorkExperienceEntry[], asOfMonth: string,
): { gaps: GermanyCareerGap[]; uncertainEntryIds: string[] } {
  const now = month(asOfMonth);
  if (now === null) throw new RangeError("A valid explicit review month is required.");
  const uncertainEntryIds: string[] = [];
  const intervals: { start: number; end: number }[] = [];
  for (const entry of employment) {
    const start = month(entry.startDate);
    const end = entry.currentRole ? now : month(entry.endDate);
    if (start === null || end === null || end < start || start > now || end > now ||
        (entry.currentRole && Boolean(entry.endDate))) {
      uncertainEntryIds.push(entry.id);
    } else intervals.push({ start, end });
  }
  if (uncertainEntryIds.length) return { gaps: [], uncertainEntryIds };
  intervals.sort((a, b) => a.start - b.start || a.end - b.end);
  const gaps: GermanyCareerGap[] = [];
  let previousEnd: number | undefined;
  for (const interval of intervals) {
    if (previousEnd !== undefined && interval.start - previousEnd - 1 > 2) {
      const start = formatted(previousEnd + 1);
      const end = formatted(interval.start - 1);
      gaps.push({ key: `${start}/${end}`, start, end, months: interval.start - previousEnd - 1 });
    }
    previousEnd = Math.max(previousEnd ?? interval.end, interval.end);
  }
  return { gaps, uncertainEntryIds };
}
