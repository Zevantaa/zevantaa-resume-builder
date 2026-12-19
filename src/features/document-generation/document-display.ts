/** Presentation-only normalization. Never infer nationality, qualifications or authorization. */
export function displayPlace(value?: string): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  return text === text.toLocaleLowerCase("en") ? text.replace(/\b\p{L}/gu, c => c.toLocaleUpperCase("en")) : text;
}
export function displayLocation(value?: string, residenceCountry?: string): string | undefined {
  const place = displayPlace(value);
  const country = displayPlace(residenceCountry);
  if (!place) return country;
  if (!country || place.includes(",") || place.toLocaleLowerCase("en").includes(country.toLocaleLowerCase("en"))) return place;
  return `${place}, ${country}`;
}
export function displayPhone(value?: string, residenceCountry?: string, location?: string): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const digits = text.replace(/[\s()-]/gu, "");
  const india = /^india$/iu.test(residenceCountry?.trim() ?? "") || /(?:^|,\s*)india$/iu.test(location?.trim() ?? "");
  const match = /^\+91([6-9]\d{9})$/.exec(digits) ?? (india ? /^0?([6-9]\d{9})$/.exec(digits) : null);
  return match ? `+91 ${match[1].slice(0, 5)} ${match[1].slice(5)}` : text;
}
export function displayNotice(value?: string): string | undefined {
  const text = value?.trim();
  // This field uses days for legacy numeric-only values, as specified in the client review.
  return text && /^\d+$/u.test(text) ? `${text} ${Number(text) === 1 ? "day" : "days"}` : text;
}
export function explicitStatus(value?: string): string | undefined {
  const text = value?.trim();
  return text && !/^(yes|no|true|false|n\/a|unknown)$/iu.test(text) ? text : undefined;
}
export function cleanListItem(value: string): string {
  return value.trim().replace(/^(?:[☐☑☒]\s*)+/u, "").replace(/(?:\s*\|\s*)+$/u, "").trim();
}
export const comparisonKey = (value?: string): string => (value ?? "").normalize("NFKC").trim()
  .replace(/\s+/gu, " ").replace(/[.!?]+$/u, "").toLocaleLowerCase("en");
