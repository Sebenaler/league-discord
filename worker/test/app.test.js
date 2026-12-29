import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { nextStreak, streakAlert } from '../src/streaks.js';
import { rankAlert, score } from '../src/reports.js';
import { leaderboardMessage, TIERS, title } from '../src/ranks.js';

const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const hex = (b) => Buffer.from(b).toString('hex');
const ids = {
  guildId: 'g', appId: 'app', publicKey: hex(await crypto.subtle.exportKey('raw', keys.publicKey)),
  leaderboardChannelId: 'c', leaderboardMessageId: 'm', ddragon: '1.1.1',
  rankRoles: Object.fromEntries([...TIERS.map(title), 'Unranked'].map((n) => [n, `role-${n}`])),
};
Object.assign(ids, { chatChannelId: 'chat', lfgChannelId: 'lfg', queuePingId: 'ping', staffChannelId: 'staff', ownerId: 'owner', liveChannelId: 'live', resultsChannelId: 'results', crests: { GOLD: '<:g:1>' }, shop: [{ id: 'silly', name: 'Silly', price: 300 }, { id: 'fancy', name: 'Hardstuck and Proud', price: 200 }] });
const champions = [{ key: 103, id: 'Ahri', name: 'Ahri', title: 'x', tags: ['Mage'] }];
const app = createApp(ids, champions);

function world() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const w = { db, icon: 9999, rankStatus: 200, tier: 'GOLD', roles: { u1: ['mod'], u2: [] }, replies: [], replyFails: 0, chat: [], staff: [], liveStatus: 404, live: [], results: [], games: {}, matches: {}, record: [6, 4], lp: 50, followUps: [], board: null, calls: 0 };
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
    if (u.pathname.includes('/accounts/')) return Response.json({ puuid: 'p-new', gameName: 'Faker', tagLine: 'NA1' });
    if (u.pathname.includes('/summoners/')) return Response.json({ profileIconId: w.icon });
    if (u.pathname.includes('/entries/')) {
      if (w.rankStatus !== 200) return new Response('', { status: w.rankStatus });
      return Response.json([{ queueType: 'RANKED_SOLO_5x5', tier: w.tier, rank: 'II', leaguePoints: w.lp, wins: w.record[0], losses: w.record[1] }]);
    }
    if (u.pathname.includes('/active-games/')) {
      const g = w.games[u.pathname.split('/').at(-1)];
      return g ? Response.json(g) : new Response('', { status: w.liveStatus });
    }
    if (u.pathname.includes('/match/v5/')) {
      const g = w.matches[u.pathname.split('/').at(-1)];
      return g ? Response.json(g) : new Response('', { status: 404 });
    }
    if (u.pathname.endsWith('/channels/live/messages')) { w.live.push(body); return Response.json({ id: `m${w.live.length}` }); }
    if (u.pathname.includes('/channels/live/messages/')) {
      if (init.method === 'PATCH') { w.edited = body; return Response.json({}); }
      w.deleted = (w.deleted ?? 0) + 1; return new Response(null, { status: 204 }); }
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
  w.privacy = (user, value) => w.send({ ...base(user), type: 2, data: { name: 'privacy', options: [{ name: 'live_games', value }] } });
  w.member = () => db.prepare('SELECT * FROM members').get();
  return w;
}

test('answers a signed ping and rejects a forged one', async () => {
  const w = world();
  assert.deepEqual(await (await w.send({ type: 1 })).json(), { type: 1 });
  assert.equal((await w.send({ type: 1 }, ' ')).status, 401);
  assert.equal((await w.send({ type: 1 }, '', 1)).status, 401); // replayed much later
});

test('linking needs the right icon, then sets role and board; unlink clears them', async () => {
  const w = world();
  await w.link('u1');
  await w.verify('u1');
  assert.match(w.replies.at(-1).content, /not changed/);
  assert.equal(w.member(), undefined);
  w.icon = w.db.prepare('SELECT icon FROM pending').get().icon;
  await w.verify('u1');
  assert.deepEqual(w.roles.u1, ['mod', 'role-Gold']);
  assert.match(JSON.stringify(w.board), /<:g:1> \*\*Gold II, 50 LP\*\*.*60% · 6W 4L/);
  await w.unlink('u1');
  assert.deepEqual(w.roles.u1, ['mod']);
  assert.equal(w.member(), undefined);
});

