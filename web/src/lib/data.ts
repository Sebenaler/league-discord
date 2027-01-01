import "server-only"; // importing this from a client component fails the build
import type { Player } from "./players";
import { requireMember } from "./session";

// Made-up players, until the next PR calls the bot's API instead.
const SAMPLE: Player[] = [
  { id: "1", name: "Baron Snacks", rank: { tier: "EMERALD", division: "II", lp: 64 }, wins: 88, losses: 71, weekLp: 0 },
  { id: "2", name: "Ward Enjoyer", rank: { tier: "GOLD", division: "I", lp: 12 }, wins: 41, losses: 45, weekLp: -38 },
  { id: "3", name: "Mid Or Feed", rank: { tier: "MASTER", lp: 103 }, wins: 204, losses: 171, weekLp: 21 },
  { id: "4", name: "Cannon Minion", rank: { tier: "SILVER", division: "III", lp: 80 }, wins: 19, losses: 12, weekLp: 112 },
  { id: "5", name: "Lost In Jungle", rank: { tier: "EMERALD", division: "II", lp: 9 }, wins: 60, losses: 58, weekLp: 75 },
  { id: "6", name: "Just Linked", rank: null, wins: 0, losses: 0, weekLp: null },
];

export async function getPlayers(): Promise<Player[]> {
  await requireMember();
  return SAMPLE;
}
