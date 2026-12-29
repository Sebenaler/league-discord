import { discord, getLiveGame, getMatch } from './api.js';
import { openWallet, reward } from './gold.js';
import { lossMessage } from './losses.js';
import { formatRank, titleNames } from './ranks.js';
import { score } from './reports.js';
import { nextStreak, streakAlert } from './streaks.js';
import { GOLD, mention } from './ui.js';

const SOLO_DUO = 420;
// Caps that keep the busiest minute under the free plan's 50 outgoing calls.
const CHECKS = 12, NEW_GAMES = 4, RESULT_LOOKUPS = 4, RESULTS = 2, REFRESHES = 2;
const GIVE_UP = 3 * 3600_000;
const GREEN = 0x2bac76, RED = 0xcd4545;

export function createLive(ids, champions) {
  const byKey = new Map(champions.map((c) => [c.key, c]));
  const icon = (key) => (byKey.has(key)
    ? { url: `https://ddragon.leagueoflegends.com/cdn/${ids.ddragon}/img/champion/${byKey.get(key).id}.png` } : undefined);
  const champ = (key) => byKey.get(key)?.name ?? 'a new champion';

  const name = (id, title) => `${mention(id)}${title ? ` (*${title}*)` : ''}`;

  function liveMessage(players, startedAt) {
    return { allowed_mentions: { parse: [] }, embeds: [{
      title: '🔴 LIVE: Ranked Solo/Duo', color: RED, thumbnail: icon(players[0].champ),
      description: `${players.map((p) => `${name(p.id, p.title)} as **${champ(p.champ)}** (${p.team === 100 ? 'Blue' : 'Red'} Side)`).join('\n')}\n\nStarted <t:${Math.floor(startedAt / 1000)}:R>`,
    }] };
  }

  function resultMessage(rows, info) {
    const remake = rows[0].stats.gameEndedInEarlySurrender;
    const wins = rows.filter((r) => r.stats.win).length;
    const split = wins > 0 && wins < rows.length;
    const title = remake ? '⚪ Remake' : split ? '⚔️ Friends on opposite teams' : wins ? '🟢 VICTORY' : '🔴 DEFEAT';
    const lines = rows.map(({ id, title: worn, stats: s, lp, rank, gold, boosted }) => {
      const cs = s.totalMinionsKilled + s.neutralMinionsKilled;
      const gain = lp === null || remake ? '' : ` · **${lp >= 0 ? '+' : ''}${lp} LP**`;
      return [
        `${split ? (s.win ? '🟢 ' : '🔴 ') : ''}${name(id, worn)} as **${champ(s.championId)}**`,
        `**${s.kills}/${s.deaths}/${s.assists}** · ${cs} CS${gain}`,
        rank ? `Now ${formatRank(rank)}` : '',
        gold ? `+${gold} gold${boosted ? ' (doubled)' : ''}` : '',
        s.pentaKills ? '🔥 **PENTAKILL!**' : '',
      ].filter(Boolean).join('\n');
    });
    const time = `${Math.floor(info.gameDuration / 60)}:${String(info.gameDuration % 60).padStart(2, '0')}`;
    return { allowed_mentions: { parse: [] }, embeds: [{
      title, color: remake || split ? GOLD : wins ? GREEN : RED, thumbnail: icon(rows[0].stats.championId),
      description: lines.join('\n\n'), footer: { text: `Ranked Solo/Duo · ${time}` },
      timestamp: new Date(info.gameEndTimestamp ?? Date.now()).toISOString(),
    }] };
  }

  const removeLive = (env, game) => game.message_id
    && discord(env, 'DELETE', `/channels/${ids.liveChannelId}/messages/${game.message_id}`).catch((e) => console.error(e.message));
  const markDone = (env, game) => env.DB.prepare('UPDATE live_games SET done = 1 WHERE id = ? AND done = 0').bind(game.id).run();

  // Pays everyone, saves streaks and marks the game done in one transaction, so a game never counts twice.
  // Returns false if another run got there first.
  async function payAndClose(env, game, rows) {
    const saved = await env.DB.batch([
      ...rows.filter((r) => r.gold).flatMap((r) => [
        openWallet(env, r.id),
        env.DB.prepare(`UPDATE wallets SET gold = gold + ? WHERE discord_id = ?
          AND EXISTS (SELECT 1 FROM live_games WHERE id = ? AND done = 0)`).bind(r.gold, r.id, game.id),
        ...(r.boosted ? [env.DB.prepare(`UPDATE boosts SET games = games - 1 WHERE discord_id = ? AND games > 0
          AND EXISTS (SELECT 1 FROM live_games WHERE id = ? AND done = 0)`).bind(r.id, game.id)] : []),
      ]),
      ...rows.filter((r) => r.streak).map((r) => env.DB.prepare(`INSERT OR REPLACE INTO streaks SELECT ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM live_games WHERE id = ? AND done = 0) AND EXISTS (SELECT 1 FROM members WHERE discord_id = ?)`)
        .bind(r.id, r.streak.streak, r.streak.wins, r.streak.losses, game.id, r.id)),
      env.DB.prepare('UPDATE live_games SET done = 1 WHERE id = ? AND done = 0').bind(game.id),
    ]);
    return saved.at(-1).meta.changes > 0;
  }

  // Returns any rank and streak alerts, and custom loss messages.
  async function finish(env, game, match, members, streaks, boosts, lossMessages, refreshMember) {
    const alerts = [];
    const rows = [];
    let waiting = false;
    for (const p of JSON.parse(game.players)) {
      const member = members.get(p.id);
      const stats = member && match.info.participants.find((x) => x.puuid === member.puuid);
      if (!stats) continue; // unlinked during the game
      const fresh = rows.length < REFRESHES
        ? await refreshMember(env, member).catch((e) => console.error(e.message)) : null;
      if (fresh?.alert) alerts.push(fresh.alert);
      const rank = fresh?.rank ?? null;
      const played = rank && rank.wins + rank.losses - p.games;
      if (played === 0 && !stats.gameEndedInEarlySurrender) waiting = true;
      const lp = played === 1 && p.score !== null && rank.tier ? score(rank) - p.score : null;
      // Without up-to-date totals from Riot, add this game to the last known ones.
      const total = played > 0 ? rank : { wins: member.wins + (stats.win ? 1 : 0), losses: member.losses + (stats.win ? 0 : 1) };
      const streak = stats.gameEndedInEarlySurrender ? null : nextStreak(streaks.get(p.id), stats.win, total);
      const boosted = boosts.get(p.id) > 0 && reward(stats) > 0;
      rows.push({ id: p.id, title: p.title, stats, rank, lp, gold: reward(stats) * (boosted ? 2 : 1), boosted, streak });
    }
    // The match can appear before the new LP does. Give Riot a few minutes.
    if (waiting && game.tries < 3) {
      await env.DB.prepare('UPDATE live_games SET tries = tries + 1, tried_at = ? WHERE id = ?').bind(Date.now(), game.id).run();
      return alerts;
    }
    if (!await payAndClose(env, game, rows)) return alerts;
    for (const { id, stats, streak, boosted } of rows) {
      if (boosted) boosts.set(id, boosts.get(id) - 1);
      if (!streak) continue; // a remake
      if (!stats.win) {
        const custom = lossMessage(lossMessages, members.get(id), stats, champ(stats.championId), streak.streak);
        if (custom) alerts.push(custom);
      }
      const alert = streakAlert(id, streaks.get(id), streak);
      if (alert) alerts.push(alert);
      streaks.set(id, streak);
    }
    if (rows.length) await discord(env, 'POST', `/channels/${ids.resultsChannelId}/messages`, resultMessage(rows, match.info));
    await removeLive(env, game);
    return alerts;
  }

  async function track(env, refreshMember, note) {
    const [{ results: all }, { results: open }, { results: saved }, { results: worn }, { results: boosted }, { results: lossMessages }] = await env.DB.batch([
      env.DB.prepare('SELECT * FROM members WHERE discord_id NOT IN (SELECT discord_id FROM hide_live) ORDER BY live_checked_at'),
      env.DB.prepare('SELECT * FROM live_games WHERE done = 0 ORDER BY tried_at'),
      env.DB.prepare('SELECT * FROM streaks'),
      env.DB.prepare('SELECT * FROM titles WHERE worn = 1'),
      env.DB.prepare('SELECT * FROM boosts WHERE games > 0'),
      env.DB.prepare('SELECT * FROM loss_messages'),
    ]);
    if (!all.length && !open.length) return [];
    const now = Date.now();
    const due = all.slice(0, CHECKS);
    if (due.length) {
      await env.DB.batch(due.map((m) => env.DB.prepare('UPDATE members SET live_checked_at = ? WHERE discord_id = ?').bind(now, m.discord_id)));
    }

    const titles = titleNames(ids, worn);
    const seen = new Map();
    for (let n = 0; n < due.length; n += 4) {
      const found = await Promise.all(due.slice(n, n + 4).map((m) => getLiveGame(env, m.puuid).then((g) => {
        note.ok();
        return g;
      }, (e) => {
        note.fail(e);
        console.error(e.message);
        if ([401, 403, 429].includes(e.status)) throw e; // bad key or rate limit: stop here
        return null;
      })));
      for (const g of found) if (g?.gameQueueConfigId === SOLO_DUO) seen.set(`${g.platformId}_${g.gameId}`, g);
    }

    const known = new Set(open.map((g) => g.id));
    const fresh = [...seen].filter(([id]) => !known.has(id)).slice(0, NEW_GAMES).map(([id, g]) => ({
      id, startedAt: g.gameStartTime || now,
      players: all.flatMap((m) => {
        const p = g.participants.find((x) => x.puuid === m.puuid);
        return p ? [{ id: m.discord_id, title: titles.get(m.discord_id), champ: p.championId, team: p.teamId, score: score(m), games: m.wins + m.losses }] : [];
      }),
    })).filter((g) => g.players.length);
    if (fresh.length) {
      // Saved before posting, so a game is never announced twice.
      const claimed = await env.DB.batch(fresh.map((g) => env.DB
        .prepare('INSERT OR IGNORE INTO live_games (id, players, started_at) VALUES (?, ?, ?)').bind(g.id, JSON.stringify(g.players), g.startedAt)));
      const posted = [];
      for (const [n, g] of fresh.entries()) {
        if (!claimed[n].meta.changes) continue;
        try {
          const { id } = await discord(env, 'POST', `/channels/${ids.liveChannelId}/messages`, liveMessage(g.players, g.startedAt));
          posted.push(env.DB.prepare('UPDATE live_games SET message_id = ? WHERE id = ?').bind(id, g.id));
        } catch (e) {
          console.error(e.message);
        }
      }
      if (posted.length) await env.DB.batch(posted);
    }

    const members = new Map(all.map((m) => [m.discord_id, m]));
    const streaks = new Map(saved.map((s) => [s.discord_id, s]));
    const boosts = new Map(boosted.map((b) => [b.discord_id, b.games]));
    const alerts = [], retry = [];
    let results = 0;
    for (const game of open.filter((g) => !seen.has(g.id)).slice(0, RESULT_LOOKUPS)) {
      if (results === RESULTS) break;
      try {
        const match = await getMatch(env, game.id);
        if (match) {
          results++;
          alerts.push(...await finish(env, game, match, members, streaks, boosts, lossMessages, refreshMember));
        } else if (game.started_at < now - GIVE_UP) {
          results++;
          await markDone(env, game);
          await removeLive(env, game);
        } else retry.push(env.DB.prepare('UPDATE live_games SET tried_at = ? WHERE id = ?').bind(now, game.id));
      } catch (e) {
        console.error(e.message);
        if (e.service === 'Riot' && [401, 403, 429].includes(e.status)) break;
      }
    }
    if (retry.length) await env.DB.batch(retry);
    return alerts;
  }

  // Takes a member off any live post right away, and removes the post if nobody is left.
  async function leave(env, discordId) {
    const { results } = await env.DB.prepare('SELECT * FROM live_games WHERE done = 0').all();
    for (const game of results) {
      const players = JSON.parse(game.players);
      const left = players.filter((p) => p.id !== discordId);
      if (left.length === players.length) continue;
      if (!left.length) {
        await markDone(env, game);
        await removeLive(env, game);
      } else if (game.message_id) {
        await discord(env, 'PATCH', `/channels/${ids.liveChannelId}/messages/${game.message_id}`,
          liveMessage(left, game.started_at)).catch((e) => console.error(e.message));
      }
    }
  }

  return { track, leave, liveMessage, resultMessage };
}