test('proving ownership moves an account from another member', async () => {
  const w = world();
  for (const u of ['u1', 'u2']) {
    w.icon = 9999;
    await w.link(u);
    w.icon = w.db.prepare('SELECT icon FROM pending').get().icon;
    await w.verify(u);
  }
  assert.equal(w.member().discord_id, 'u2');
  assert.deepEqual(w.roles.u1, ['mod']);
});

test('repeated link requests do not reach Riot', async () => {
  const w = world();
  await w.link('u1');
  await w.link('u1');
  assert.match(w.replies.at(-1).content, /Wait/);
});

test('a reply that fails once is sent again', async () => {
  const w = world();
  w.replyFails = 1;
  await w.link('u1');
  assert.equal(w.replies.length, 1);
});

test('bad Riot IDs are refused', async () => {
  const w = world();
  await w.link('u1', 'no tag');
  assert.match(w.replies[0].content, /Riot ID/);
});

const add = (w, id, tier = null) => w.db.prepare("INSERT INTO members (discord_id, puuid, riot_id, tier, division, lp, wins, losses) VALUES (?, ?, 'Faker#NA1', ?, 'I', 1, 1, 1)").run(id, `p-${id}`, tier);

test('refresh updates ranks, drops leavers and stays under 50 calls', async () => {
  const w = world();
  for (let i = 0; i < 20; i++) { add(w, `x${i}`); w.roles[`x${i}`] = []; }
  delete w.roles.x3;
  w.db.exec("UPDATE members SET tier = 'SILVER'");
  await app.scheduled({}, w.env);
  assert.deepEqual(w.roles.x0, ['role-Gold']);
  assert.equal(w.db.prepare("SELECT count(*) n FROM members WHERE discord_id='x3'").get().n, 0);
  assert.ok(w.calls <= 50, `used ${w.calls} calls`);
  assert.equal(w.chat.length, 1); // all alerts share one message
  console.log(`calls in a worst-case run: ${w.calls}`);
});

test('an expired key keeps old ranks; a replaced key re-resolves the player', async () => {
  const w = world();
  add(w, 'u1', 'DIAMOND');
  w.rankStatus = 403;
  await app.scheduled({}, w.env);
  assert.equal(w.member().tier, 'DIAMOND');
  w.rankStatus = 400;
  await app.scheduled({}, w.env);
  assert.equal(w.member().puuid, 'p-new');
});

test('board sorts correctly and fits Discord limits', () => {
  const m = (discord_id, tier, division, lp) => ({ discord_id, tier, division, lp, riot_id: 'A_b#NA1', wins: 1, losses: 1 });
  const board = leaderboardMessage([m('low', 'GOLD', 'IV', 99), m('top', 'MASTER', 'I', 10), m('mid', 'GOLD', 'I', 0), m('none', null, null, 0)],
    { gains: new Map([['mid', -12]]), playing: new Set(['top']) });
  const d = JSON.stringify(board);
  assert.deepEqual([...d.matchAll(/<@(\w+)>/g)].map((x) => x[1]), ['top', 'mid', 'low']);
  assert.match(d, /▼12/);
  assert.match(JSON.stringify(leaderboardMessage([])), /Unclaimed/);
  const id = '1'.repeat(19);
  const long = leaderboardMessage(Array.from({ length: 60 }, () => ({ ...m(id, 'GRANDMASTER', 'I', 1000), wins: 1000, losses: 1000 })),
    { crests: { GRANDMASTER: `<:rank_grandmaster:${id}>` }, gains: new Map([[id, 1000]]), playing: new Set([id]), titles: new Map([[id, 'Hardstuck and Proud']]) });
  let total = 0, count = 0;
  const walk = (c) => { count++; total += c.content?.length ?? 0; c.components?.forEach(walk); if (c.accessory) walk(c.accessory); };
  long.components.forEach(walk);
  assert.ok(total <= 4000 && count <= 40, `${total} characters, ${count} components`);
});

