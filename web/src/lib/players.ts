import { compareRank, type Rank } from "./rank";

export type Player = {
  id: string;
  name: string;
  rank: Rank | null;
  wins: number;
  losses: number;
  weekLp: number | null; // null if the week's starting rank is unknown
};

// Made-up players. A later PR replaces the body of getPlayers with a call to the bot's API,
// which is why it is already async.
const SAMPLE: Player[] = [
  { id: "1", name: "Baron Snacks", rank: { tier: "EMERALD", division: "II", lp: 64 }, wins: 88, losses: 71, weekLp: 0 },
  { id: "2", name: "Ward Enjoyer", rank: { tier: "GOLD", division: "I", lp: 12 }, wins: 41, losses: 45, weekLp: -38 },
  { id: "3", name: "Mid Or Feed", rank: { tier: "MASTER", lp: 103 }, wins: 204, losses: 171, weekLp: 21 },
  { id: "4", name: "Cannon Minion", rank: { tier: "SILVER", division: "III", lp: 80 }, wins: 19, losses: 12, weekLp: 112 },
  { id: "5", name: "Lost In Jungle", rank: { tier: "EMERALD", division: "II", lp: 9 }, wins: 60, losses: 58, weekLp: 75 },
  { id: "6", name: "Just Linked", rank: null, wins: 0, losses: 0, weekLp: null },
];

export async function getPlayers(): Promise<Player[]> {
  return SAMPLE;
}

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
