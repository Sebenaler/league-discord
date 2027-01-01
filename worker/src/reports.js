import { awardField, pickAwards, saveAwards, weekStats } from './awards.js';
import { deleteOldDays } from './history.js';
import { TIERS } from './ranks.js';
import { GOLD, mention } from './ui.js';

const DIVISIONS = ['IV', 'III', 'II', 'I'];

// One number for the whole ladder, so LP can be compared across divisions.
export function score(m) {
  if (!m.tier) return null;
  const fromTop = TIERS.indexOf(m.tier);
  if (fromTop < 3) return 2800 + m.lp; // Master and above share one LP ladder
  return (9 - fromTop) * 400 + DIVISIONS.indexOf(m.division) * 100 + m.lp;
}

// Counts divisions up from Iron IV. Master, Grandmaster and Challenger are one step each.
function step(m) {
  const fromTop = TIERS.indexOf(m.tier);
  return fromTop < 3 ? 30 - fromTop : (9 - fromTop) * 4 + DIVISIONS.indexOf(m.division);
}

// Falling more than this many divisions below the high lowers it, so a comeback is news again.
const SLUMP = 2;

// Decides whether a rank change is news. Only new highs are, plus the first tier drop after
// each one, so winning and losing around a border is not announced over and over.
// Returns { alert, high, dropped }: the news for rankCard or null, and what to remember for next time.
export function rankNews(before, after) {
  if (!after.tier) return { alert: null, high: null, dropped: 0 };
  const news = (kind) => ({ kind, id: before.discord_id, from: before, to: after });
  const now = step(after);
  if (!before.tier) return { alert: news('placed'), high: now, dropped: 0 };
  // Fewer games than before means a new season.
  if (after.wins + after.losses < before.wins + before.losses) return { alert: null, high: now, dropped: 0 };
  const was = step(before);
  const high = before.high ?? was;
  if (now > high) {
    return { alert: news(before.tier !== after.tier ? 'tier' : 'division'), high: now, dropped: 0 };
  }
  const fell = now < was && before.tier !== after.tier && !before.dropped;
  const slumped = now < high - SLUMP;
  return {
    alert: fell ? news('drop') : null,
    high: slumped ? now : high,
    dropped: fell || (before.dropped && !slumped) ? 1 : 0,
  };
}

export async function weeklyRecap(env) {
  const [{ results: members }, { results: starts }, { results: rich }, { results: stats }] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM members'),
    env.DB.prepare('SELECT * FROM week_start'),
    env.DB.prepare('SELECT * FROM wallets ORDER BY gold DESC LIMIT 1'),
    weekStats(env),
  ]);
  const start = new Map(starts.map((s) => [s.discord_id, s]));
  const rows = members.filter((m) => start.has(m.discord_id)).map((m) => {
    const s = start.get(m.discord_id);
    const now = score(m);
    return { id: m.discord_id, games: Math.max(0, m.wins + m.losses - s.games),
      lp: now === null || s.score === null ? 0 : now - s.score };
  });
  const best = (key, sign = 1) => [...rows].sort((a, b) => sign * (b[key] - a[key]))[0];
  const fields = [];
  const up = best('lp'), down = best('lp', -1), busy = best('games');
  if (up?.lp > 0) fields.push({ name: '📈 Biggest climb', value: `${mention(up.id)}: +${up.lp} LP` });
  if (down?.lp < 0) fields.push({ name: '📉 Biggest fall', value: `${mention(down.id)}: ${down.lp} LP` });
  if (busy?.games > 0) fields.push({ name: '🎮 Most games', value: `${mention(busy.id)}: ${busy.games} ranked games` });
  if (fields.length && rich[0]) fields.push({ name: '💰 Richest', value: `${mention(rich[0].discord_id)}: ${rich[0].gold} gold` });
  const awards = pickAwards(stats);
  fields.push(...awards.map(awardField));
  return {
    message: fields.length ? { embeds: [{ title: 'Weekly Recap', color: GOLD, fields }], allowed_mentions: { parse: [] } } : null,
    // Run after posting, so a failed post does not lose the week.
    startNewWeek: () => env.DB.batch([
      env.DB.prepare('DELETE FROM week_start'),
      ...members.map((m) => weekStart(env, m.discord_id, m)),
      ...saveAwards(env, awards),
      env.DB.prepare('DELETE FROM parties WHERE created_at < ?').bind(Date.now() - 2 * 86_400_000),
      env.DB.prepare('DELETE FROM results WHERE ended_at < ?').bind(Date.now() - 7 * 86_400_000),
      env.DB.prepare("DELETE FROM guesses WHERE day < date('now', '-1 day')"),
      env.DB.prepare("DELETE FROM puzzles WHERE day < date('now', '-31 days')"),
      deleteOldDays(env),
    ]),
  };
}

export const weekStart = (env, id, rank) => env.DB
  .prepare('INSERT OR IGNORE INTO week_start VALUES (?, ?, ?)').bind(id, score(rank), rank.wins + rank.losses);