test('alerts: promotions and tier drops, but not LP or division drops', () => {
  const m = (tier, division, lp = 0) => ({ discord_id: 'u', tier, division, lp });
  assert.match(rankAlert(m('SILVER', 'I'), m('GOLD', 'IV')), /just hit \*\*Gold IV/);
  assert.match(rankAlert(m('GOLD', 'IV'), m('GOLD', 'III')), /climbed/);
  assert.match(rankAlert(m('GOLD', 'IV'), m('SILVER', 'I')), /dropped/);
  assert.match(rankAlert(m(null, null), m('GOLD', 'IV')), /placements/);
  assert.equal(rankAlert(m('GOLD', 'III'), m('GOLD', 'IV')), null);
  assert.equal(rankAlert(m('GOLD', 'IV', 1), m('GOLD', 'IV', 50)), null);
  assert.equal(rankAlert(m('GOLD', 'IV'), m(null, null)), null);
  assert.equal(score(m('IRON', 'IV', 5)), 5);
  assert.equal(score(m('DIAMOND', 'I', 99)), 2799);
  assert.equal(score(m('MASTER', 'I', 0)), 2800);
});

test('weekly recap reports the change, then starts a new week', async () => {
  const w = world();
  add(w, 'u1', 'GOLD'); add(w, 'u2', 'GOLD');
  w.db.exec("INSERT INTO week_start VALUES ('u1', 1400, 0), ('u2', 1600, 2)");
  await app.scheduled({ cron: '0 18 * * MON' }, w.env);
  const text = JSON.stringify(w.chat[0]);
  assert.match(text, /u1>: \+101 LP/);
  assert.match(text, /u2>: -99 LP/);
  assert.match(text, /u1>: 2 ranked games/);
  await app.scheduled({ cron: '0 18 * * MON' }, w.env);
  assert.equal(w.chat.length, 1);
});

test('lfg: fills once, pings the party, and only the host closes it', async () => {
  const w = world();
  for (const note of ['join discord.gg/abc', 'https://x.co', '[free rp](x)']) {
    assert.match((await w.cmd('a', 'lfg', { mode: 'ARAM', note })).data.content, /links/);
  }
  const made = await w.cmd('a', 'lfg', { mode: 'Ranked Duo', note: 'hi' });
  assert.deepEqual(made.data.allowed_mentions, { roles: ['ping'] });
  const id = made.data.components[0].components[0].custom_id.split(':')[2];
  assert.match((await w.cmd('a', 'lfg', { mode: 'ARAM' })).data.content, /again in/);
  const both = await Promise.all([w.click('b', `lfg:join:${id}`), w.click('c', `lfg:join:${id}`)]);
  assert.deepEqual(both.map((r) => r.type).sort(), [4, 7]);
  assert.equal(w.followUps.length, 1);
  assert.match((await w.click('z', `lfg:close:${id}`)).data.content, /host/);
  assert.equal((await w.click('a', `lfg:close:${id}`)).type, 7);
});

test('gold: daily once, and champ works', async () => {
  const w = world();
  await w.cmd('u', 'daily');
  assert.match((await w.cmd('u', 'daily')).data.content, /already claimed/);
  assert.equal(w.gold('u'), 600);
  assert.match((await w.cmd('u', 'gold')).data.embeds[0].title, /600 gold/);
  assert.match((await w.cmd('u', 'champ', { class: 'Mage' })).data.embeds[0].title, /Ahri/);
});

const game = (id, puuids) => ({ gameId: id, platformId: 'NA1', gameQueueConfigId: 420, gameStartTime: 1,
  participants: puuids.map((puuid) => ({ puuid, championId: 103, teamId: 100 })) });
const match = (puuids, extra = {}) => ({ info: { gameDuration: 1805, gameEndTimestamp: 1, participants: puuids.map((puuid) => ({ puuid,
  win: true, kills: 5, deaths: 1, assists: 9, championId: 103, totalMinionsKilled: 180, neutralMinionsKilled: 2, pentaKills: 0, ...extra })) } });
