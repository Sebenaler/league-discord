// Fake Discord and Riot APIs, a real SQLite database and the helpers every test file shares.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createApp } from '../src/app.js';
import { TIERS, title } from '../src/ranks.js';

// All the text in a message made of cards.
export const words = (m) => [m.content, ...(m.components ?? []).map(words)].filter(Boolean).join('\n');

const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const hex = (b) => Buffer.from(b).toString('hex');
export const ids = {
  guildId: 'g', appId: 'app', publicKey: hex(await crypto.subtle.exportKey('raw', keys.publicKey)),
  leaderboardChannelId: 'c', leaderboardMessageId: 'm', ddragon: '1.1.1',
  rankRoles: Object.fromEntries([...TIERS.map(title), 'Unranked'].map((n) => [n, `role-${n}`])),
};
Object.assign(ids, { chatChannelId: 'chat', lfgChannelId: 'lfg', queuePingId: 'ping', staffChannelId: 'staff', ownerId: 'owner', resultsChannelId: 'results', crests: { GOLD: '<:g:1>' }, shop: [{ id: 'silly', name: 'Silly', price: 300 }, { id: 'fancy', name: 'Hardstuck and Proud', price: 200 }] });
export const champions = [{ key: 103, id: 'Ahri', name: 'Ahri', title: 'x', tags: ['Mage'] }];
export const builds = JSON.parse(readFileSync(new URL('../src/builds.json', import.meta.url), 'utf8'));
export const app = createApp(ids, champions, builds);

