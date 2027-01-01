import { recordCard } from './cards.js';
import { GOLD, mention, post, whisper } from './ui.js';

// Nothing is announced until this many games are saved, or the first ones would all be records.
export const QUIET = 20;
const KDA = '(kills + assists) * 1.0 / max(deaths, 1)';
const LONG_ENOUGH = 'seconds >= 900'; // so early surrenders hold no KDA record

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const count = (word) => (n) => `${n} ${word}${n === 1 ? '' : 's'}`;
const ratio = (n) => `${Number(n.toFixed(2))} KDA`;
// best: SQL for what the record compares. The highest wins, and null does not count.
const FAME = [
  { key: 'most_kills', name: 'Most kills', best: 'kills', show: count('kill') },
  { key: 'best_kda', name: 'Best KDA', best: `CASE WHEN ${LONG_ENOUGH} THEN ${KDA} END`, show: ratio },
  { key: 'most_cs', name: 'Highest CS', best: 'cs', show: (n) => `${n} CS` },
  { key: 'lp_gain', name: 'Biggest LP gain', best: 'CASE WHEN lp > 0 THEN lp END', show: (n) => `+${n} LP` },
  { key: 'longest', name: 'Longest game', best: 'seconds', show: clock },
];
const SHAME = [
  { key: 'most_deaths', name: 'Most deaths', best: 'deaths', show: count('death') },
  { key: 'worst_kda', name: 'Worst KDA', best: `CASE WHEN ${LONG_ENOUGH} THEN -${KDA} END`, show: (n) => ratio(Math.abs(n)) },
  { key: 'lp_loss', name: 'Biggest LP loss', best: 'CASE WHEN lp < 0 THEN -lp END', show: (n) => `-${n} LP` },
];
const RECORDS = [...FAME, ...SHAME];

const SCORED = `SELECT *, ${RECORDS.map((r) => `${r.best} AS ${r.key}`)} FROM shown_games`;
const ORDER = 'ORDER BY ended_at, match_id, discord_id'; // on a tie, the first keeps the record

// The games that hold a record, each with the number of games saved.
export const holders = (env) => env.DB.prepare(`SELECT g.*, saved FROM (${SCORED}) g,
  (SELECT count(*) AS saved, ${RECORDS.map((r) => `max(${r.key}) AS top_${r.key}`)} FROM (${SCORED}))
  WHERE ${RECORDS.map((r) => `g.${r.key} = top_${r.key}`).join(' OR ')} ${ORDER}`);
export const scoresIn = (env, matchId) => env.DB.prepare(`${SCORED} WHERE match_id = ? ${ORDER}`).bind(matchId);

const holder = (games, { key }) => games.reduce((top, g) => (g[key] !== null && (!top || g[key] > top[key]) ? g : top), null);

// Everyone in the same game with the same number, such as a duo in the longest game.
const sharing = (games, g, { key }) => games.filter((x) => x.match_id === g.match_id && x[key] === g[key]);

// before: holders just before a game. after: the scores in it. Returns one card for each member who broke a record.
export function recordCards(before, after, champ) {
  if (!(before[0]?.saved >= QUIET)) return [];
  const broken = RECORDS.flatMap((r) => {
    const old = holder(before, r), now = holder(after, r);
    return old && now && now[r.key] > old[r.key] ? [{ r, old, now }] : [];
  });
  return after.flatMap((g) => {
    const mine = broken.filter((b) => b.now === g);
    return mine.length ? [recordCard(g.discord_id,
      mine.map(({ r, old }) => `**${r.name}:** ${r.show(g[r.key])}${
        sharing(after, g, r).filter((x) => x !== g).map((x) => `, shared with ${mention(x.discord_id)}`).join('')}, was ${r.show(old[r.key])} by ${mention(old.discord_id)}`),
      `${champ(g.champion)} · ${g.kills}/${g.deaths}/${g.assists} · ${g.cs} CS · ${clock(g.seconds)}`,
      mine.every((b) => SHAME.includes(b.r)))] : [];
  });
}

export async function hall(env, champions) {
  const { results: games } = await holders(env).all();
  if (!games.length) return whisper('No records yet. They start with the next ranked game.');
  const champ = (key) => champions.find((c) => c.key === key)?.name ?? 'a new champion';
  const list = (records) => records.map((r) => {
    const g = holder(games, r);
    return `**${r.name}:** ${g ? `${r.show(g[r.key])}\n${
      sharing(games, g, r).map((x) => `${mention(x.discord_id)} as ${champ(x.champion)}`).join(' and ')} · <t:${Math.floor(g.ended_at / 1000)}:d>` : 'nobody yet'}`;
  }).join('\n\n');
  return post({ embeds: [
    { title: '🏆 Hall of Fame', color: GOLD, description: list(FAME) },
    { title: '💀 Hall of Shame', color: 0xcd4545, description: list(SHAME) },
  ] });
}
