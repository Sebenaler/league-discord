import { discord, getMatch, getMatchIds } from './api.js';
import { shownAwards } from './awards.js';
import { lossCard } from './cards.js';
import { openWallet, reward } from './gold.js';
import { holders, recordCards, scoresIn } from './hall.js';
import { lossMessage } from './losses.js';
import { formatRank, titleNames } from './ranks.js';
import { score } from './reports.js';
import { nextStreak, streakAlert } from './streaks.js';
import { GOLD, mention } from './ui.js';

// Caps that keep the busiest run under the free plan's 50 outgoing calls.
const MEMBERS = 6, MATCHES = 6, REFRESHES = 2;
const TRIES = 6; // half an hour
const GREEN = 0x2bac76, RED = 0xcd4545;

const minions = (s) => s.totalMinionsKilled + s.neutralMinionsKilled;
const total = (m) => m.wins + m.losses;
const isKeyOrLimit = (e) => e.service === 'Riot' && [401, 403, 429].includes(e.status);

export function createResults(ids, champions, { refreshMember }) {
  const byKey = new Map(champions.map((c) => [c.key, c]));
  const icon = (key) => (byKey.has(key)
    ? { url: `https://ddragon.leagueoflegends.com/cdn/${ids.ddragon}/img/champion/${byKey.get(key).id}.png` } : undefined);
  const champ = (key) => byKey.get(key)?.name ?? 'a new champion';

  const name = (id, title) => `${mention(id)}${title ? ` (*${title}*)` : ''}`;

  function resultMessage(rows, info, queue = 'Ranked Solo/Duo') {
    const wins = rows.filter((r) => r.stats.win).length;
    const split = wins > 0 && wins < rows.length;
    const title = split ? '⚔️ Friends on opposite teams' : wins ? '🟢 VICTORY' : '🔴 DEFEAT';
    const lines = rows.map(({ id, title: worn, stats: s, lp, rank, gold, boosted }) => {
      const gain = lp === null ? '' : ` · **${lp >= 0 ? '+' : ''}${lp} LP**`;
      return [
        `${split ? (s.win ? '🟢 ' : '🔴 ') : ''}${name(id, worn)} as **${champ(s.championId)}**`,
        `**${s.kills}/${s.deaths}/${s.assists}** · ${minions(s)} CS${gain}`,
        rank ? `Now ${formatRank(rank)}` : '',
        gold ? `+${gold} gold${boosted ? ' (doubled)' : ''}` : '',
        s.pentaKills ? '🔥 **PENTAKILL!**' : '',
      ].filter(Boolean).join('\n');
    });
    const time = `${Math.floor(info.gameDuration / 60)}:${String(info.gameDuration % 60).padStart(2, '0')}`;
    return { allowed_mentions: { parse: [] }, embeds: [{
      title, color: split ? GOLD : wins ? GREEN : RED, thumbnail: icon(rows[0].stats.championId),
      description: lines.join('\n\n'), footer: { text: `${queue} · ${time}` },
      timestamp: new Date(info.gameEndTimestamp ?? Date.now()).toISOString(),
    }] };
  }

  // Pays everyone, saves streaks and stats, and records the game in one transaction, so a game never counts twice.
  // Returns cards for any server records it broke, or null if another run got there first.
  async function payAndRecord(env, id, info, rows) {
    const isNew = 'NOT EXISTS (SELECT 1 FROM results WHERE id = ?)';
    const saved = await env.DB.batch([
      holders(env), // read here, so records another run has just saved are included
      ...rows.filter((r) => r.gold).flatMap((r) => [
        openWallet(env, r.id),
        env.DB.prepare(`UPDATE wallets SET gold = gold + ? WHERE discord_id = ? AND ${isNew}`).bind(r.gold, r.id, id),
        ...(r.boosted ? [env.DB.prepare(`UPDATE boosts SET games = games - 1 WHERE discord_id = ? AND games > 0 AND ${isNew}`)
          .bind(r.id, id)] : []),
      ]),
      ...rows.map((r) => env.DB.prepare(`INSERT OR REPLACE INTO streaks SELECT ?, ?, ?, ?
        WHERE ${isNew} AND EXISTS (SELECT 1 FROM members WHERE discord_id = ?)`)
        .bind(r.id, r.streak.streak, r.streak.wins, r.streak.losses, id, r.id)),
      // The puuid check skips anyone who linked a different account during this run.
      ...rows.map(({ id: who, stats: s, lp, rank }) => env.DB.prepare(`INSERT OR IGNORE INTO games
        (match_id, discord_id, ended_at, seconds, win, champion, kills, deaths, assists, cs, vision, pentas, team, lp)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE ${isNew} AND EXISTS (SELECT 1 FROM members WHERE discord_id = ? AND puuid = ?)`)
        .bind(id, who, info.gameEndTimestamp, info.gameDuration, Number(s.win), s.championId, s.kills, s.deaths, s.assists,
          minions(s), s.visionScore, s.pentaKills, s.teamId, lp, id, who, rank.puuid)),
      scoresIn(env, id),
      // Last, because everything above checks that it is not there yet.
      env.DB.prepare('INSERT OR IGNORE INTO results VALUES (?, ?)').bind(id, info.gameEndTimestamp),
    ]);
    return saved.at(-1).meta.changes ? recordCards(saved[0].results, saved.at(-2).results, champ) : null;
  }

  // Runs a Riot lookup. Stops the whole run for a bad key or a rate limit, and skips other errors.
  async function lookup(note, promise) {
    try {
      const found = await promise;
      note.ok();
      return found;
    } catch (e) {
      note.fail(e);
      console.error(e.message);
      if (isKeyOrLimit(e)) throw e;
      return null;
    }
  }

  // Finds and posts the games behind each win or loss that the rank refresh noticed.
  // Returns cards for any rank changes, records, streaks and custom loss messages.
  async function report(env, note) {
    const [{ results: visible }, { results: due }, { results: saved }, { results: worn }, { results: boosted }, { results: lossMessages }, { results: awards }] = await env.DB.batch([
      env.DB.prepare('SELECT * FROM members WHERE discord_id NOT IN (SELECT discord_id FROM hide_live)'),
      env.DB.prepare('SELECT * FROM due ORDER BY tries, since'),
      env.DB.prepare('SELECT * FROM streaks'),
      env.DB.prepare('SELECT * FROM titles WHERE worn = 1'),
      env.DB.prepare('SELECT * FROM boosts WHERE games > 0'),
      env.DB.prepare('SELECT * FROM loss_messages'),
      shownAwards(env),
    ]);
    const members = new Map(visible.map((m) => [m.discord_id, m]));
    const before = new Map(due.map((d) => [d.discord_id, d]));
    const turn = due.filter((d) => members.has(d.discord_id)).slice(0, MEMBERS)
      .map((d) => ({ ...d, total: total(members.get(d.discord_id)) }));
    if (!turn.length) return [];

    await Promise.all(turn.map(async (d) => {
      d.ids = await lookup(note, getMatchIds(env, members.get(d.discord_id).puuid, d.since)) ?? [];
    }));
    const listed = [...new Set(turn.flatMap((d) => d.ids))].sort();
    const { results: known } = await env.DB.prepare('SELECT * FROM results WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(listed)).all();
    const ended = new Map(known.map((r) => [r.id, r.ended_at]));
    const matches = new Map();
    await Promise.all(listed.filter((id) => !ended.has(id)).slice(0, MATCHES).map(async (id) => {
      const match = await lookup(note, getMatch(env, id));
      if (!match || match.info.participants[0].gameEndedInEarlySurrender) return; // remakes do not count
      matches.set(id, match.info);
      ended.set(id, match.info.gameEndTimestamp);
    }));

    const wanted = new Set();
    for (const d of turn) {
      const missing = d.total - d.games;
      // Only as many games as the totals moved by, so one from before they linked is never posted.
      d.found = missing > 0 ? d.ids.filter((id) => ended.get(id) > d.since)
        .sort((a, b) => ended.get(a) - ended.get(b)).slice(-missing) : [];
      d.complete = d.found.length >= missing;
      for (const id of d.found) if (matches.has(id)) wanted.add(id);
    }
    const games = [...wanted].sort((a, b) => ended.get(a) - ended.get(b)).map((id) => ({ id, info: matches.get(id) }));

    const titles = titleNames(ids, worn, awards);
    const streaks = new Map(saved.map((s) => [s.discord_id, s]));
    const boosts = new Map(boosted.map((b) => [b.discord_id, b.games]));
    const alerts = [], failed = new Set(), refreshed = new Set();
    const statsIn = (info, m) => info.participants.find((p) => p.puuid === m.puuid);

    for (const [n, { id, info }] of games.entries()) {
      try {
        const rows = [];
        for (const { discord_id: who } of visible) {
          let m = members.get(who);
          const stats = statsIn(info, m);
          if (!stats) continue;
          // A friend in the same game whose own refresh has not come round yet.
          if (!before.has(who) && !refreshed.has(who) && refreshed.size < REFRESHES) {
            refreshed.add(who);
            const fresh = await refreshMember(env, m, [...members.values()]).catch((e) => console.error(e.message));
            if (fresh) alerts.push(...fresh.alerts);
            if (fresh && total(fresh.rank) > total(m)) {
              before.set(who, { games: total(m), score: score(m) });
              m = { ...m, ...fresh.rank };
              members.set(who, m);
            }
          }
          const start = before.get(who);
          const lp = start && total(m) - start.games === 1 && start.score !== null && m.tier ? score(m) - start.score : null;
          // Season totals just after this game. Without new ones from Riot, add it to the old ones.
          const after = { wins: m.wins, losses: m.losses };
          if (!start) after[stats.win ? 'wins' : 'losses']++;
          for (const later of games.slice(n + 1)) {
            const s = start && statsIn(later.info, m);
            if (s) after[s.win ? 'wins' : 'losses']--;
          }
          const double = boosts.get(who) > 0;
          rows.push({ id: who, title: titles.get(who), stats, rank: m, lp, boosted: double,
            gold: reward(stats) * (double ? 2 : 1), streak: nextStreak(streaks.get(who), stats.win, after) });
        }
        const records = await payAndRecord(env, id, info, rows);
        if (!records) continue;
        alerts.push(...records);
        for (const { id: who, stats, streak, boosted: used } of rows) {
          if (used) boosts.set(who, boosts.get(who) - 1);
          if (!stats.win) {
            const custom = lossMessage(lossMessages, members.get(who), stats, champ(stats.championId), streak.streak);
            if (custom) alerts.push(lossCard(custom, stats, byKey.get(stats.championId), info.gameDuration));
          }
          const alert = streakAlert(who, streaks.get(who), streak, members.get(who).avatar);
          if (alert) alerts.push(alert);
          streaks.set(who, streak);
        }
        await discord(env, 'POST', `/channels/${ids.resultsChannelId}/messages`, resultMessage(rows, info))
          .catch((e) => console.error(e.message));
      } catch (e) {
        failed.add(id);
        console.error(e.message);
      }
    }

    await env.DB.batch(turn.map((d) => (d.tries + 1 >= TRIES || (d.complete && !d.found.some((id) => failed.has(id)))
      // Kept if another game finished in the meantime.
      ? env.DB.prepare('DELETE FROM due WHERE discord_id = ?1 AND EXISTS (SELECT 1 FROM members WHERE discord_id = ?1 AND wins + losses = ?2)')
        .bind(d.discord_id, d.total)
      : env.DB.prepare('UPDATE due SET tries = tries + 1 WHERE discord_id = ?').bind(d.discord_id))));
    return alerts;
  }

  return { report, resultMessage };
}
