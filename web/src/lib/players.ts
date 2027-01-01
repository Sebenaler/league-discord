import type { Day } from "./history";
import { compareRank, type Rank } from "./rank";

// What the bot sends. Change it together with worker/src/stats.js.
export type Player = {
  id: string; // Discord ID
  name: string; // Riot ID, like "Baron Snacks#NA1"
  avatar: string | null;
  rank: Rank | null;
  wins: number;
  losses: number;
  weekLp: number | null; // null if the week's starting rank is unknown
};

export type Game = {
  id: string;
  endedAt: number; // milliseconds
  seconds: number;
  win: boolean;
  champion: { name: string; image: string } | null; // null if too new for the bot to know
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  vision: number;
  pentas: number;
  lp: number | null; // null if unknown
};

// games are newest first and history is oldest first. Both are empty if hidden is true.
export type PlayerProfile = Player & { hidden: boolean; games: Game[]; history: Day[] };

// From 0 to 1, or null with no games.
export function winRate({ wins, losses }: Player): number | null {
  const games = wins + losses;
  return games ? wins / games : null;
}

export type SortKey = "rank" | "winRate" | "weekLp";

// Best first. Players without a value go last, and ties are broken by rank.
export function sortPlayers(players: Player[], key: SortKey): Player[] {
  const value = (p: Player) => (key === "winRate" ? winRate(p) : p.weekLp) ?? -Infinity;
  return players.toSorted((a, b) => {
    const [x, y] = key === "rank" ? [0, 0] : [value(a), value(b)];
    return x === y ? compareRank(a.rank, b.rank) : y - x;
  });
}
