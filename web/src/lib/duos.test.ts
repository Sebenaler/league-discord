import { expect, test } from "vitest";
import { bestDuos, rivalries, type Duo } from "./duos";

const duo = (name: string, together: [games: number, wins: number], against: [games: number, wins: number] = [0, 0]): Duo => {
  const person = { id: name, name, avatar: null };
  const tally = ([games, wins]: [number, number]) => ({ games, wins });
  return { players: [person, person], together: tally(together), against: tally(against) };
};
const names = (duos: Duo[]) => duos.map((d) => d.players[0].name);

test("ranks duos by win rate, and those with too few games after them", () => {
  const duos = [duo("lucky", [1, 1]), duo("bad", [9, 2]), duo("almost", [4, 0]), duo("good", [5, 4]), duo("steady", [10, 8]), duo("rivals", [0, 0], [3, 1])];
  expect(names(bestDuos(duos))).toEqual(["steady", "good", "bad", "almost", "lucky"]);
  expect(names(duos)[0]).toBe("lucky"); // the original is unchanged
});

test("a ranked duo that never won is still above one that is not ranked", () => {
  expect(names(bestDuos([duo("new", [4, 4]), duo("cursed", [5, 0])]))).toEqual(["cursed", "new"]);
});

test("orders rivalries by games, then by how close they are", () => {
  const duos = [duo("friends", [9, 9]), duo("one-sided", [0, 0], [4, 4]), duo("even", [0, 0], [4, 2]), duo("other side", [0, 0], [4, 1]), duo("most", [0, 0], [6, 0])];
  expect(names(rivalries(duos))).toEqual(["most", "even", "other side", "one-sided"]);
});
