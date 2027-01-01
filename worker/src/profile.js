import { shownAwards } from './awards.js';
import { card, NO_AVATAR, pack, rankColor, record, withPicture } from './cards.js';
import { formatRank, text, titleNames } from './ranks.js';
import { score } from './reports.js';
import { mention, option, post, whisper } from './ui.js';

const RECENT = 10, DETAILED = 5, TOP = 3;

const plain = (s) => s.replace(/[!-/:-@[-`{-~]/g, '\\$&'); // stops names acting as formatting, links or mentions
const signed = (lp) => `${lp >= 0 ? '+' : ''}${lp} LP`;
const count = (n) => `${n} ${n === 1 ? 'game' : 'games'}`;

export async function profile(env, i, ids, champions) {
  const self = i.member.user.id;
  const id = option(i, 'member') ?? self;
  if (i.data.resolved?.users?.[id]?.bot) return whisper('Bots do not have a League profile. Pick a member instead.');

  const about = (sql) => env.DB.prepare(sql).bind(id);
  const [[m], [start], worn, [hidden], [streak], recent, top, awards] = (await env.DB.batch([
    about('SELECT * FROM members WHERE discord_id = ?'),
    about('SELECT score FROM week_start WHERE discord_id = ?'),
    about('SELECT * FROM titles WHERE worn = 1 AND discord_id = ?'),
    about('SELECT 1 FROM hide_live WHERE discord_id = ?'),
    about('SELECT * FROM streaks WHERE discord_id = ?'),
    about(`SELECT * FROM shown_games WHERE discord_id = ? ORDER BY ended_at DESC, match_id DESC LIMIT ${RECENT}`),
    about(`SELECT champion, count(*) games, sum(win) wins, avg(kills) kills, avg(deaths) deaths, avg(assists) assists
      FROM shown_games WHERE discord_id = ? GROUP BY champion ORDER BY games DESC, max(ended_at) DESC LIMIT ${TOP}`),
    shownAwards(env),
  ])).map((r) => r.results);
  if (!m) {
    return whisper(id === self ? 'You have not linked a League account yet. Use `/link` with your Riot ID, like `Name#NA1`.'
      : `${mention(id)} has not linked a League account yet. They can do it with \`/link\`.`);
  }

  const title = titleNames(ids, worn, awards).get(id);
  const crest = ids.crests?.[m.tier];
  const gain = m.tier && typeof start?.score === 'number' ? `${signed(score(m) - start.score)} this week` : '';
  // If the season totals have moved since, newer games are not counted in the streak yet.
  const current = !hidden && streak?.wins === m.wins && streak.losses === m.losses ? streak.streak : 0;
  const length = Math.abs(current);
  const run = current && (current > 0 ? `🔥 ${length} ${length === 1 ? 'win' : 'wins'} in a row` : `🧊 ${length} ${length === 1 ? 'loss' : 'losses'} in a row`);
  const head = [
    `## ${plain(m.riot_id)}`,
    `${mention(id)}${title ? ` · *${title}*` : ''}`,
    `${crest ? `${crest} ` : ''}**${formatRank(m)}**${record(m)}`,
    [gain, run].filter(Boolean).join(' · '),
  ].filter(Boolean).join('\n');

  const champ = (key) => `**${champions.find((c) => c.key === key)?.name ?? 'New champion'}**`;
  const square = (g) => (g.win ? '🟩' : '🟥');
  const games = hidden ? ['-# This member hides their results.'] : !recent.length ? ['-# No saved games yet.'] : [
    [`### Last ${count(recent.length)}, newest first`, recent.map(square).join(''),
      ...recent.slice(0, DETAILED).map((g) => `${square(g)} ${champ(g.champion)} · ${g.kills}/${g.deaths}/${g.assists}${g.lp === null ? '' : ` · ${signed(g.lp)}`}`),
    ].join('\n'),
    ['### Most played in saved games', ...top.map((c) => `${champ(c.champion)} · ${count(c.games)} · ${
      Math.round((c.wins / c.games) * 100)}% win rate · ${[c.kills, c.deaths, c.assists].map((n) => n.toFixed(1)).join('/')} average KDA`),
    ].join('\n'),
  ];
  return post(pack([card(rankColor(m.tier), withPicture(head, m.avatar ?? NO_AVATAR), ...games.map(text))])[0]);
}
