import type { Game, Player } from "./players";
import { TIERS, type Rank, type Tier } from "./rank";

// Places ranks on one scale: 400 per tier, 100 per division, and LP on top. The bot scores them the same way.
// Master, Grandmaster and Challenger share one stretch, because their LP is one ladder.
const TIER = 400;
const MASTER = 2800;

export function ladderScore(rank: Rank): number {
  if (!("division" in rank)) return MASTER + rank.lp;
  const fromBottom = TIERS.length - 1 - TIERS.indexOf(rank.tier);
  return fromBottom * TIER + { IV: 0, III: 100, II: 200, I: 300 }[rank.division] + rank.lp;
}

// A CSS color for each tier, defined in globals.css.
export const tierColor = (tier: Tier | null) => `var(--color-${tier ? tier.toLowerCase() : "unranked"})`;

export type Segment = { tier: Tier; label: string; width: number };
// at is where they are now and from is where their week began, both from 0 to 1.
export type Place = { at: number; from: number };
export type Ladder = { segments: Segment[]; places: Map<string, Place> };

// Shows only the tiers people are in, so a few friends close together still spread out.
export function layoutLadder(players: Player[]): Ladder {
  const scores = players.flatMap(({ id, rank, weekLp }) => {
    if (!rank) return [];
    const now = ladderScore(rank);
    return [{ id, now, before: Math.max(0, now - (weekLp ?? 0)) }];
  });
  if (!scores.length) return { segments: [], places: new Map() };
  const all = scores.flatMap((s) => [s.now, s.before]);
  const low = Math.min(MASTER, Math.floor(Math.min(...all) / TIER) * TIER);
  const top = Math.max(...all);
  // Everything from Master up is a single segment, as wide as the highest LP needs.
  const high = top > MASTER ? Math.max(MASTER + TIER, top) : Math.max(low + TIER, Math.ceil(top / TIER) * TIER);
  const span = high - low;

  const segments: Segment[] = [];
  for (let start = low; start < high; start += TIER) {
    const apex = start >= MASTER;
    const tier = TIERS[TIERS.length - 1 - start / TIER] ?? "MASTER";
    segments.push({
      tier: apex ? "MASTER" : tier,
      label: apex ? "Master+" : tier[0] + tier.slice(1).toLowerCase(),
      width: (apex ? high - start : TIER) / span,
    });
    if (apex) break;
  }
  const place = (score: number) => (score - low) / span;
  return { segments, places: new Map(scores.map((s) => [s.id, { at: place(s.now), from: place(s.before) }])) };
}

export type Favorite = { name: string; image: string; games: number; wins: number };

// The champions someone played most in these games, then the ones they won most with.
export function favorites(games: Game[], count = 3): Favorite[] {
  const found = new Map<string, Favorite>();
  for (const { champion, win } of games) {
    if (!champion) continue;
    const f = found.get(champion.name) ?? { ...champion, games: 0, wins: 0 };
    found.set(champion.name, { ...f, games: f.games + 1, wins: f.wins + Number(win) });
  }
  return [...found.values()].sort((a, b) => b.games - a.games || b.wins - a.wins).slice(0, count);
}

// Kills and assists for each death, like "3.5". Null with no deaths.
export const kdaRatio = ({ kills, deaths, assists }: Pick<Game, "kills" | "deaths" | "assists">) => (
  deaths ? ((kills + assists) / deaths).toFixed(1) : null
);
