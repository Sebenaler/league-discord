import { discord, getAccount, getSoloRank } from './api.js';
import { noteFives } from './fives.js';
import { shownAwards } from './awards.js';
import { passCard, rankCard } from './cards.js';
import { saveDay } from './history.js';
import { notePass, passedBy } from './passes.js';
import { leaderboardMessage, title, titleNames } from './ranks.js';
import { rankNews, score } from './reports.js';

// The free plan allows 50 outgoing calls per run. A member needs at most 4.
const PER_RUN = 10;
// Riot can update a rank a few minutes after the game ends.
const RANK_DELAY = 10 * 60_000;

export function createMembers(ids) {
  const rankRoleIds = Object.values(ids.rankRoles);
  const shopRoleIds = ids.shop.map((s) => s.id);

  // Gives the member exactly one rank role, or none if tier is undefined.
  // Returns their profile picture.
  async function syncRole(env, discordId, tier) {
    const path = `/guilds/${ids.guildId}/members/${discordId}`;
    const { roles, avatar, user } = await discord(env, 'GET', path);
    const picture = avatar ? `https://cdn.discordapp.com/guilds/${ids.guildId}/users/${discordId}/avatars/${avatar}.png?size=128`
      : user?.avatar ? `https://cdn.discordapp.com/avatars/${discordId}/${user.avatar}.png?size=128` : null;
    const wanted = tier === undefined ? [] : [ids.rankRoles[title(tier)]];
    const next = [...roles.filter((r) => !rankRoleIds.includes(r)), ...wanted];
    if (next.length === roles.length && next.every((r) => roles.includes(r))) return picture;
    await discord(env, 'PATCH', path, { roles: next });
    return picture;
  }

  async function removeRoles(env, discordId, unwanted) {
    const path = `/guilds/${ids.guildId}/members/${discordId}`;
    const { roles } = await discord(env, 'GET', path);
    const next = roles.filter((r) => !unwanted.includes(r));
    if (next.length < roles.length) await discord(env, 'PATCH', path, { roles: next });
  }

  // Deletes everything stored about a member's League account.
  const forget = (env, discordId) => env.DB.batch([
    env.DB.prepare('DELETE FROM loss_messages WHERE riot_id IN (SELECT riot_id FROM members WHERE discord_id = ?)').bind(discordId),
    env.DB.prepare('DELETE FROM passes WHERE ?1 IN (passer, passed)').bind(discordId),
    ...['members', 'pending', 'week_start', 'hide_live', 'streaks', 'due', 'games', 'awards', 'rank_days', 'games_5s', 'fives'].map((table) => env.DB
      .prepare(`DELETE FROM ${table} WHERE discord_id = ?`).bind(discordId)),
  ]);

  // Deletes what is left: gold, guesses, shop roles and parties. The roles go first, because
  // a new wallet starts with gold and could otherwise be used to buy them all.
  // Guesses go together with the wallet, so replaying today's puzzle never adds to old gold.
  async function forgetExtras(env, discordId) {
    await removeRoles(env, discordId, shopRoleIds);
    await env.DB.batch([
      ...['wallets', 'titles', 'boosts', 'guesses'].map((table) => env.DB
        .prepare(`DELETE FROM ${table} WHERE discord_id = ?`).bind(discordId)),
      env.DB.prepare('DELETE FROM parties WHERE host = ?').bind(discordId),
      env.DB.prepare(`UPDATE parties SET players = (SELECT json_group_array(value) FROM json_each(players) WHERE value != ?1)
        WHERE EXISTS (SELECT 1 FROM json_each(players) WHERE value = ?1)`).bind(discordId),
    ]);
  }

  async function postLeaderboard(env) {
    const [{ results: members }, { results: starts }, { results: worn }, { results: awards }] = await env.DB.batch([
      env.DB.prepare('SELECT * FROM members'),
      env.DB.prepare('SELECT * FROM week_start WHERE score IS NOT NULL'),
      env.DB.prepare('SELECT * FROM titles WHERE worn = 1'),
      shownAwards(env),
    ]);
    const start = new Map(starts.map((w) => [w.discord_id, w.score]));
    const gains = new Map(members.filter((m) => m.tier && start.has(m.discord_id))
      .map((m) => [m.discord_id, score(m) - start.get(m.discord_id)]));
    await discord(env, 'PATCH',
      `/channels/${ids.leaderboardChannelId}/messages/${ids.leaderboardMessageId}`,
      leaderboardMessage(members, { crests: ids.crests, gains, titles: titleNames(ids, worn, awards) }));
  }

  // others: members who do not hide their results, for noticing who was passed.
  // Returns { rank, alerts }, or null if there is nothing to report.
  async function refreshMember(env, m, others) {
    let rank;
    try {
      rank = await getSoloRank(env, m.puuid);
    } catch (e) {
      // Riot encrypts player IDs per API key, so a new key makes old ones invalid.
      if (e.service !== 'Riot' || e.status !== 400) throw e;
      const [name, tag] = m.riot_id.split('#');
      const { puuid } = await getAccount(env, name, tag);
      await env.DB.prepare('UPDATE members SET puuid = ? WHERE discord_id = ?').bind(puuid, m.discord_id).run();
      return null;
    }
    let { avatar } = m;
    try {
      avatar = await syncRole(env, m.discord_id, rank.tier);
    } catch (e) {
      if (e.service === 'Discord' && e.status === 404) {
        await forget(env, m.discord_id); // left the server
        return null;
      }
      console.error(e.message); // still save the rank
    }
    // Two refreshes can overlap. Only the one that sees the old numbers notes the new
    // games for results.js, and only the one that sees the old rank announces the change.
    const news = rankNews(m, rank);
    const played = rank.wins + rank.losses > m.wins + m.losses;
    const passed = others.some((o) => o.discord_id === m.discord_id) ? passedBy(m, rank, others) : [];
    const saved = await env.DB.batch([
      ...passed.map((o) => notePass(env, m, o)),
      noteFives(env, m, rank.fives),
      ...(played ? [env.DB.prepare(`INSERT INTO due (discord_id, games, score, since)
        SELECT discord_id, wins + losses, ?, ? FROM members WHERE discord_id = ? AND puuid = ? AND wins = ? AND losses = ?
          AND discord_id NOT IN (SELECT discord_id FROM hide_live)
        ON CONFLICT (discord_id) DO UPDATE SET tries = 0`)
        .bind(score(m), m.checked_at - RANK_DELAY, m.discord_id, m.puuid, m.wins, m.losses)] : []),
      env.DB.prepare(`UPDATE members SET tier=?, division=?, lp=?, wins=?, losses=?, avatar=?, high=?, dropped=?
        WHERE discord_id=? AND puuid=? AND tier IS ? AND division IS ?`)
        .bind(rank.tier, rank.division, rank.lp, rank.wins, rank.losses, avatar, news.high, news.dropped, m.discord_id, m.puuid, m.tier, m.division),
      saveDay(env, m),
    ]);
    const { meta } = saved.at(-2); // the members update
    const told = passed.filter((_, n) => saved[n].meta.changes);
    return { rank, alerts: [
      ...(meta.changes && news.alert ? [rankCard(news.alert, ids.crests)] : []),
      ...(told.length ? [passCard(m.discord_id, told, rank, score(rank) - score(told[0]), avatar)] : []),
    ] };
  }

  // Updates the members who have waited longest. Returns any rank alerts.
  async function refresh(env, note) {
    const { results: everyone } = await env.DB.prepare(`SELECT *, discord_id IN (SELECT discord_id FROM hide_live) AS hidden
      FROM members ORDER BY checked_at`).all();
    const results = everyone.slice(0, PER_RUN);
    let others = everyone.filter((m) => !m.hidden);
    if (results.length) {
      // Marked first, so one broken account cannot block the queue.
      await env.DB.batch(results.map((m) => env.DB
        .prepare('UPDATE members SET checked_at = ? WHERE discord_id = ?').bind(Date.now(), m.discord_id)));
    }
    const news = [];
    for (const m of results) {
      try {
        const fresh = await refreshMember(env, m, others);
        if (fresh) news.push(...fresh.alerts);
        // The next ones are compared with the new rank, or with nobody if this member has left.
        others = others.flatMap((o) => (o.discord_id !== m.discord_id ? [o] : fresh ? [{ ...o, ...fresh.rank }] : []));
        note.ok();
      } catch (e) {
        note.fail(e);
        console.error(e.message);
        if ([401, 403, 429].includes(e.status) && e.service === 'Riot') break; // bad key or rate limit
      }
    }
    await postLeaderboard(env);
    return news;
  }

  return { syncRole, forget, forgetExtras, postLeaderboard, refreshMember, refresh };
}
