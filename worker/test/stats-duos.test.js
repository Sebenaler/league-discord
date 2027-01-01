import assert from 'node:assert/strict';
import test from 'node:test';
import { app, player, saveGame, world } from './world.js';

const KEY = 'secret';
const ask = (w, path) => app.fetch(new Request(`https://x${path}`, { headers: { Authorization: `Bearer ${KEY}` } }), w.env);
const read = async (w, path) => (await ask(w, path)).json();
const start = (...ids) => { const w = world(); w.env.STATS_KEY = KEY; for (const id of ids) player(w, id); return w; };
// Saves one match. sides maps each player to [team, won, other columns].
const play = (w, n, sides) => {
  for (const [who, [team, win, extra]] of Object.entries(sides)) saveGame(w, n, who, { team, win: Number(win), ended_at: n, ...extra });
};
const pairs = async (w) => (await read(w, '/api/duos')).duos
  .map((d) => [d.players.map((p) => p.id).join('+'), d.together, d.against]).sort();

test('duos: counts each pair once, as teammates and as opponents', async () => {
  const w = start('u1', 'u2', 'u3');
  play(w, 1, { u1: [100, true], u2: [100, true] });
  play(w, 2, { u2: [200, false], u1: [200, false] });
  play(w, 3, { u1: [100, false], u2: [200, true], u3: [200, true] });
  play(w, 4, { u1: [100, true] });
  assert.deepEqual(await pairs(w), [
    ['u1+u2', { games: 2, wins: 1 }, { games: 1, wins: 0 }],
    ['u1+u3', { games: 0, wins: 0 }, { games: 1, wins: 0 }],
    ['u2+u3', { games: 1, wins: 1 }, { games: 0, wins: 0 }],
  ]);
  assert.deepEqual((await read(w, '/api/duos')).duos[0].players[0], { id: 'u1', name: 'Faker#NA1', avatar: null });
});

test('duos: there are none without shared games', async () => {
  const w = start('u1', 'u2');
  play(w, 1, { u1: [100, true] });
  play(w, 2, { u2: [100, true] });
  assert.deepEqual(await read(w, '/api/duos'), { duos: [] });
});

test('duos: one pair, from either side', async () => {
  const w = start('u1', 'u2', 'u3');
  play(w, 1, { u1: [100, true, { kills: 7 }], u2: [100, true, { champion: 9999, lp: null }], u3: [200, false] });
  play(w, 2, { u1: [100, true], u2: [200, false] });
  const d = await read(w, '/api/duos/u1/u2');
  assert.deepEqual(d.players.map((p) => [p.id, p.hidden]), [['u1', false], ['u2', false]]);
  assert.deepEqual([d.together, d.against], [{ games: 1, wins: 1 }, { games: 1, wins: 1 }]);
  const ahri = { name: 'Ahri', image: 'https://ddragon.leagueoflegends.com/cdn/1.1.1/img/champion/Ahri.png' };
  assert.deepEqual(d.best, [{ champions: [ahri, null], games: 1, wins: 1 }]);
  const line = { win: true, champion: ahri, kills: 5, deaths: 1, assists: 9, cs: 182, vision: 20, pentas: 0, lp: 20 };
  assert.deepEqual(d.games, [
    { id: 'NA1_2', endedAt: 2, seconds: 1805, together: false, lines: [line, { ...line, win: false }] },
    { id: 'NA1_1', endedAt: 1, seconds: 1805, together: true, lines: [{ ...line, kills: 7 }, { ...line, champion: null, lp: null }] },
  ]);

  const other = await read(w, '/api/duos/u2/u1');
  assert.deepEqual(other.players.map((p) => p.id), ['u2', 'u1']);
  assert.deepEqual([other.together, other.against], [{ games: 1, wins: 1 }, { games: 1, wins: 0 }]);
  assert.deepEqual(other.best[0].champions, [null, ahri]);
  assert.deepEqual(other.games[0].lines.map((l) => l.win), [false, true]);
});

test('duos: best champions are by wins, then fewer losses, and only as teammates', async () => {
  const w = start('u1', 'u2');
  const games = [[1, 1, true], [1, 1, true], [1, 1, false], [2, 2, true], [2, 2, true], [3, 3, true], [4, 4, false], [5, 5, false], [6, 6, false]];
  for (const [n, [mine, theirs, win]] of games.entries()) {
    play(w, n + 1, { u1: [100, win, { champion: mine }], u2: [100, win, { champion: theirs }] });
  }
  play(w, 50, { u1: [100, true, { champion: 7 }], u2: [200, false, { champion: 7 }] });
  const { best } = await read(w, '/api/duos/u1/u2');
  assert.deepEqual(best.map((b) => [b.games, b.wins]), [[2, 2], [3, 2], [1, 1], [1, 0], [1, 0]]);
});

test('duos: only the newest 20 games are listed, but all are counted', async () => {
  const w = start('u1', 'u2');
  for (let n = 1; n <= 25; n++) play(w, n, { u1: [100, true], u2: [100, true] });
  const d = await read(w, '/api/duos/u1/u2');
  assert.equal(d.together.games, 25);
  assert.deepEqual(d.games.map((g) => g.endedAt), Array.from({ length: 20 }, (_, n) => 25 - n));
});

test('duos: a hidden member has no pairs, and nothing about shared games is given away', async () => {
  const w = start('u1', 'u2');
  play(w, 1, { u1: [100, true], u2: [100, true] });
  await w.privacy('u2', 'hide');
  assert.deepEqual(await pairs(w), []);
  const none = { games: 0, wins: 0 };
  const d = await read(w, '/api/duos/u1/u2');
  assert.deepEqual(d.players.map((p) => p.hidden), [false, true]);
  assert.deepEqual([d.together, d.against, d.best, d.games], [none, none, [], []]);
});

test('duos: two members without shared games are found; anyone else is not', async () => {
  const w = start('u1', 'u2', 'gone');
  play(w, 1, { u1: [100, true], gone: [100, true] });
  await w.unlink('gone');
  play(w, 2, { gone: [100, true], u1: [100, true] }); // a leftover row must not bring them back
  assert.deepEqual(await pairs(w), []);
  assert.equal((await ask(w, '/api/duos/u1/u2')).status, 200);
  for (const path of ['u1/gone', 'gone/u1', 'u1/u1', 'u1', 'u1/u2/u3', 'u1/']) {
    assert.equal((await ask(w, `/api/duos/${path}`)).status, 404, path);
  }
});

test('duos: refused without the key', async () => {
  const w = start('u1', 'u2');
  for (const path of ['/api/duos', '/api/duos/u1/u2']) assert.equal((await app.fetch(new Request(`https://x${path}`), w.env)).status, 401);
});