const minute = (w) => app.scheduled({ cron: '* * * * *' }, w.env);

test('live: a duo is one post, then one result with LP, and the live post goes', async () => {
  const w = world();
  add(w, 'u1', 'GOLD'); add(w, 'u2', 'GOLD');
  w.db.exec("UPDATE members SET division = 'II', lp = 30, wins = 5, losses = 4");
  const both = ['p-u1', 'p-u2'];
  for (const p of both) w.games[p] = game(7, both);
  await minute(w); await minute(w);
  assert.equal(w.live.length, 1);
  assert.match(w.live[0].embeds[0].description, /u1> as \*\*Ahri.*\n.*u2> as/);
  w.db.exec('UPDATE live_games SET started_at = ' + Date.now());
  w.games = {};
  await minute(w);
  assert.equal(w.results.length, 0);
  w.matches.NA1_7 = match(both);
  await minute(w); await minute(w);
  assert.equal(w.results.length, 1);
  assert.equal(w.deleted, 1);
  assert.match(w.results[0].embeds[0].title, /VICTORY/);
  assert.match(w.results[0].embeds[0].description, /5\/1\/9\*\* · 182 CS · \*\*\+20 LP/);
  for (const p of both) w.games[p] = game(7, both); // Riot still lists it briefly
  await minute(w);
  assert.equal(w.live.length, 1);
});

test('live: waits for late LP, ignores other queues, and handles remakes and unlinking', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  w.db.exec("UPDATE members SET division = 'II', lp = 50, wins = 6, losses = 4");
  w.games['p-u1'] = { ...game(1, ['p-u1']), gameQueueConfigId: 450 };
  await minute(w);
  assert.equal(w.live.length, 0);
  w.games['p-u1'] = game(8, ['p-u1']);
  await minute(w);
  w.games = {};
  w.matches.NA1_8 = match(['p-u1'], { win: false });
  await minute(w);
  assert.equal(w.results.length, 0); // LP has not moved yet
  w.record = [6, 5]; w.lp = 31;
  await minute(w);
  assert.match(w.results[0].embeds[0].description, /-19 LP/);
  w.games['p-u1'] = game(9, ['p-u1']);
  await minute(w);
  w.games = {};
  w.matches.NA1_9 = match(['p-u1'], { gameEndedInEarlySurrender: true });
  await minute(w);
  assert.match(w.results[1].embeds[0].title, /Remake/);
  assert.equal(w.gold('u1'), 525); // 500 to start, 25 for the loss, nothing for the remake
  w.games['p-u1'] = game(10, ['p-u1']);
  await minute(w);
  w.db.exec('DELETE FROM members');
  w.matches.NA1_10 = match(['p-u1']);
  await minute(w);
  assert.equal(w.results.length, 2);
  assert.equal(w.db.prepare('SELECT count(*) n FROM live_games WHERE done = 0').get().n, 0);
});

test('live: the busiest minute stays under 50 calls', async () => {
  const w = world();
  for (let n = 0; n < 40; n++) { add(w, `x${n}`, 'SILVER'); w.roles[`x${n}`] = []; }
  for (let n = 0; n < 12; n++) w.games[`p-x${n}`] = game(100 + n, [`p-x${n}`]);
  const ended = w.db.prepare('INSERT INTO live_games (id, players, message_id, started_at) VALUES (?, ?, ?, 1)');
  for (let n = 0; n < 4; n++) {
    const duo = [20 + n * 2, 21 + n * 2];
    ended.run(`NA1_${n}`, JSON.stringify(duo.map((d) => ({ id: `x${d}`, score: 1, games: 1 }))), 'm');
    w.matches[`NA1_${n}`] = match(duo.map((d) => `p-x${d}`));
  }
  w.calls = 0;
  await minute(w);
  assert.equal(w.live.length, 4);
  assert.equal(w.results.length, 2);
  assert.ok(w.calls <= 50, `used ${w.calls} calls`);
  console.log(`calls in the busiest minute: ${w.calls}`);
});

