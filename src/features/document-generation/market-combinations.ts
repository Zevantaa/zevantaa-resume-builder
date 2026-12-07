import { V1_PACKAGE_DEFINITIONS } from "@/types/package";

export const MARKET_FAMILIES = ["domestic", "gcc", "eu", "germany"] as const;
export type MarketFamily = typeof MARKET_FAMILIES[number];
/** Logical combinations do not grant a new product entitlement. */
export const MARKET_COMBINATIONS = Array.from({ length: 15 }, (_, index) =>
  MARKET_FAMILIES.filter((_, bit) => ((index + 1) & (1 << bit)) !== 0));

export function approvedPackageForMarkets(families: readonly MarketFamily[]): string | null {
  if (!families.length || new Set(families).size !== families.length || families.includes("germany")) return null;
  const mapping = { domestic: "domestic", gcc: "gcc-middle-east", eu: "europass-european-union" } as const;
  const desired = families.map(family => mapping[family as keyof typeof mapping]).sort().join("|");
  return V1_PACKAGE_DEFINITIONS.find(p => p.isActive &&
    p.resumeFormatFamilies.filter(f => f !== "global-ats").sort().join("|") === desired)?.code ?? null;
}
