import { GOLD, mention, option, post, whisper } from './ui.js';

const MIN_VERDICT = 3, MIN_LISTED = 5, SHOWN = 10;
// The lowest win rate for each verdict, best first.
const VERDICTS = [
  [65, 'Never queue apart again.'],
  [50, 'It works. Nobody knows why, but it works.'],
  [40, 'Great friends. Questionable teammates.'],
  [0, 'Have you two considered a board game?'],
];
const TOGETHER = 'FROM shown_games a JOIN shown_games b ON b.match_id = a.match_id AND b.team = a.team';

const rate = (d) => Math.round((d.wins / d.games) * 100);
const record = (d) => `${d.wins}W ${d.games - d.wins}L`;
const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);

export function duo(env, i, champions) {
  const friend = option(i, 'friend');
  return friend ? pairCard(env, i, friend, champions) : bestDuos(env);
}

async function pairCard(env, i, friend, champions) {
  const user = i.member.user.id;
  if (friend === user) return whisper('You cannot duo with yourself. Pick a friend.');
  if (i.data.resolved?.users?.[friend]?.bot) return whisper('Bots do not play ranked. Pick a friend.');
  const { results: linked } = await env.DB.prepare(`SELECT discord_id, discord_id IN (SELECT discord_id FROM hide_live) AS hidden
    FROM members WHERE discord_id IN (?, ?)`).bind(user, friend).all();
  const [me, them] = [user, friend].map((id) => linked.find((m) => m.discord_id === id));
  if (!me) return whisper('Link your League account with `/link` first.');
  if (me.hidden) return whisper('Your results are hidden. Use `/privacy` to show them first.');
  // The same answer for both, so it does not give away that someone is hiding.
  if (!them || them.hidden) return whisper(`${mention(friend)}: their results are not available.`);

  // One row per champion pair, best first.
  const { results: pairs } = await env.DB.prepare(`SELECT a.champion AS mine, b.champion AS theirs, count(*) AS games, sum(a.win) AS wins,
      total(a.lp) + total(b.lp) AS lp, count(a.lp) + count(b.lp) AS known
    ${TOGETHER} WHERE a.discord_id = ? AND b.discord_id = ?
    GROUP BY a.champion, b.champion ORDER BY wins DESC, avg(a.win) DESC, max(a.ended_at) DESC`).bind(user, friend).all();
  if (!pairs.length) return whisper(`No ranked Solo/Duo games with ${mention(friend)} on your team yet.`);

  const all = { games: sum(pairs, 'games'), wins: sum(pairs, 'wins') };
  const lp = sum(pairs, 'lp'), known = sum(pairs, 'known'), best = pairs[0];
  const champ = (key) => `**${champions.find((c) => c.key === key)?.name ?? 'a new champion'}**`;
  return post({ embeds: [{ title: '🤝 Duo report', color: GOLD, description: [
    `${mention(user)} and ${mention(friend)}`,
    `**${all.games} ${all.games === 1 ? 'game' : 'games'}** · ${record(all)} · ${rate(all)}% win rate`,
    known ? `**${lp >= 0 ? '+' : ''}${lp} LP** combined${known < all.games * 2 ? ' (some games unknown)' : ''}` : '',
    best.wins ? `Best champions: ${mention(user)} on ${champ(best.mine)}, ${mention(friend)} on ${champ(best.theirs)} · ${record(best)}` : '',
    `*${all.games < MIN_VERDICT ? 'Too early for a verdict.' : VERDICTS.find(([from]) => rate(all) >= from)[1]}*`,
  ].filter(Boolean).join('\n') }] });
}

async function bestDuos(env) {
  // Comparing the IDs counts each pair once.
  const { results } = await env.DB.prepare(`SELECT a.discord_id AS one, b.discord_id AS two, count(*) AS games, sum(a.win) AS wins
    ${TOGETHER} AND a.discord_id < b.discord_id
    GROUP BY one, two HAVING count(*) >= ? ORDER BY avg(a.win) DESC, count(*) DESC LIMIT ?`).bind(MIN_LISTED, SHOWN).all();
  if (!results.length) return whisper(`No duos to rank yet. A pair needs at least ${MIN_LISTED} ranked Solo/Duo games on the same team.`);
  return post({ embeds: [{ title: '🤝 Best duos', color: GOLD,
    description: results.map((d, n) => `**${n + 1}.** ${mention(d.one)} and ${mention(d.two)}: **${rate(d)}%** · ${record(d)}`).join('\n'),
    footer: { text: `Ranked Solo/Duo, at least ${MIN_LISTED} games together` } }] });
}
