// Saves and posts Ranked 5s games. They are kept apart from Solo/Duo games, so they never count
// toward streaks, gold, records, awards or duos.
import { discord, getMatch, getMatchIds, RANKED_5S } from './api.js';
import { shownAwards } from './awards.js';
import { titleNames } from './ranks.js';

// The results timer runs this after its own work, and the two together must stay under 50 outgoing calls.
const MEMBERS = 2;
const TRIES = 6; // half an hour
const DAY = 86_400_000;

// Run with each rank refresh. total: Ranked 5s games this season. More than last time means there are new ones.
export const noteFives = (env, m, total) => env.DB.prepare(`INSERT INTO fives (discord_id, total, shown_since)
  SELECT discord_id, ?, ? FROM members WHERE discord_id = ? AND puuid = ? AND discord_id NOT IN (SELECT discord_id FROM hide_live)
  ON CONFLICT (discord_id) DO UPDATE SET total = excluded.total,
    due_since = CASE WHEN excluded.total > total THEN coalesce(due_since, ?) ELSE due_since END,
    tries = CASE WHEN excluded.total > total THEN 0 ELSE tries END`)
  .bind(total, Date.now(), m.discord_id, m.puuid, m.checked_at);

// Looks up one new game each run, which covers every member who played in it.
export async function saveFives(env, note, ids, resultMessage) {
  const [{ results: members }, { results: worn }, { results: awards }] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM fives JOIN members USING (discord_id)
      WHERE discord_id NOT IN (SELECT discord_id FROM hide_live)`),
    env.DB.prepare('SELECT * FROM titles WHERE worn = 1'),
    shownAwards(env),
  ]);
  const turn = members.filter((m) => m.due_since !== null).sort((a, b) => a.tries - b.tries || a.due_since - b.due_since).slice(0, MEMBERS);
  if (!turn.length) return;

  const lookup = async (promise) => {
    try {
      const found = await promise;
      note.ok();
      return found;
    } catch (e) {
      note.fail(e);
      console.error(e.message);
      return null;
    }
  };
  // Starts a day early, to pick up any game that Riot was slow to list last time.
  await Promise.all(turn.map(async (m) => {
    m.ids = await lookup(getMatchIds(env, m.puuid, Math.max(m.shown_since, m.due_since - DAY), RANKED_5S)) ?? [];
  }));
  const listed = [...new Set(turn.flatMap((m) => m.ids))].sort();
  const { results: known } = await env.DB.prepare('SELECT * FROM results WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(listed)).all();
  const ended = new Map(known.map((r) => [r.id, r.ended_at]));
  const todo = listed.filter((id) => !ended.has(id));
  const id = todo[turn[0].tries % todo.length]; // a different one each try, so one bad game cannot block the rest
  const info = id && (await lookup(getMatch(env, id)))?.info;
  if (info) ended.set(id, info.gameEndTimestamp);

  const remake = info?.participants[0].gameEndedInEarlySurrender;
  const titles = titleNames(ids, worn, awards);
  const rows = (info && !remake ? members : []).flatMap((m) => {
    const stats = info.participants.find((p) => p.puuid === m.puuid);
    return stats ? [{ id: m.discord_id, puuid: m.puuid, title: titles.get(m.discord_id), stats, lp: null }] : [];
  });
  const saved = await env.DB.batch([
    // Checked again here, in case they have just hidden their results, unlinked or linked another account.
    ...rows.map(({ id: who, puuid, stats: s }) => env.DB.prepare(`INSERT OR IGNORE INTO games_5s
      (match_id, discord_id, ended_at, seconds, win, champion, kills, deaths, assists, cs, vision, pentas, team)
      SELECT ?, discord_id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM fives JOIN members USING (discord_id)
      WHERE discord_id = ? AND puuid = ? AND shown_since < ?`)
      .bind(id, info.gameEndTimestamp, info.gameDuration, Number(s.win), s.championId, s.kills, s.deaths, s.assists,
        s.totalMinionsKilled + s.neutralMinionsKilled, s.visionScore, s.pentaKills, s.teamId,
        who, puuid, info.gameEndTimestamp)),
    ...(info ? [env.DB.prepare('INSERT OR IGNORE INTO results VALUES (?, ?)').bind(id, info.gameEndTimestamp)] : []),
    ...turn.map((m) => {
      // Done once everything Riot lists is saved, and that includes a game from after the last refresh.
      const done = m.ids.every((x) => ended.has(x)) && m.ids.some((x) => ended.get(x) > m.due_since);
      return done || m.tries + 1 >= TRIES
        // Kept if another game finished in the meantime.
        ? env.DB.prepare('UPDATE fives SET due_since = NULL, tries = 0 WHERE discord_id = ? AND total = ?').bind(m.discord_id, m.total)
        : env.DB.prepare('UPDATE fives SET tries = ? WHERE discord_id = ?').bind(info ? 0 : m.tries + 1, m.discord_id);
    }),
  ]);
  // Only members whose game was saved just now, so nobody hidden is shown and nothing is posted twice.
  const shown = rows.filter((_, n) => saved[n].meta.changes);
  if (!shown.length) return;
  await discord(env, 'POST', `/channels/${ids.resultsChannelId}/messages`, resultMessage(shown, info, 'Ranked 5s'))
    .catch((e) => console.error(e.message));
}
