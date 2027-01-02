import { expect, test } from "vitest";
import { favorites, kdaRatio, ladderScore, layoutLadder } from "./ladder";
import type { Game, Player } from "./players";
import type { Rank } from "./rank";

const player = (id: string, rank: Rank | null, weekLp: number | null = null): Player => (
  { id, rank, weekLp, name: `${id}#NA1`, avatar: null, wins: 1, losses: 1 }
);

test("scores the whole ladder on one scale", () => {
  expect(ladderScore({ tier: "IRON", division: "IV", lp: 5 })).toBe(5);
  expect(ladderScore({ tier: "DIAMOND", division: "I", lp: 99 })).toBe(2799);
  expect(ladderScore({ tier: "MASTER", lp: 0 })).toBe(2800);
  expect(ladderScore({ tier: "CHALLENGER", lp: 900 })).toBe(3700);
});

test("shows only the tiers in use, and where each week began", () => {
  const { segments, places } = layoutLadder([
    player("a", { tier: "GOLD", division: "IV", lp: 0 }, -40),
    player("b", { tier: "PLATINUM", division: "II", lp: 0 }, 100),
    player("none", null),
  ]);
  expect(segments.map((s) => s.label)).toEqual(["Gold", "Platinum"]);
  expect(places.get("a")).toEqual({ at: 0, from: 0.05 });
  expect(places.get("b")).toEqual({ at: 0.75, from: 0.625 });
  expect(places.has("none")).toBe(false);
});

test("joins Master and above into one segment, and everyone stays on the ladder", () => {
  const { segments, places } = layoutLadder([
    player("top", { tier: "CHALLENGER", lp: 1200 }, 300),
    player("low", { tier: "DIAMOND", division: "I", lp: 50 }),
  ]);
  expect(segments.map((s) => s.label)).toEqual(["Diamond", "Master+"]);
  expect(segments.reduce((n, s) => n + s.width, 0)).toBeCloseTo(1);
  for (const { at, from } of places.values()) for (const x of [at, from]) expect(x >= 0 && x <= 1).toBe(true);
});

test("handles nobody, and everyone at the very edge of a tier", () => {
  expect(layoutLadder([]).segments).toEqual([]);
  expect(layoutLadder([player("m", { tier: "MASTER", lp: 0 })]).places.get("m")?.at).toBe(0);
  expect(layoutLadder([player("i", { tier: "IRON", division: "IV", lp: 0 }, 20)]).places.get("i")).toEqual({ at: 0, from: 0 });
});

test("finds the most played champions", () => {
  const game = (name: string | null, win: boolean) => ({ champion: name && { name, image: "x" }, win }) as Game;
  const found = favorites([game("Jinx", true), game("Ahri", false), game("Jinx", false), game(null, true), game("Zed", true)], 2);
  expect(found.map((f) => [f.name, f.games, f.wins])).toEqual([["Jinx", 2, 1], ["Zed", 1, 1]]);
  expect(kdaRatio({ kills: 5, deaths: 2, assists: 4 })).toBe("4.5");
  expect(kdaRatio({ kills: 5, deaths: 0, assists: 4 })).toBe(null);
});
