import { ladderScore } from "./ladder";
import type { Player } from "./players";

// Two members next to each other on the ladder. gap: LP between them. closed: how much of it the chaser
// won back this week, or a negative number if it grew. Null if either one's week is not known.
export type Race = { leader: Player; chaser: Player; gap: number; closed: number | null };

// A whole tier. Further apart than this, nobody is really racing.
export const TOO_FAR = 400; // LP

// Pairs everyone with whoever is closest to them, unless that is too far. Closest first.
export function ladderRaces(players: Player[]): Race[] {
  const ladder = players.flatMap((p) => (p.rank ? [{ p, score: ladderScore(p.rank) }] : [])).sort((a, b) => b.score - a.score);
  const gapBelow = (i: number) => (ladder[i] && ladder[i + 1] ? ladder[i].score - ladder[i + 1].score : Infinity);
  return ladder.slice(0, -1).flatMap(({ p: leader }, i) => {
    const gap = gapBelow(i);
    // Kept if either one has nobody closer on their other side.
    if (gap >= TOO_FAR || (gap > gapBelow(i - 1) && gap > gapBelow(i + 1))) return [];
    const chaser = ladder[i + 1].p;
    const closed = leader.weekLp === null || chaser.weekLp === null ? null : chaser.weekLp - leader.weekLp;
    return [{ leader, chaser, gap, closed }];
  }).sort((a, b) => a.gap - b.gap);
}

// What changed this week, or null if nothing did or it is not known.
export function raceNews({ gap, closed }: Race, leader: string, chaser: string): string | null {
  if (!closed) return null;
  if (closed > 0) return `${chaser} gained ${closed} LP on them this week.`;
  // Before this week the one behind was ahead.
  if (gap + closed < 0) return `${leader} passed ${chaser} this week.`;
  return `${leader} pulled ${-closed} LP further ahead this week.`;
}
