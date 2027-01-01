// Highest first. The bot has the same lists in worker/src/ranks.js.
export const TIERS = [
  "CHALLENGER", "GRANDMASTER", "MASTER", "DIAMOND", "EMERALD",
  "PLATINUM", "GOLD", "SILVER", "BRONZE", "IRON",
] as const;
const DIVISIONS = ["I", "II", "III", "IV"] as const;

export type Tier = (typeof TIERS)[number];
type ApexTier = "CHALLENGER" | "GRANDMASTER" | "MASTER";

// Only tiers below Master have divisions, so "Gold with no division" does not compile.
export type Rank =
  | { tier: ApexTier; lp: number }
  | { tier: Exclude<Tier, ApexTier>; division: (typeof DIVISIONS)[number]; lp: number };

export function formatRank(rank: Rank | null): string {
  if (!rank) return "Unranked";
  const tier = rank.tier[0] + rank.tier.slice(1).toLowerCase();
  return "division" in rank ? `${tier} ${rank.division}` : tier;
}

// For Array.sort: best rank first, unranked last.
export function compareRank(a: Rank | null, b: Rank | null): number {
  if (!a || !b) return Number(!a) - Number(!b);
  const division = (r: Rank) => ("division" in r ? DIVISIONS.indexOf(r.division) : 0);
  return TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || division(a) - division(b) || b.lp - a.lp;
}