// Every table that still mentions a member, so a table added later is covered too.
const tablesWith = (w, id) => w.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  .map((t) => t.name).filter((name) => JSON.stringify(w.db.prepare(`SELECT * FROM ${name}`).all()).includes(id));

test('unlink removes League data; everything removes the rest', async () => {
  const w = world();
  const me = 'member-one', friend = 'member-two';
  Object.assign(w.roles, { [me]: ['mod', 'silly'], [friend]: [] });
  add(w, me, 'GOLD'); add(w, friend, 'GOLD');
  w.db.prepare('INSERT INTO week_start VALUES (?, 1, 1)').run(me);
  w.db.prepare('INSERT INTO hide_live VALUES (?)').run(me);
  await w.privacy(me, 'show');
  w.db.prepare('INSERT INTO streaks VALUES (?, 2, 1, 1)').run(me);
  await w.cmd(me, 'daily');
  w.db.prepare("INSERT INTO titles VALUES (?, 'silly', 1)").run(me);
  w.db.prepare('INSERT INTO boosts VALUES (?, 5)').run(me);
  await w.cmd(me, 'lfg', { mode: 'ARAM' });
  const theirs = (await w.cmd(friend, 'lfg', { mode: 'ARAM' })).data.components[0].components[0].custom_id;
  await w.click(me, theirs);
  const both = [`p-${me}`, `p-${friend}`];
  for (const p of both) w.games[p] = game(5, both);
  await minute(w);
  w.db.prepare("INSERT INTO live_games (id, players, started_at, done) VALUES ('old', ?, 1, 1)").run(JSON.stringify([{ id: me, score: 1 }]));

  await w.unlink(me);
  assert.deepEqual(tablesWith(w, me).sort(), ['boosts', 'parties', 'titles', 'wallets']);
  assert.deepEqual(w.roles[me], ['mod', 'silly']);
  assert.ok(!JSON.stringify(w.edited).includes(me) && JSON.stringify(w.edited).includes(friend));

  await w.unlink(me, true);
  assert.deepEqual(tablesWith(w, me), []);
  assert.deepEqual(w.roles[me], ['mod']);
  assert.deepEqual(JSON.parse(w.db.prepare('SELECT players FROM parties').get().players), [friend]);
  assert.equal(JSON.parse(w.db.prepare("SELECT players FROM live_games WHERE id = 'NA1_5'").get().players)[0].champ, 103);

  await w.unlink(friend); // the last player, so the live post goes
  assert.equal(w.deleted, 1);
  await w.unlink(friend);
  assert.match(w.replies.at(-1).content, /do not have a linked account/);
});

test('ranked games pay each member once, even when two runs overlap', async () => {
  const w = world();
  add(w, 'u1', 'GOLD'); add(w, 'u2', 'GOLD');
  const both = ['p-u1', 'p-u2'];
  for (const p of both) w.games[p] = game(7, both);
  await minute(w);
  w.games = {};
  w.matches.NA1_7 = match(both);
  await Promise.all([minute(w), minute(w)]);
  await minute(w);
  assert.deepEqual([w.gold('u1'), w.gold('u2')], [575, 575]);
  assert.equal(w.results.length, 1);
  assert.match(w.results[0].embeds[0].description, /\+75 gold/);
});

const five = (w) => app.scheduled({ cron: '*/5 * * * *' }, w.env);
const runs = async (count, run) => { for (let n = 0; n < count; n++) await run().catch(() => {}); };

test('staff hear once that the Riot key is rejected, and once that it works', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  w.liveStatus = w.rankStatus = 403;
  await runs(2, () => minute(w));
  assert.equal(w.staff.length, 0);
  await runs(5, () => minute(w));
  await runs(5, () => five(w));
  assert.equal(w.staff.length, 1);
  assert.match(w.staff[0].content, /rejecting the API key/);
  assert.deepEqual(w.staff[0].allowed_mentions, { users: ['owner'] });
  w.liveStatus = 404; w.rankStatus = 200;
  await runs(3, () => minute(w));
  assert.equal(w.staff.length, 2);
  assert.match(w.staff[1].content, /accepting the API key again/);
  assert.deepEqual(w.staff[1].allowed_mentions, { users: [] });
});

