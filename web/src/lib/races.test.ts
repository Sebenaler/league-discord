import { expect, test } from "vitest";
import type { Player } from "./players";
import { ladderRaces, raceNews } from "./races";

// lp counts up from Diamond IV.
const player = (name: string, lp: number | null, weekLp: number | null = 0): Player => ({
  id: name, name, avatar: null, wins: 1, losses: 1, weekLp,
  rank: lp === null ? null : { tier: "DIAMOND", division: (["IV", "III", "II", "I"] as const)[Math.floor(lp / 100)], lp: lp % 100 },
});
const pairs = (players: Player[]) => ladderRaces(players).map((r) => `${r.leader.name}>${r.chaser.name} ${r.gap}`);

test("pairs everyone with whoever is closest, across divisions, closest first", () => {
  expect(pairs([player("d", 10), player("a", 310), player("c", 95), player("b", 300)])).toEqual(["a>b 10", "c>d 85"]);
  expect(pairs([player("a", 300), player("b", 200), player("c", 150)])).toEqual(["b>c 50", "a>b 100"]); // a has nobody else
});

test("leaves out unranked members, and needs two to race", () => {
  expect(pairs([player("a", 300), player("new", null), player("b", 200)])).toEqual(["a>b 100"]);
  expect(pairs([player("a", 300), player("new", null)])).toEqual([]);
  expect(pairs([])).toEqual([]);
});

test("a tie is a race too, and nobody is left out of a row of ties", () => {
  expect(pairs([player("a", 50), player("b", 50), player("c", 50)])).toEqual(["a>b 0", "b>c 0"]);
});

test.each([
  [-10, 20, "Cat gained 30 LP on them this week."],
  [60, 0, "Ann passed Cat this week."], // 50 ahead now, so 10 behind before
  [30, 0, "Ann pulled 30 LP further ahead this week."],
  [20, 20, null],
  [null, 20, null],
])("says what changed when the leader has %s LP and the chaser %s", (up, down, news) => {
  const [race] = ladderRaces([player("Ann", 100, up), player("Cat", 50, down)]);
  expect(raceNews(race, "Ann", "Cat")).toBe(news);
});

test("a whole tier apart is not a race", () => {
  const gold = { ...player("gold", 0), rank: { tier: "GOLD", division: "I", lp: 50 } as const };
  expect(pairs([player("a", 60), player("b", 0), gold])).toEqual(["a>b 60"]);
  expect(pairs([player("b", 0), gold])).toEqual([]);
});
