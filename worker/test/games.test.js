import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { finishGame, five, player, report, round, saveGame, world } from './world.js';

const saved = (w, from = 'games') => w.db.prepare(`SELECT * FROM ${from} ORDER BY match_id, discord_id`).all().map((g) => ({ ...g }));
const owners = (w, from) => saved(w, from).map((g) => g.discord_id);
// Links the account the fake Riot API always returns, whose puuid is p-new.
const linkAccount = async (w, user) => {
  w.icon = 9999;
  await w.link(user);
  w.icon = w.db.prepare('SELECT icon FROM pending').get().icon;
  await w.verify(user);
};

test('games: one row per linked member, with the stats from the match', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  finishGame(w, 7, ['u1', 'u2', 'stranger']); w.lp = 70;
  const { info } = w.matches.NA1_7;
  Object.assign(info.participants[1], { teamId: 200, win: false, championId: 1, kills: 0, deaths: 12, assists: 3,
    totalMinionsKilled: 30, neutralMinionsKilled: 4, visionScore: 61, pentaKills: 1 });
  await round(w);
  const game = { match_id: 'NA1_7', ended_at: info.gameEndTimestamp, seconds: 1805, lp: 20 };
  assert.deepEqual(saved(w), [
    { ...game, discord_id: 'u1', win: 1, champion: 103, kills: 5, deaths: 1, assists: 9, cs: 182, vision: 20, pentas: 0, team: 100 },
    { ...game, discord_id: 'u2', win: 0, champion: 1, kills: 0, deaths: 12, assists: 3, cs: 34, vision: 61, pentas: 1, team: 200 },
  ]);
});

test('games: saved once when two runs overlap, with no LP when it is unknown', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  finishGame(w, 1, ['u1', 'u2']);
  finishGame(w, 2, ['u1', 'u2']);
  await Promise.all([five(w), five(w)]);
  await Promise.all([report(w), report(w)]);
  await round(w);
  assert.deepEqual(saved(w).map((g) => [g.match_id, g.discord_id, g.lp]),
    [['NA1_1', 'u1', null], ['NA1_1', 'u2', null], ['NA1_2', 'u1', null], ['NA1_2', 'u2', null]]);
});

test('games: remakes are not saved', async () => {
  const w = world();
  player(w, 'u1');
  finishGame(w, 1, ['u1'], { gameEndedInEarlySurrender: true });
  finishGame(w, 2, ['u1']);
  await round(w);
  assert.deepEqual(saved(w).map((g) => g.match_id), ['NA1_2']);
});

test('games: hidden and unlinked members are left out of shown_games', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  for (const who of ['u1', 'u2', 'gone']) saveGame(w, 1, who);
  assert.deepEqual(owners(w, 'shown_games'), ['u1', 'u2']);
  await w.privacy('u1', 'hide');
  assert.deepEqual(owners(w, 'shown_games'), ['u2']);
  finishGame(w, 2, ['u1', 'u2']);
  await round(w);
  assert.deepEqual(saved(w).filter((g) => g.match_id === 'NA1_2').map((g) => g.discord_id), ['u2']);
  await w.privacy('u1', 'show');
  assert.deepEqual(owners(w, 'shown_games'), ['u1', 'u2', 'u2']);
});

test('games: deleted by unlinking and by leaving the server', async () => {
  const w = world();
  for (const who of ['u1', 'u2', 'u3']) { player(w, who); saveGame(w, 1, who); }
  await w.unlink('u1');
  assert.deepEqual(owners(w), ['u2', 'u3']);
  delete w.roles.u2;
  await five(w);
  assert.deepEqual(owners(w), ['u3']);
});

test('games: kept when the same account is linked again, deleted when it changes or moves', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2'); player(w, 'u3');
  for (const who of ['u1', 'u2', 'u3']) saveGame(w, 1, who);
  await linkAccount(w, 'u1'); // a different account
  assert.deepEqual(owners(w), ['u2', 'u3']);
  saveGame(w, 2, 'u1');
  await linkAccount(w, 'u1'); // the same one
  assert.deepEqual(owners(w), ['u2', 'u3', 'u1']);
  await linkAccount(w, 'u2'); // takes it from u1 and replaces their own
  assert.deepEqual(owners(w), ['u3']);
});

test('games: not saved for someone who links a different account during the run', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  finishGame(w, 7, ['u1', 'u2']);
  await five(w);
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/NA1_7')) w.db.exec("UPDATE members SET puuid = 'p-other' WHERE discord_id = 'u1'");
    return real(url, init);
  };
  await report(w);
  assert.deepEqual(owners(w), ['u2']);
});

test('the schema can be run again without losing anything', () => {
  const w = world();
  player(w, 'u1');
  saveGame(w, 1, 'u1');
  w.db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  assert.deepEqual(owners(w, 'shown_games'), ['u1']);
});
