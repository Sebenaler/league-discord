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

export type Champion = { name: string; image: string };
export type Match = {
  id: string;
  endedAt: number; // milliseconds
  seconds: number;
};
// One player's stats in a match.
export type GameLine = {
  win: boolean;
  champion: Champion | null; // null if too new for the bot to know
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  vision: number;
  pentas: number;
  lp: number | null; // null if unknown
};
export type Game = Match & { queue: string } & GameLine; // queue: like "Ranked 5s"
// A match with the members who played in it. The bot does not save anyone else's stats.
export type GameDetails = Match & { queue: string } & { players: (Pick<Player, "id" | "name" | "avatar"> & GameLine & { side: "blue" | "red" })[] };

// games are newest first and history is oldest first. Both are empty if hidden is true.
export type PlayerProfile = Player & { hidden: boolean; games: Game[]; history: Day[] };

// A Riot ID without its tag, so "Baron Snacks#NA1" becomes "Baron Snacks".
export const shortName = ({ name }: { name: string }) => name.split("#")[0];

// From 0 to 1, or null with no games.
export function winRate({ wins, losses }: Player): number | null {
  const games = wins + losses;
  return games ? wins / games : null;
}

export type SortKey = "rank" | "winRate" | "weekLp";

// Best first, or worst first if reversed. Players without a value always go last, and ties are broken by rank.
export function sortPlayers(players: Player[], key: SortKey, reversed = false): Player[] {
  const value = (p: Player) => (key === "rank" ? p.rank : key === "winRate" ? winRate(p) : p.weekLp);
  const way = reversed ? -1 : 1;
  return players.toSorted((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null) || compareRank(a.rank, b.rank);
    const byValue = typeof x === "number" && typeof y === "number" ? y - x : 0;
    return way * byValue || (key === "rank" ? way : 1) * compareRank(a.rank, b.rank);
  });
}
