// A read-only API for the website. Only the website's server has the key, so browsers never call this.
//   GET /api/players        everyone on the leaderboard, in no particular order
//   GET /api/players/<id>   one of them by Discord ID, with recent games and rank history
//   GET /api/games/<id>     one match by Riot's match ID, with the members who played in it
//   GET /api/live           games being played right now, with everyone in them
//   GET /api/duos           every pair who have shared a game, as teammates or opponents
//   GET /api/duos/<a>/<b>   one pair, with their best champions together and recent shared games
//   GET /api/staff/<id>     whether someone may moderate the server right now, by Discord ID
import { createLive } from './live.js';
import { APEX, TIERS } from './ranks.js';
import { score } from './reports.js';
import { isStaffNow } from './staff.js';

const RECENT = 20, BEST = 5;

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const sha256 = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).join();

// Comparing hashes keeps the response time from hinting at how much of a guess was right.
// Without a key in the Worker's secrets, nobody gets in.
async function hasKey(request, env) {
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  return Boolean(env.STATS_KEY && given) && await sha256(given) === await sha256(env.STATS_KEY);
}

// Works for a row of members or rank_days. Riot gives Master and above a division, but it means nothing.
const rank = (r) => (r.tier
  ? { tier: r.tier, ...(TIERS.indexOf(r.tier) >= APEX && { division: r.division }), lp: r.lp } : null);

// Lists each field, so a column added to the database later is not shared by accident.
const player = (m) => ({
  id: m.discord_id, name: m.riot_id, avatar: m.avatar, rank: rank(m), wins: m.wins, losses: m.losses,
  weekLp: m.tier && m.week_score !== null ? score(m) - m.week_score : null,
});

const MEMBERS = `SELECT m.*, w.score AS week_score, m.discord_id IN (SELECT discord_id FROM hide_live) AS hidden
  FROM members m LEFT JOIN week_start w ON w.discord_id = m.discord_id`;

// Joining games to itself gives one row for each pair in the same match, a beside b.
// It reads only shown_games, so a pair with a hidden member never appears.
const SHARED = 'FROM shown_games a JOIN shown_games b ON b.match_id = a.match_id';
// Wins are a's. As teammates that is also b's, and as opponents b won the rest.
const TOTALS = `a.discord_id AS one, b.discord_id AS two,
  sum(a.team = b.team) AS together, sum(a.team = b.team AND a.win) AS together_wins,
  sum(a.team != b.team) AS against, sum(a.team != b.team AND a.win) AS against_wins`;

// Both kinds of saved game. Duos use only Solo/Duo, and so does everything in Discord except match results.
const ALL_GAMES = `(SELECT *, 'Ranked Solo/Duo' AS queue FROM shown_games UNION ALL SELECT *, 'Ranked 5s' FROM shown_games_5s)`;

const person = (m) => ({ id: m.discord_id, name: m.riot_id, avatar: m.avatar });
const totals = (p) => ({
  together: { games: p?.together ?? 0, wins: p?.together_wins ?? 0 },
  against: { games: p?.against ?? 0, wins: p?.against_wins ?? 0 },
});

