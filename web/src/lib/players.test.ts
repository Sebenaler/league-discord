import { expect, test } from "vitest";
import { sortPlayers, winRate, type Player } from "./players";

const player = (name: string, changes: Partial<Player> = {}): Player => ({
  id: name, name, avatar: null, rank: { tier: "GOLD", division: "I", lp: 0 }, wins: 5, losses: 5, weekLp: 0, ...changes,
});
const names = (players: Player[]) => players.map((p) => p.name);

test("win rate is unknown without games", () => {
  expect(winRate(player("a", { wins: 3, losses: 1 }))).toBe(0.75);
  expect(winRate(player("b", { wins: 0, losses: 0 }))).toBeNull();
});

test("sorts by each column, best first", () => {
  const players = [
    player("climber", { weekLp: 90, rank: { tier: "IRON", division: "I", lp: 0 } }),
    player("winner", { wins: 9, losses: 1, rank: { tier: "SILVER", division: "I", lp: 0 } }),
    player("top", { rank: { tier: "DIAMOND", division: "I", lp: 0 } }),
  ];
  expect(names(sortPlayers(players, "rank"))).toEqual(["top", "winner", "climber"]);
  expect(names(sortPlayers(players, "winRate"))).toEqual(["winner", "top", "climber"]);
  expect(names(sortPlayers(players, "weekLp"))).toEqual(["climber", "top", "winner"]);
  expect(names(players)).toEqual(["climber", "winner", "top"]); // the original is unchanged
});

test("puts unknown values below negative ones and breaks ties by rank", () => {
  const players = [
    player("new", { weekLp: null, rank: null }),
    player("unknown", { weekLp: null }),
    player("falling", { weekLp: -50 }),
  ];
  expect(names(sortPlayers(players, "weekLp"))).toEqual(["falling", "unknown", "new"]);
});

test("reversed puts the worst first, but still keeps unknown values last", () => {
  const players = [
    player("new", { weekLp: null, rank: null, wins: 0, losses: 0 }),
    player("top", { weekLp: 10, wins: 9, losses: 1, rank: { tier: "DIAMOND", division: "I", lp: 0 } }),
    player("low", { weekLp: -50, rank: { tier: "IRON", division: "I", lp: 0 } }),
    player("middle", { weekLp: -50 }),
  ];
  expect(names(sortPlayers(players, "rank", true))).toEqual(["low", "middle", "top", "new"]);
  expect(names(sortPlayers(players, "winRate", true))).toEqual(["middle", "low", "top", "new"]);
  expect(names(sortPlayers(players, "weekLp", true))).toEqual(["middle", "low", "top", "new"]);
});
