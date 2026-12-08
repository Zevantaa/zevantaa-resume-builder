/** These are UI deferrals, not verified facts and never generation entitlements. */
export const REGIONAL_GROUPS = {
  "global-market": "Target job market",
  "global-title": "Target job title",
  "germany": "Germany career and application details",
  "gcc-nationality": "GCC nationality",
  "gcc-visa": "GCC work or visa status",
  "gcc-notice": "GCC notice period",
  "gcc-languages": "GCC language information",
  "eu-language": "European mother tongue",
  "eu-authorization": "EU work authorization",
  "eu-cefr": "European language assessment (CEFR)",
  "other": "Other regional requirements",
} as const;
export type RegionalGroup = keyof typeof REGIONAL_GROUPS;
export type MissingRegionalGroup = { id: RegionalGroup; label: string; missing: string[] };

export function groupRegionalMissing(messages: readonly string[]): MissingRegionalGroup[] {
  const missing = new Map<RegionalGroup, string[]>();
  for (const message of messages) {
    const id: RegionalGroup = /target market/i.test(message) ? "global-market"
      : /target job title/i.test(message) ? "global-title"
      : /Germany/i.test(message) ? "germany"
      : /nationality for GCC/i.test(message) ? "gcc-nationality"
      : /GCC visa\/work status/i.test(message) ? "gcc-visa"
      : /notice period/i.test(message) ? "gcc-notice"
      : /CEFR/i.test(message) ? "eu-cefr"
      : /at least one language/i.test(message) ? "gcc-languages"
      : /mother tongue/i.test(message) ? "eu-language"
      : /EU\/EEA work authorization/i.test(message) ? "eu-authorization"
      : "other";
    missing.set(id, [...(missing.get(id) ?? []), message]);
  }
  return Object.entries(REGIONAL_GROUPS)
    .filter(([id]) => missing.has(id as RegionalGroup))
    .map(([id,label]) => ({ id: id as RegionalGroup, label, missing: missing.get(id as RegionalGroup)! }));
}
export function isRegionalDeferred(groups: readonly MissingRegionalGroup[], skipped: readonly RegionalGroup[], all: boolean): boolean {
  return groups.length > 0 && (all || groups.every(group => skipped.includes(group.id)));
}
