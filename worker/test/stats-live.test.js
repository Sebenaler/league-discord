import assert from 'node:assert/strict';
import test from 'node:test';
import { RANKED_5S } from '../src/api.js';
import { CHECKS } from '../src/live.js';
import { createApp } from '../src/app.js';
import { champions, ids, player, world } from './world.js';

// A new app each time, because the bot remembers its last answer.
const start = (...members) => {
  const w = world();
  w.env.STATS_KEY = 'k';
  w.app = createApp(ids, champions);
  members.forEach((id) => player(w, id));
  return w;
};
const live = async (w) => {
  const res = await w.app.fetch(new Request('https://x/api/live', { headers: { Authorization: 'Bearer k' } }), w.env);
  assert.equal(res.status, 200);
  return res.json();
};
const seat = (id, teamId = 100, extra = {}) => ({ puuid: `p-${id}`, teamId, championId: 103, riotId: `${id}#TAG`, ...extra });
const game = (queue, participants, extra = {}) => ({ gameId: 7, platformId: 'NA1', gameQueueConfigId: queue, gameStartTime: 1000,
  observers: { encryptionKey: 'spectate-me' }, bannedChampions: [], participants, ...extra });
const names = (g) => g.players.map((p) => p.member?.id ?? p.name);

test('live: nobody in a game', async () => {
  assert.deepEqual(await live(start('u1')), { games: [], complete: true });
  assert.deepEqual(await live(start()), { games: [], complete: true });
});

test('live: friends in the same game share one, and strangers are only a champion', async () => {
  const w = start('u1', 'u2');
  w.live = [game(420, [seat('u1'), seat('u2', 200), seat('stranger', 200, { championId: 9999 })], {
    bannedChampions: [{ championId: 103, teamId: 200 }, { championId: -1, teamId: 100 }] })];
  const champion = { name: 'Ahri', image: 'https://ddragon.leagueoflegends.com/cdn/1.1.1/img/champion/Ahri.png' };
  const who = { name: 'Faker#NA1', avatar: null, rank: { tier: 'GOLD', division: 'II', lp: 50 } };
  assert.deepEqual(await live(w), { complete: true, games: [{ id: 'NA1_7', queue: 'Ranked Solo/Duo', startedAt: 1000,
    bans: [{ side: 'red', champion }],
    players: [
      { side: 'blue', champion, member: { ...who, id: 'u1' }, name: null },
      { side: 'red', champion, member: { ...who, id: 'u2' }, name: null },
      { side: 'red', champion: null, member: null, name: null },
    ] }] });
});

test('live: Ranked 5s names both teams, but not players Riot hides', async () => {
  const w = start('u1');
  w.live = [game(RANKED_5S, [seat('u1'), seat('mate'), seat('enemy', 200),
    seat('x', 200, { puuid: null }), seat('y', 200, { riotId: 'Ahri' }), seat('z', 200, { riotId: null })])];
  const { games: [g] } = await live(w);
  assert.equal(g.queue, 'Ranked 5s');
  assert.deepEqual(names(g), ['u1', 'mate#TAG', 'enemy#TAG', null, null, null]);
});

test('live: hidden members are not looked up, and not named in a friend\'s game', async () => {
  const w = start('u1', 'u2', 'u3', 'u4');
  for (const id of ['u2', 'u3', 'u4']) await w.privacy(id, 'hide');
  // u4 is a hidden teammate and u2 a hidden opponent.
  w.live = [game(RANKED_5S, [seat('u1'), seat('u4'), seat('u2', 200)]), game(420, [seat('u3')], { gameId: 8 })];
  const { games } = await live(w);
  assert.deepEqual(games.map(names), [['u1', null, null]]);
  assert.deepEqual(w.asked, ['p-u1']);
});

test('live: a game that is loading has no start time, and an unknown queue still shows', async () => {
  const w = start('u1');
  w.live = [game(12345, [seat('u1')], { gameStartTime: 0 })];
  const { games: [g] } = await live(w);
  assert.deepEqual([g.startedAt, g.queue], [null, 'Other mode']);
});

test('live: says so if Riot did not answer for everyone', async () => {
  const w = start('u1', 'u2', 'u3');
  w.live = [game(420, [seat('u1')])];
  w.liveStatus = { 'p-u2': 429, 'p-u3': 400 }; // 400: an ID from an old key, which means not found
  const some = await live(w);
  assert.deepEqual([some.games.length, some.complete], [1, false]);
  w.app = createApp(ids, champions);
  w.liveStatus = { 'p-u1': 403, 'p-u2': 403, 'p-u3': 403 };
  assert.deepEqual(await live(w), { games: [], complete: false });
});

test('live: a big server takes turns, longest wait first', async () => {
  const everyone = Array.from({ length: CHECKS + 5 }, (_, n) => `m${n}`);
  const w = start(...everyone);
  everyone.forEach((id, n) => w.db.prepare('UPDATE members SET checked_at = ? WHERE discord_id = ?').run(1000 - n, id));
  w.calls = 0;
  await live(w);
  assert.deepEqual(w.asked, everyone.slice(5).reverse().map((id) => `p-${id}`));
  assert.ok(w.calls <= 50);
});

test('live: one answer is shared for a minute', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const w = start('u1');
  await live(w);
  w.live = [game(420, [seat('u1')])];
  t.mock.timers.tick(59_000);
  assert.equal((await live(w)).games.length, 0);
  assert.equal(w.asked.length, 1);
  t.mock.timers.tick(1000);
  assert.equal((await live(w)).games.length, 1);
  assert.equal(w.asked.length, 2);
});