export function world() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const w = { db, icon: 9999, rankStatus: 200, tier: 'GOLD', roles: { u1: ['mod'], u2: [] }, replies: [], replyFails: 0, chat: [], staff: [], channels: ['c', 'chat', 'lfg', 'staff', 'results'], results: [], matches: {}, record: [6, 4], lp: 50, followUps: [], asked: [], board: null, calls: 0 };
  const statement = (sql, args = []) => ({
    bind: (...a) => statement(sql, a),
    run: async () => (w.calls++, { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    all: async () => (w.calls++, { results: db.prepare(sql).all(...args) }),
    first: async () => (w.calls++, db.prepare(sql).get(...args) ?? null),
    raw: () => (/^\s*SELECT/i.test(sql) ? { results: db.prepare(sql).all(...args) } : { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  w.env = { DB: { prepare: (s) => statement(s), batch: async (l) => {
    w.calls++;
    db.exec('BEGIN');
    try { const out = l.map((s) => s.raw()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
  } } };
  globalThis.fetch = async (url, init = {}) => {
    w.calls++;
    const u = new URL(url);
    const body = init.body && JSON.parse(init.body);
    if (u.hostname === 'site.test') {
      (w.site ??= []).push([init.method, u.pathname, init.headers.Authorization]);
      return new Response(null, { status: w.siteStatus ?? 204 });
    }
    if (u.pathname.includes('/accounts/')) return Response.json({ puuid: 'p-new', gameName: 'Faker', tagLine: 'NA1' });
    if (u.pathname.includes('/summoners/')) return Response.json({ profileIconId: w.icon });
    if (u.pathname.includes('/entries/')) {
      if (w.rankStatus !== 200) return new Response('', { status: w.rankStatus });
      return Response.json([{ queueType: 'RANKED_SOLO_5x5', tier: w.tier, rank: w.division ?? 'II', leaguePoints: w.lp, wins: w.record[0], losses: w.record[1] },
        ...(w.fives ? [{ queueType: 'RANKED_PREMADE_5x5', wins: w.fives, losses: 0 }] : [])]);
    }
    if (u.pathname.endsWith('/ids')) {
      const puuid = u.pathname.split('/').at(-2);
      const queue = Number(u.searchParams.get('queue')), from = Number(u.searchParams.get('startTime')) * 1000;
      if (queue === 420) w.asked.push(puuid); else (w.askedFives ??= []).push({ puuid, from });
      return Response.json(Object.keys(w.matches).filter((id) => (w.matches[id].info.queueId ?? 420) === queue && w.matches[id].info.participants.some((p) => p.puuid === puuid)).reverse().slice(0, 5));
    }
    if (u.pathname.endsWith('/guilds/g')) return w.guild ? Response.json(w.guild) : new Response('', { status: 500 });
    if (u.pathname.endsWith('/guilds/g/channels')) return Response.json(w.channels.map((id) => ({ id })));
    if (u.pathname.includes('/spectator/')) {
      const puuid = u.pathname.split('/').at(-1);
      w.asked.push(puuid);
      if (w.liveStatus?.[puuid]) return new Response('', { status: w.liveStatus[puuid] });
      const g = w.live?.find((x) => x.participants.some((p) => p.puuid === puuid));
      return g ? Response.json(g) : new Response('', { status: 404 });
    }
    if (u.pathname.includes('/match/v5/')) {
      const g = w.matches[u.pathname.split('/').at(-1)];
      return g ? Response.json(g) : new Response('', { status: 404 });
    }
    if (u.pathname.endsWith('/channels/results/messages')) { w.results.push(body); return Response.json({}); }
    if (u.pathname.includes('/webhooks/')) {
      if (w.replyFails-- > 0) return new Response('{}', { status: 404 });
      if (init.method === 'POST') { w.followUps.push(body); return Response.json({}); }
      w.replies.push(body); return Response.json({});
    }
    if (u.pathname.endsWith('/channels/staff/messages')) {
      if (w.staffFails) return new Response('', { status: 500 });
      w.staff.push(body); return Response.json({});
    }
    if (u.pathname.endsWith('/channels/chat/messages')) {
      if (w.chatFails) return new Response('', { status: 500 });
      w.chat.push(body); return Response.json({});
    }
    if (u.pathname.includes('/messages/')) { w.board = body; return Response.json({}); }
    const user = u.pathname.split('/').at(-1);
    if (!w.roles[user]) return new Response('', { status: 404 });
    if (init.method === 'PATCH') w.roles[user] = body.roles;
    return Response.json({ roles: w.roles[user] });
  };
  w.send = async (payload, tamper = '', at = Math.floor(Date.now() / 1000)) => {
    const body = JSON.stringify(payload);
    const sig = await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(`${at}${body}`));
    const waits = [];
    const res = await app.fetch(new Request('https://x', { method: 'POST', body: body + tamper,
      headers: { 'X-Signature-Ed25519': hex(sig), 'X-Signature-Timestamp': String(at) } }), w.env, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    return res;
  };
  const base = (user) => ({ guild_id: 'g', token: 't', member: { user: { id: user } } });
  w.link = (user, id = 'Faker#NA1') => w.send({ ...base(user), type: 2, data: { name: 'link', options: [{ value: id }] } });
  w.verify = (user) => w.send({ ...base(user), type: 3, data: { custom_id: 'link:verify' } });
  w.unlink = (user, everything) => w.send({ ...base(user), type: 2, data: { name: 'unlink',
    ...(everything && { options: [{ name: 'everything', value: true }] }) } });
  let n = 0;
  const act = async (user, x, staff) => (await (await w.send({ id: `i${++n}`, channel_id: 'lfg', guild_id: 'g', token: 't',
    member: { user: { id: user }, roles: [], permissions: staff ? '8192' : '0' }, ...x })).json());
  w.cmd = (user, name, options = {}) => act(user, { type: 2, data: { name, options: Object.entries(options).map(([k, value]) => ({ name: k, value })) } });
  w.click = (user, custom_id, staff, values) => act(user, { type: 3, data: { custom_id, values } }, staff);
  w.gold = (user) => db.prepare('SELECT gold FROM wallets WHERE discord_id = ?').get(user)?.gold;
  w.privacy = (user, value) => w.send({ ...base(user), type: 2, data: { name: 'privacy', options: [{ name: 'results', value }] } });
  w.member = () => db.prepare('SELECT * FROM members').get();
  return w;
}

export const add = (w, id, tier = null) => w.db.prepare("INSERT INTO members (discord_id, puuid, riot_id, tier, division, lp, wins, losses) VALUES (?, ?, 'Faker#NA1', ?, 'I', 1, 1, 1)").run(id, `p-${id}`, tier);

export const match = (puuids, extra = {}) => ({ info: { gameDuration: 1805, gameEndTimestamp: Date.now(), participants: puuids.map((puuid) => ({ puuid,
  teamId: 100, win: true, kills: 5, deaths: 1, assists: 9, championId: 103, totalMinionsKilled: 180, neutralMinionsKilled: 2, visionScore: 20, pentaKills: 0, ...extra })) } });
export const five = (w) => app.scheduled({ cron: '*/5 * * * *' }, w.env);
export const report = (w) => app.scheduled({ cron: '2-59/5 * * * *' }, w.env);
export const round = async (w) => { await five(w); await report(w); };
// A linked member whose saved rank matches what Riot returns.
export const player = (w, id) => {
  add(w, id, 'GOLD');
  w.roles[id] ??= [];
  w.db.prepare("UPDATE members SET division = 'II', lp = ?, wins = ?, losses = ? WHERE discord_id = ?").run(w.lp, ...w.record, id);
};
// Finishes a game that everyone given played in, and moves the totals Riot returns.
export const finishGame = (w, id, who, extra = {}) => {
  w.matches[`NA1_${id}`] = match(who.map((x) => `p-${x}`), extra);
  if (!extra.gameEndedInEarlySurrender) w.record = extra.win === false ? [w.record[0], w.record[1] + 1] : [w.record[0] + 1, w.record[1]];
};

// Every table that still mentions a member, so a table added later is covered too.
export const tablesWith = (w, id) => w.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  .map((t) => t.name).filter((name) => JSON.stringify(w.db.prepare(`SELECT * FROM ${name}`).all()).includes(id));

export const runs = async (count, run) => { for (let n = 0; n < count; n++) await run().catch(() => {}); };

export const setGold = (w, user, gold) => w.db.prepare('INSERT OR REPLACE INTO wallets (discord_id, gold) VALUES (?, ?)').run(user, gold);
export const lastReply = (w) => w.replies.at(-1).content;

// Puts a finished game straight into the database. Change any column with extra.
export const saveGame = (w, id, who, extra = {}, table = 'games') => {
  const row = { match_id: `NA1_${id}`, discord_id: who, ended_at: Date.now(), seconds: 1805, win: 1, champion: 103,
    kills: 5, deaths: 1, assists: 9, cs: 182, vision: 20, pentas: 0, team: 100, lp: 20, ...extra };
  const columns = Object.keys(row);
  w.db.prepare(`INSERT INTO ${table} (${columns}) VALUES (${columns.map(() => '?')})`).run(...Object.values(row));
};
