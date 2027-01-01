import { expect, test } from "vitest";
import { layoutChart, scoreLabel, type Day } from "./history";

const day = (date: string, score: number): Day => ({
  day: date, score, rank: { tier: "GOLD", division: "IV", lp: 0 }, wins: 1, losses: 1,
});

test("names each step of the ladder", () => {
  expect([0, 1200, 1300, 1500, 2700, 2800, 3100].map(scoreLabel))
    .toEqual(["Iron IV", "Gold IV", "Gold III", "Gold I", "Diamond I", "Master", "300 LP"]);
});

test("places days by date and higher ranks nearer the top", () => {
  const { points, ticks } = layoutChart([day("2027-01-01", 1200), day("2027-01-02", 1400), day("2027-01-05", 1300)]);
  expect(points.map((p) => [p.x, p.y])).toEqual([[0, 1], [0.25, 0], [1, 0.5]]);
  expect(ticks).toEqual([{ y: 1, label: "Gold IV" }, { y: 0.5, label: "Gold III" }, { y: 0, label: "Gold II" }]);
});

test("breaks the line at missing days, but not at the end of a month", () => {
  const { lines } = layoutChart(["2027-01-31", "2027-02-01", "2027-02-04", "2027-02-06", "2027-02-07"].map((d) => day(d, 1250)));
  expect(lines.map((line) => line.map((p) => p.day.day))).toEqual([
    ["2027-01-31", "2027-02-01"], ["2027-02-04"], ["2027-02-06", "2027-02-07"],
  ]);
});

test("an unchanged rank is drawn inside the chart", () => {
  for (const score of [1200, 1250]) {
    const { points, ticks } = layoutChart([day("2027-01-01", score), day("2027-01-02", score)]);
    for (const { y } of [...points, ...ticks]) expect(y >= 0 && y <= 1).toBe(true);
    expect(ticks).toHaveLength(2);
  }
});

test("a long climb has few lines", () => {
  const { ticks } = layoutChart([day("2027-01-01", 130), day("2027-06-01", 3050)]);
  expect(ticks.map((t) => t.label)).toEqual(["Silver IV", "Platinum IV", "Diamond IV"]);
});
