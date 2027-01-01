// A read-only API for the website. Only the website's server has the key, so browsers never call this.
//   GET /api/players        everyone on the leaderboard, in no particular order
//   GET /api/players/<id>   one of them by Discord ID, with recent games and rank history
import { APEX, TIERS } from './ranks.js';
import { score } from './reports.js';

const RECENT = 20;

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

export function createStats(ids, champions) {
  const byKey = new Map(champions.map((c) => [c.key, {
    name: c.name, image: `https://ddragon.leagueoflegends.com/cdn/${ids.ddragon}/img/champion/${c.id}.png` }]));

  const game = (g) => ({
    id: g.match_id, endedAt: g.ended_at, seconds: g.seconds, win: g.win === 1,
    champion: byKey.get(g.champion) ?? null, // null: released since the bot's list was made
    kills: g.kills, deaths: g.deaths, assists: g.assists, cs: g.cs, vision: g.vision, pentas: g.pentas, lp: g.lp,
  });

  async function onePlayer(env, id) {
    const about = (sql) => env.DB.prepare(sql).bind(id);
    const [[m], games, days] = (await env.DB.batch([
      about(`${MEMBERS} WHERE m.discord_id = ?`),
      about(`SELECT * FROM shown_games WHERE discord_id = ? ORDER BY ended_at DESC, match_id DESC LIMIT ${RECENT}`),
      about('SELECT * FROM shown_rank_days WHERE discord_id = ? ORDER BY day'),
    ])).map((r) => r.results);
    return m && {
      ...player(m), hidden: m.hidden === 1, games: games.map(game),
      // score: one number for the whole ladder, for charts.
      history: days.map((d) => ({ day: d.day, rank: rank(d), score: score(d), wins: d.wins, losses: d.losses })),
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
      const id = /^\/api\/players\/(\w+)$/.exec(pathname)?.[1];
      const found = id && await onePlayer(env, id);
      return found ? reply(200, found) : reply(404, { error: 'Not found' });
    } catch (e) {
      console.error(e);
      return reply(500, { error: 'Something went wrong' });
    }
  };
}