test('an outage is reported, but one bad account is not', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  w.rankStatus = 503;
  await runs(3, () => five(w));
  assert.equal(w.staff.length, 1);
  assert.match(w.staff[0].content, /refresh is not working.*503/);

  const other = world();
  add(other, 'u1', 'GOLD'); add(other, 'u2', 'GOLD');
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => (String(url).includes('/entries/by-puuid/p-u2') ? new Response('', { status: 500 }) : real(url, init));
  await runs(5, () => five(other));
  assert.equal(other.staff.length, 0);
});

test('a timer that goes silent is noticed by the other, and a lost alert is sent again', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  await five(w);
  w.db.exec("UPDATE health SET last_ok = 1 WHERE job = 'refresh'");
  w.staffFails = true;
  await minute(w);
  w.staffFails = false;
  await runs(3, () => minute(w));
  assert.equal(w.staff.length, 1);
  assert.match(w.staff[0].content, /not finished a run in 20 minutes/);
  await five(w);
  assert.match(w.staff[1].content, /working again/);
});

test('hidden members are not checked, posted or marked, and their duo still is', async () => {
  const w = world();
  Object.assign(w.roles, { me: [], duo: [] });
  add(w, 'me', 'GOLD'); add(w, 'duo', 'GOLD');
  const both = ['p-me', 'p-duo'];
  for (const p of both) w.games[p] = game(7, both);
  await minute(w);
  await w.privacy('me', 'hide'); // in the middle of a game
  assert.ok(!JSON.stringify(w.edited).includes('<@me>') && JSON.stringify(w.edited).includes('<@duo>'));
  assert.ok(!/<@me>[^"]*🔴/.test(JSON.stringify(w.board)) && /<@duo>[^"]*🔴/.test(JSON.stringify(w.board)));
  w.games = {};
  w.matches.NA1_7 = match(both);
  await minute(w);
  assert.equal(w.results.length, 1);
  assert.ok(!JSON.stringify(w.results).includes('<@me>'));
  assert.equal(w.gold('me'), undefined);

  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, init) => { asked.push(String(url)); return real(url, init); };
  w.games['p-me'] = game(8, ['p-me']);
  await minute(w);
  assert.ok(asked.some((u) => u.includes('p-duo')) && !asked.some((u) => u.includes('p-me')));
  assert.equal(w.live.length, 1);

  await w.privacy('me', 'show');
  await minute(w);
  assert.equal(w.live.length, 2);
  await w.privacy('me', 'hide'); // alone in the game, so the post goes
  assert.equal(w.deleted, 2);
  await w.unlink('me');
  assert.deepEqual(tablesWith(w, '"me"'), []);
});

test('privacy can be set before linking', async () => {
  const w = world();
  await w.privacy('u1', 'hide');
  await w.link('u1');
  w.icon = w.db.prepare('SELECT icon FROM pending').get().icon;
  await w.verify('u1');
  w.games['p-new'] = game(9, ['p-new']);
  await minute(w);
  assert.equal(w.live.length, 0);
});

test('streaks: counted from totals, including missed games', () => {
  const at = (streak, wins, losses) => ({ streak, wins, losses });
  assert.equal(nextStreak(undefined, true, { wins: 9, losses: 9 }).streak, 1);
  assert.equal(nextStreak(at(2, 5, 5), true, { wins: 6, losses: 5 }).streak, 3);
  assert.equal(nextStreak(at(2, 5, 5), true, { wins: 8, losses: 5 }).streak, 5); // two wins were missed
  assert.equal(nextStreak(at(4, 5, 5), true, { wins: 6, losses: 6 }).streak, 1); // a loss was missed
  assert.equal(nextStreak(at(4, 5, 5), false, { wins: 5, losses: 6 }).streak, -1);
  assert.equal(nextStreak(at(-2, 5, 5), false, { wins: 5, losses: 6 }).streak, -3);
  assert.equal(nextStreak(at(6, 50, 50), true, { wins: 1, losses: 0 }).streak, 1); // new season
  const told = (from, to) => streakAlert('u', from && at(from, 0, 0), at(to, 0, 0));
  assert.match(told(2, 3), /won \*\*3 in a row/);
  assert.match(told(-4, -5), /lost \*\*5 in a row/);
  assert.match(told(2, 4), /won \*\*4/); // passed 3 while a game was missed
  assert.match(told(-9, 3), /won \*\*3/);
  for (const [from, to] of [[undefined, 1], [3, 4], [5, 6], [10, 11], [8, -1]]) assert.equal(told(from, to), null);
  assert.ok(told(14, 15));
});

