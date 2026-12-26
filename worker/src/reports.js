import { compareRank, TIERS, title } from './ranks.js';
import { GOLD, mention, pick } from './ui.js';

const DIVISIONS = ['IV', 'III', 'II', 'I'];

// One number for the whole ladder, so LP can be compared across divisions.
export function score(m) {
  if (!m.tier) return null;
  const fromTop = TIERS.indexOf(m.tier);
  if (fromTop < 3) return 2800 + m.lp; // Master and above share one LP ladder
  return (9 - fromTop) * 400 + DIVISIONS.indexOf(m.division) * 100 + m.lp;
}

const short = (m) => (TIERS.indexOf(m.tier) < 3 ? title(m.tier) : `${title(m.tier)} ${m.division}`);

// Announces every promotion, but only full-tier demotions. Returns null for no news.
export function rankAlert(before, after) {
  if (!after.tier) return null;
  const who = mention(before.discord_id);
  if (!before.tier) return `🎯 ${who} finished placements in **${short(after)}**.`;
  const change = compareRank({ ...before, lp: 0 }, { ...after, lp: 0 });
  if (change > 0) {
    return before.tier !== after.tier
      ? `🎉 ${who} just hit **${short(after)}**! ${pick(['The climb is real.', 'Someone check their replays.', 'Drinks are on them.'])}`
      : `📈 ${who} climbed to **${short(after)}**.`;
  }
  if (change < 0 && before.tier !== after.tier) {
    return `📉 ${who} dropped to **${short(after)}**. ${pick(['Jungle diff, surely.', 'It was the teammates.', 'Go next.'])}`;
  }
  return null;
}

export async function weeklyRecap(env) {
  const [{ results: members }, { results: starts }, { results: rich }] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM members'),
    env.DB.prepare('SELECT * FROM week_start'),
    env.DB.prepare('SELECT * FROM wallets ORDER BY gold DESC LIMIT 1'),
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
  return {
    message: fields.length ? { embeds: [{ title: 'Weekly Recap', color: GOLD, fields }], allowed_mentions: { parse: [] } } : null,
    // Run after posting, so a failed post does not lose the week.
    startNewWeek: () => env.DB.batch([
      env.DB.prepare('DELETE FROM week_start'),
      ...members.map((m) => weekStart(env, m.discord_id, m)),
      env.DB.prepare('DELETE FROM parties WHERE created_at < ?').bind(Date.now() - 2 * 86_400_000),
      env.DB.prepare('DELETE FROM live_games WHERE done = 1 AND started_at < ?').bind(Date.now() - 2 * 86_400_000),
    ]),
  };
}

export const weekStart = (env, id, rank) => env.DB
  .prepare('INSERT OR IGNORE INTO week_start VALUES (?, ?, ?)').bind(id, score(rank), rank.wins + rank.losses);
