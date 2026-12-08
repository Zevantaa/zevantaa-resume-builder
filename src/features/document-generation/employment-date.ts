/** Year-level dates are exact source facts, not inferred months. */
export const EMPLOYMENT_DATE = /^[1-9]\d{3}(?:-(?:0[1-9]|1[0-2]))?$/u;
export function isEmploymentDate(value: string): boolean {
  return EMPLOYMENT_DATE.test(value);
}
/** Compare bounds only for validation. Never persist or display the bounds as dates. */
export function employmentPeriodOrdered(start: string, end: string): boolean {
  if (!start || !end) return true;
  if (!isEmploymentDate(start) || !isEmploymentDate(end)) return false;
  const earliest = start.length === 4 ? start + "-01" : start;
  const latest = end.length === 4 ? end + "-12" : end;
  return earliest <= latest;
}