test('streaks: announced once in chat, skipped for remakes, and forgotten when hidden', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  w.db.exec("UPDATE members SET division = 'II', wins = 6, losses = 4");
  const play = async (id, extra) => {
    w.games['p-u1'] = game(id, ['p-u1']);
    await minute(w);
    w.games = {};
    if (!extra?.gameEndedInEarlySurrender) w.record = [w.record[0] + 1, w.record[1]];
    w.matches[`NA1_${id}`] = match(['p-u1'], extra);
    await Promise.all([minute(w), minute(w)]);
  };
  const streak = () => w.db.prepare('SELECT streak FROM streaks').get()?.streak;
  await play(1); await play(2);
  await play(3, { gameEndedInEarlySurrender: true });
  assert.equal(streak(), 2);
  assert.equal(w.chat.length, 0);
  await play(4); await play(5);
  assert.equal(streak(), 4);
  assert.equal(w.chat.length, 1);
  assert.match(w.chat[0].content, /3 in a row/);
  await w.privacy('u1', 'hide');
  assert.equal(streak(), undefined);
});

const setGold = (w, user, gold) => w.db.prepare('INSERT OR REPLACE INTO wallets (discord_id, gold) VALUES (?, ?)').run(user, gold);
const lastReply = (w) => w.replies.at(-1).content;

test('titles: bought once, worn one at a time, and shown on the board and in game posts', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  setGold(w, 'u1', 600);
  await w.click('u1', 'shop:title', false, ['silly']);
  assert.equal(w.gold('u1'), 300);
  assert.deepEqual(w.roles.u1, ['mod', 'silly']);
  assert.match(JSON.stringify(w.board), /\*Silly\*/);
  await w.click('u1', 'shop:title', false, ['fancy']);
  assert.deepEqual(w.roles.u1, ['mod', 'fancy']);
  assert.equal(w.gold('u1'), 100);
  await w.click('u1', 'shop:title', false, ['silly']); // already owned, so free
  assert.equal(w.gold('u1'), 100);
  assert.deepEqual(w.roles.u1, ['mod', 'silly']);
  assert.match(JSON.stringify(await w.cmd('u1', 'shop')), /Wearing it.*Owned/);
  w.games['p-u1'] = game(1, ['p-u1']);
  await minute(w);
  assert.match(w.live[0].embeds[0].description, /<@u1> \(\*Silly\*\) as/);
  w.games = {};
  w.record = [7, 4];
  w.matches.NA1_1 = match(['p-u1']);
  await runs(4, () => minute(w));
  assert.match(w.results[0].embeds[0].description, /\(\*Silly\*\) as/);
  await w.click('u1', 'shop:title', false, ['silly']);
  assert.ok(!w.roles.u1.includes('silly'));
  setGold(w, 'u2', 10);
  await w.click('u2', 'shop:title', false, ['silly']);
  assert.match(lastReply(w), /costs 300 gold and you have 10/);
  setGold(w, 'u2', 900);
  await Promise.all([w.click('u2', 'shop:title', false, ['silly']), w.click('u2', 'shop:title', false, ['silly'])]);
  assert.equal(w.gold('u2'), 600);
});

