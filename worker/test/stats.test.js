import assert from 'node:assert/strict';
import test from 'node:test';
import { add, app, player, saveGame, setGold, world } from './world.js';

const KEY = 'secret';
const ask = (w, path, { key = KEY, method = 'GET' } = {}) => app.fetch(new Request(`https://x${path}`, {
  method, headers: key === null ? {} : { Authorization: `Bearer ${key}` } }), w.env);
const read = async (w, path) => (await ask(w, path)).json();
const start = () => { const w = world(); w.env.STATS_KEY = KEY; return w; };

test('stats: refused without the right key, or when the bot has none', async () => {
  const w = start();
  player(w, 'u1');
  for (const key of [null, '', 'wrong', `${KEY}x`]) {
    for (const path of ['/api/players', '/api/players/u1', '/api/nothing']) {
      const res = await ask(w, path, { key });
      assert.equal(res.status, 401);
      assert.deepEqual(await res.json(), { error: 'Wrong or missing key' });
    }
  }
  for (const none of [undefined, '']) {
    w.env.STATS_KEY = none;
    for (const key of [null, '', 'undefined']) assert.equal((await ask(w, '/api/players', { key })).status, 401);
  }
});

test('stats: only reads, and is never cached on the way', async () => {
  const w = start();
  for (const method of ['POST', 'PUT', 'DELETE']) assert.equal((await ask(w, '/api/players', { method })).status, 405);
  assert.equal((await ask(w, '/api/players')).headers.get('Cache-Control'), 'no-store');
});

test('stats: lists everyone with exactly the public fields', async () => {
  const w = start();
  player(w, 'u1'); add(w, 'u2', 'MASTER'); add(w, 'u3');
  w.db.exec("INSERT INTO week_start VALUES ('u1', 1600, 8), ('u3', NULL, 2)");
  setGold(w, 'u1', 900);
  const same = { name: 'Faker#NA1', avatar: null };
  assert.deepEqual((await read(w, '/api/players')).players.sort((a, b) => a.id.localeCompare(b.id)), [
    { ...same, id: 'u1', rank: { tier: 'GOLD', division: 'II', lp: 50 }, wins: 6, losses: 4, weekLp: -150 },
    { ...same, id: 'u2', rank: { tier: 'MASTER', lp: 1 }, wins: 1, losses: 1, weekLp: null },
    { ...same, id: 'u3', rank: null, wins: 1, losses: 1, weekLp: null },
  ]);
});

test('stats: a player has their newest 20 games and their rank history', async () => {
  const w = start();
  player(w, 'u1'); player(w, 'u2');
  for (let n = 1; n <= 22; n++) saveGame(w, n, 'u1', { ended_at: n });
  saveGame(w, 23, 'u1', { ended_at: 23, win: 0, champion: 9999, lp: null });
  saveGame(w, 99, 'u2');
  w.db.exec(`INSERT INTO rank_days VALUES ('u1', '2027-01-02', 'MASTER', 'I', 30, 9, 4),
    ('u1', '2027-01-01', 'DIAMOND', 'I', 90, 8, 4), ('u2', '2027-01-01', 'IRON', 'IV', 0, 1, 1)`);
  const p = await read(w, '/api/players/u1');
  assert.equal(p.hidden, false);
  assert.equal(p.games.length, 20);
  const stats = { seconds: 1805, queue: 'Ranked Solo/Duo', kills: 5, deaths: 1, assists: 9, cs: 182, vision: 20, pentas: 0 };
  assert.deepEqual(p.games.slice(0, 2), [
    { ...stats, id: 'NA1_23', endedAt: 23, win: false, champion: null, lp: null },
    { ...stats, id: 'NA1_22', endedAt: 22, win: true, lp: 20,
      champion: { name: 'Ahri', image: 'https://ddragon.leagueoflegends.com/cdn/1.1.1/img/champion/Ahri.png' } },
  ]);
  assert.deepEqual(p.history, [
    { day: '2027-01-01', rank: { tier: 'DIAMOND', division: 'I', lp: 90 }, score: 2790, wins: 8, losses: 4 },
    { day: '2027-01-02', rank: { tier: 'MASTER', lp: 30 }, score: 2830, wins: 9, losses: 4 },
  ]);
});