export function createStats(ids, champions) {
  const byKey = new Map(champions.map((c) => [c.key, {
    name: c.name, image: `https://ddragon.leagueoflegends.com/cdn/${ids.ddragon}/img/champion/${c.id}.png` }]));

  const champion = (key) => byKey.get(key) ?? null; // null: released since the bot's list was made
  const live = createLive(champion, (m) => ({ ...person(m), rank: rank(m) }));
  const match = (g) => ({ id: g.match_id, endedAt: g.ended_at, seconds: g.seconds });
  const line = (g) => ({
    win: g.win === 1, champion: champion(g.champion),
    kills: g.kills, deaths: g.deaths, assists: g.assists, cs: g.cs, vision: g.vision, pentas: g.pentas, lp: g.lp,
  });

  async function onePlayer(env, id) {
    const about = (sql) => env.DB.prepare(sql).bind(id);
    const [[m], games, days] = (await env.DB.batch([
      about(`${MEMBERS} WHERE m.discord_id = ?`),
      about(`SELECT * FROM ${ALL_GAMES} WHERE discord_id = ? ORDER BY ended_at DESC, match_id DESC LIMIT ${RECENT}`),
      about('SELECT * FROM shown_rank_days WHERE discord_id = ? ORDER BY day'),
    ])).map((r) => r.results);
    return m && {
      ...player(m), hidden: m.hidden === 1, games: games.map((g) => ({ ...match(g), queue: g.queue, ...line(g) })),
      // score: one number for the whole ladder, for charts.
      history: days.map((d) => ({ day: d.day, rank: rank(d), score: score(d), wins: d.wins, losses: d.losses })),
    };
  }

  // Null if nobody in it may be shown, which looks the same as a match that was never saved.
  async function oneGame(env, id) {
    const { results } = await env.DB.prepare(`SELECT g.*, m.riot_id, m.avatar FROM ${ALL_GAMES} g
      JOIN members m ON m.discord_id = g.discord_id WHERE g.match_id = ? ORDER BY g.team, g.discord_id`).bind(id).all();
    return results.length ? { ...match(results[0]), queue: results[0].queue,
      players: results.map((g) => ({ ...person(g), side: g.team === 100 ? 'blue' : 'red', ...line(g) })) } : null;
  }

  async function allDuos(env) {
    const [members, pairs] = (await env.DB.batch([
      env.DB.prepare('SELECT * FROM members'),
      // Comparing the IDs counts each pair once.
      env.DB.prepare(`SELECT ${TOTALS} ${SHARED} AND a.discord_id < b.discord_id GROUP BY one, two`),
    ])).map((r) => r.results);
    const byId = new Map(members.map((m) => [m.discord_id, person(m)]));
    return { duos: pairs.map((p) => ({ players: [byId.get(p.one), byId.get(p.two)], ...totals(p) })) };
  }

  // Everything is in the order asked for: a first, then b.
  async function oneDuo(env, a, b) {
    const about = (sql) => env.DB.prepare(sql).bind(a, b);
    const pair = `${SHARED} WHERE a.discord_id = ?1 AND b.discord_id = ?2`;
    const [members, [sums], best, games] = (await env.DB.batch([
      about(`${MEMBERS} WHERE m.discord_id IN (?1, ?2)`),
      about(`SELECT ${TOTALS} ${pair} GROUP BY one, two`),
      about(`SELECT a.champion AS mine, b.champion AS theirs, count(*) AS games, sum(a.win) AS wins
        ${pair} AND a.team = b.team GROUP BY mine, theirs
        ORDER BY wins DESC, games, max(a.ended_at) DESC LIMIT ${BEST}`),
      // Two rows for each match, one per player.
      about(`SELECT * FROM shown_games WHERE discord_id IN (?1, ?2) AND match_id IN (
        SELECT a.match_id ${pair} ORDER BY a.ended_at DESC, a.match_id DESC LIMIT ${RECENT})
        ORDER BY ended_at DESC, match_id DESC`),
    ])).map((r) => r.results);
    const players = [a, b].map((id) => members.find((m) => m.discord_id === id));
    if (a === b || players.includes(undefined)) return null;
    const theirs = new Map(games.filter((g) => g.discord_id === b).map((g) => [g.match_id, g]));
    return {
      players: players.map((m) => ({ ...person(m), hidden: m.hidden === 1 })),
      ...totals(sums),
      best: best.map((c) => ({ champions: [champion(c.mine), champion(c.theirs)], games: c.games, wins: c.wins })),
      games: games.filter((g) => g.discord_id === a).map((g) => {
        const other = theirs.get(g.match_id);
        return { ...match(g), together: g.team === other.team, lines: [line(g), line(other)] };
      }),
    };
  }

  return async function stats(request, env) {
    if (!await hasKey(request, env)) return reply(401, { error: 'Wrong or missing key' });
    if (request.method !== 'GET') return reply(405, { error: 'Only GET is allowed' });
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/api/players') {
        const { results } = await env.DB.prepare(MEMBERS).all();
        return reply(200, { players: results.map(player) });
      }
      if (pathname === '/api/duos') return reply(200, await allDuos(env));
      if (pathname === '/api/live') return reply(200, await live(env));
      const userId = /^\/api\/staff\/(\w+)$/.exec(pathname)?.[1];
      if (userId) return reply(200, { staff: await isStaffNow(env, ids.guildId, userId) });
      const id = /^\/api\/players\/(\w+)$/.exec(pathname)?.[1];
      const gameId = /^\/api\/games\/(\w+)$/.exec(pathname)?.[1];
      const [, a, b] = /^\/api\/duos\/(\w+)\/(\w+)$/.exec(pathname) ?? [];
      const found = id ? await onePlayer(env, id) : gameId ? await oneGame(env, gameId) : a && await oneDuo(env, a, b);
      return found ? reply(200, found) : reply(404, { error: 'Not found' });
    } catch (e) {
      console.error(e);
      return reply(500, { error: 'Something went wrong' });
    }
  };
}
