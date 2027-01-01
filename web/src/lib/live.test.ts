import { expect, test } from "vitest";
import { teamOf, type LiveGame, type LivePlayer, type Side } from "./live";

const seat = (side: Side, name: string, member = false): LivePlayer => ({
  side, champion: null, name, member: member ? { id: name, name, avatar: null, rank: null } : null,
});

test("lists one side, with members first", () => {
  const game: LiveGame = { id: "NA1_1", queue: "Ranked 5s", startedAt: null, bans: [], players: [
    seat("blue", "a"), seat("red", "b"), seat("blue", "c", true), seat("blue", "d"),
  ] };
  expect(teamOf(game, "blue").map((p) => p.name)).toEqual(["c", "a", "d"]);
  expect(teamOf(game, "red").map((p) => p.name)).toEqual(["b"]);
});