test('stats: hidden members keep their rank but show no games or history', async () => {
  const w = start();
  player(w, 'u1');
  saveGame(w, 1, 'u1');
  w.db.exec("INSERT INTO rank_days VALUES ('u1', '2027-01-01', 'GOLD', 'II', 50, 6, 4)");
  await w.privacy('u1', 'hide');
  const p = await read(w, '/api/players/u1');
  assert.deepEqual([p.hidden, p.games, p.history, p.rank.tier], [true, [], [], 'GOLD']);
});

test('stats: unknown and unlinked players and paths are not found', async () => {
  const w = start();
  player(w, 'u1');
  await w.unlink('u1');
  saveGame(w, 1, 'u1');
  for (const path of ['/api/players/u1', '/api/players/', "/api/players/'--", '/api/players/u1/x', '/api/', '/api/members']) {
    assert.equal((await ask(w, path)).status, 404, path);
  }
});

test('stats: a database error is reported without details', async () => {
  const w = start();
  w.db.exec('DROP TABLE week_start');
  const res = await ask(w, '/api/players');
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'Something went wrong' });
});

test('stats: other paths still answer Discord only', async () => {
  const w = start();
  assert.equal((await ask(w, '/', { method: 'POST' })).status, 401);
  assert.match(await (await ask(w, '/')).text(), /running/);
});

test('stats: a match lists the members who played, by side', async () => {
  const w = start();
  player(w, 'u1'); player(w, 'u2'); player(w, 'u3');
  saveGame(w, 1, 'u1', { team: 200, win: 0, ended_at: 5, champion: 9999 });
  saveGame(w, 1, 'u2', { ended_at: 5, kills: 8 });
  saveGame(w, 2, 'u3');
  const line = { kills: 5, deaths: 1, assists: 9, cs: 182, vision: 20, pentas: 0, lp: 20 };
  const who = { name: 'Faker#NA1', avatar: null };
  assert.deepEqual(await read(w, '/api/games/NA1_1'), { id: 'NA1_1', endedAt: 5, seconds: 1805, queue: 'Ranked Solo/Duo', players: [
    { ...who, ...line, id: 'u2', side: 'blue', win: true, kills: 8,
      champion: { name: 'Ahri', image: 'https://ddragon.leagueoflegends.com/cdn/1.1.1/img/champion/Ahri.png' } },
    { ...who, ...line, id: 'u1', side: 'red', win: false, champion: null },
  ] });
});

test('stats: a match leaves out hidden members, and is not found without anyone to show', async () => {
  const w = start();
  player(w, 'u1'); player(w, 'u2');
  saveGame(w, 1, 'u1'); saveGame(w, 1, 'u2');
  await w.privacy('u1', 'hide');
  assert.deepEqual((await read(w, '/api/games/NA1_1')).players.map((p) => p.id), ['u2']);
  await w.privacy('u2', 'hide');
  for (const id of ['NA1_1', 'NA1_404', '', "'--"]) assert.equal((await ask(w, `/api/games/${id}`)).status, 404, id);
});

test('stats: Ranked 5s games are in profiles and have a page, but not in duos', async () => {
  const w = start();
  player(w, 'u1'); player(w, 'u2');
  saveGame(w, 1, 'u1', { ended_at: 1 });
  for (const who of ['u1', 'u2']) saveGame(w, 2, who, { ended_at: 2, lp: null }, 'games_5s');
  const both = async () => (await read(w, '/api/players/u1')).games.map((g) => [g.id, g.queue]);
  assert.deepEqual(await both(), [['NA1_2', 'Ranked 5s'], ['NA1_1', 'Ranked Solo/Duo']]);
  const g = await read(w, '/api/games/NA1_2');
  assert.deepEqual([g.queue, g.players.map((p) => p.id)], ['Ranked 5s', ['u1', 'u2']]);
  assert.deepEqual(await read(w, '/api/duos'), { duos: [] });
  await w.privacy('u1', 'hide');
  assert.deepEqual(await both(), []);
  assert.deepEqual((await read(w, '/api/games/NA1_2')).players.map((p) => p.id), ['u2']);
});
