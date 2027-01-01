import { TIERS, type Rank } from "./rank";

// One saved day. score is the bot's single number for the whole ladder: 100 per division, and LP on top.
export type Day = { day: string; rank: Rank; score: number; wins: number; losses: number };

const MASTER = 2800; // where Master starts. From there up, LP has no limit
const DIVISIONS = ["IV", "III", "II", "I"];
const DAY = 86_400_000;
const time = (day: string) => Date.parse(day) / DAY; // whole days, because "2027-01-01" means midnight UTC

// Names a line on the chart, like "Gold II". Only for multiples of 100.
export function scoreLabel(score: number): string {
  if (score > MASTER) return `${score - MASTER} LP`;
  const tier = TIERS[TIERS.length - 1 - Math.floor(score / 400)];
  const name = tier[0] + tier.slice(1).toLowerCase();
  return score === MASTER ? name : `${name} ${DIVISIONS[(score % 400) / 100]}`;
}

export type Point = { x: number; y: number; day: Day };
export type Chart = { points: Point[]; lines: Point[][]; ticks: { y: number; label: string }[] };

// Works out where everything goes, from 0 to 1. x runs left to right and y runs top to bottom.
// Needs at least two days, oldest first.
export function layoutChart(days: Day[]): Chart {
  const scores = days.map((d) => d.score);
  const low = Math.floor(Math.min(...scores) / 100) * 100;
  const high = Math.max(Math.ceil(Math.max(...scores) / 100) * 100, low + 100);
  const y = (score: number) => (high - score) / (high - low);

  const first = time(days[0].day);
  const span = time(days[days.length - 1].day) - first;
  const points = days.map((day) => ({ x: (time(day.day) - first) / span, y: y(day.score), day }));

  // A missing day means we do not know their rank, so the line stops and starts again.
  const lines: Point[][] = [];
  for (const [i, point] of points.entries()) {
    if (i && time(point.day.day) - time(days[i - 1].day) === 1) lines[lines.length - 1].push(point);
    else lines.push([point]);
  }

  // At most five lines across, each at the start of a division, or of a tier when zoomed out.
  const step = [100, 200, 400, 800].find((s) => (high - low) / s <= 4) ?? 1600;
  const ticks = [];
  for (let s = Math.ceil(low / step) * step; s <= high; s += step) ticks.push({ y: y(s), label: scoreLabel(s) });
  return { points, lines, ticks };
}
