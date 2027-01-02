// Tells chat when someone climbs past another member, like the races on the website's Duos page.
import { score } from './reports.js';

const QUIET = 86_400_000; // the same pass is posted at most once a day

// Who m climbs past with their new rank. others: everyone else whose rank may be talked about.
// Falling behind someone does not count, and neither does getting a first rank.
export function passedBy(m, rank, others) {
  if (!m.tier || !rank.tier || rank.wins + rank.losses < m.wins + m.losses) return []; // fewer games: a new season
  const before = score(m), now = score(rank);
  return others.filter((o) => o.tier && o.discord_id !== m.discord_id && before <= score(o) && now > score(o))
    .sort((a, b) => score(b) - score(a));
}

// Changes a row only if it was quiet for long enough. Goes before the update of m's rank, because it also checks that
// no other run has saved that first.
export const notePass = (env, m, other) => env.DB.prepare(`INSERT INTO passes (passer, passed, at)
  SELECT discord_id, ?, ? FROM members WHERE discord_id = ? AND puuid = ? AND tier IS ? AND division IS ? AND lp = ?
  ON CONFLICT (passer, passed) DO UPDATE SET at = excluded.at WHERE at <= excluded.at - ${QUIET}`)
  .bind(other.discord_id, Date.now(), m.discord_id, m.puuid, m.tier, m.division, m.lp);