test('double gold covers exactly the games bought, and not remakes', async () => {
  const w = world();
  add(w, 'u1', 'GOLD');
  setGold(w, 'u1', 200);
  await w.click('u1', 'shop:boost');
  assert.equal(w.gold('u1'), 0);
  const paid = [];
  for (let n = 1; n <= 7; n++) {
    const extra = n === 2 ? { gameEndedInEarlySurrender: true } : {};
    w.games['p-u1'] = game(n, ['p-u1']);
    await minute(w);
    w.games = {};
    if (n !== 2) w.record = [w.record[0] + 1, 4];
    w.matches[`NA1_${n}`] = match(['p-u1'], extra);
    const before = w.gold('u1');
    await runs(4, () => Promise.all([minute(w), minute(w)]));
    paid.push(w.gold('u1') - before);
  }
  assert.deepEqual(paid, [150, 0, 150, 150, 150, 150, 75]);
});

test('roasts are posted without a ping, and refunded if they cannot be', async () => {
  const w = world();
  setGold(w, 'u1', 300);
  await w.click('u1', 'shop:roast', false, ['u2']);
  assert.match(w.chat[0].content, /<@u2>[^]*Paid for by <@u1>/);
  assert.deepEqual(w.chat[0].allowed_mentions, { parse: [] });
  w.chatFails = true;
  await w.click('u1', 'shop:roast', false, ['u2']);
  assert.equal(w.gold('u1'), 150);
  assert.match(lastReply(w), /refunded/);
});

test('loss messages: staff manage them, and one is posted per real loss', async () => {
  const w = world();
  const run = async (action, options = {}, staff = true) => (await (await w.send({ id: 'i', guild_id: 'g', token: 't', type: 2,
    member: { user: { id: 'boss' }, permissions: staff ? '8192' : '0' },
    data: { name: 'lossmessage', options: [{ name: action, type: 1, options: Object.entries(options).map(([name, value]) => ({ name, value })) }] },
  })).json()).data;
  const player = 'faker#na1'; // case does not matter
  const message = '{player} fed on {champion}: {kda}, {streak} in a row {huh}';
  assert.match((await run('add', { player, message }, false)).content, /Only staff/);
  assert.match((await run('add', { player: 'nope', message })).content, /Riot ID/);
  assert.match((await run('add', { player, message })).content, /Added.*[^]*not linked yet/);
  add(w, 'u1', 'GOLD');
  w.db.exec("UPDATE members SET division = 'II', wins = 6, losses = 4");
  assert.doesNotMatch((await run('list', { player })).embeds[0].description, /not linked/);

  const typing = await (await w.send({ guild_id: 'g', type: 4, member: { user: { id: 'boss' }, permissions: '8192' },
    data: { name: 'lossmessage', options: [{ name: 'add', options: [{ name: 'player', value: 'FAK', focused: true }] }] } })).json();
  assert.equal(typing.type, 8);
  assert.equal(typing.data.choices.length, 1);

  const play = async (id, extra, record) => {
    w.games['p-u1'] = game(id, ['p-u1']);
    await minute(w);
    w.games = {};
    w.record = record;
    w.matches[`NA1_${id}`] = match(['p-u1'], extra);
    await Promise.all([minute(w), minute(w)]);
    await minute(w);
  };
  await play(1, { win: false }, [6, 5]);
  assert.equal(w.chat.length, 1);
  assert.equal(w.chat[0].content, '💀 <@u1> fed on Ahri: 5/1/9, 1 in a row {huh}');
  assert.deepEqual(w.chat[0].allowed_mentions, { parse: [] });
  await play(2, { win: false, gameEndedInEarlySurrender: true }, [6, 5]);
  await play(3, {}, [7, 5]);
  assert.equal(w.chat.length, 1);

  assert.match((await run('remove', { number: 99 })).content, /no message/);
  assert.match((await run('remove', { number: 1 })).content, /Removed/);
  await play(4, { win: false }, [7, 6]);
  assert.equal(w.chat.length, 1);

  for (let n = 0; n < 15; n++) await run('add', { player, message });
  assert.match((await run('add', { player, message })).content, /already has 15/);
  await w.unlink('u1');
  assert.equal(w.db.prepare('SELECT count(*) n FROM loss_messages').get().n, 0);
});
