import assert from 'node:assert/strict';
import test from 'node:test';
import { app, five, player, world } from './world.js';

const days = (w, from = 'rank_days') => w.db.prepare(`SELECT * FROM ${from} ORDER BY discord_id, day`).all().map((d) => ({ ...d }));
const owners = (w, from) => days(w, from).map((d) => d.discord_id);
const today = (w) => w.db.prepare("SELECT date('now') AS day").get().day;
const saveDay = (w, who, age = '-0 days') => w.db
  .prepare("INSERT INTO rank_days VALUES (?, date('now', ?), 'GOLD', 'II', 10, 5, 5)").run(who, age);
// Links the account the fake Riot API always returns, whose puuid is p-new.
const linkAccount = async (w, user) => {
  w.icon = 9999;
  await w.link(user);
  w.icon = w.db.prepare('SELECT icon FROM pending').get().icon;
  await w.verify(user);
};

test('history: each day keeps its last rank, and a new day adds a row', async () => {
  const w = world();
  player(w, 'u1');
  await five(w);
  Object.assign(w, { division: 'I', lp: 5, record: [7, 4] });
  await five(w);
  const last = { discord_id: 'u1', tier: 'GOLD', division: 'I', lp: 5, wins: 7, losses: 4 };
  assert.deepEqual(days(w), [{ ...last, day: today(w) }]);

  w.db.exec("UPDATE rank_days SET day = '2020-01-01'");
  w.lp = 25;
  await five(w);
  assert.deepEqual(days(w), [{ ...last, day: '2020-01-01' }, { ...last, day: today(w), lp: 25 }]);
});

test('history: a rank change is still announced', async () => {
  const w = world();
  player(w, 'u1');
  w.tier = 'PLATINUM';
  await five(w);
  assert.equal(w.chat.length, 1);
  assert.equal(days(w)[0].tier, 'PLATINUM');
});

test('history: unranked members are not saved', async () => {
  const w = world();
  player(w, 'u1');
  w.tier = null;
  await five(w);
  assert.equal(w.member().tier, null);
  assert.deepEqual(days(w), []);
});

test('history: nothing is saved while hidden, and earlier days come back when shown', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  for (const who of ['u1', 'u2', 'gone']) saveDay(w, who, '-3 days');
  assert.deepEqual(owners(w, 'shown_rank_days'), ['u1', 'u2']);
  await w.privacy('u1', 'hide');
  await five(w);
  assert.deepEqual(owners(w, 'shown_rank_days'), ['u2', 'u2']);
  assert.equal(owners(w).filter((id) => id === 'u1').length, 1);
  await w.privacy('u1', 'show');
  assert.deepEqual(owners(w, 'shown_rank_days'), ['u1', 'u2', 'u2']);
});

test('history: deleted by unlinking, by leaving the server and by changing account', async () => {
  const w = world();
  for (const who of ['u1', 'u2', 'u3', 'u4']) { player(w, who); saveDay(w, who); }
  await w.unlink('u1');
  assert.deepEqual(owners(w), ['u2', 'u3', 'u4']);
  await linkAccount(w, 'u2'); // a different account
  assert.deepEqual(owners(w), ['u3', 'u4']);
  saveDay(w, 'u2');
  await linkAccount(w, 'u2'); // the same one
  assert.deepEqual(owners(w), ['u2', 'u3', 'u4']);
  delete w.roles.u3;
  await five(w);
  assert.deepEqual(owners(w), ['u2', 'u4']);
});

test('history: not saved for someone who links a different account during the run', async () => {
  const w = world();
  player(w, 'u1');
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/entries/')) w.db.exec("UPDATE members SET puuid = 'p-other'");
    return real(url, init);
  };
  await five(w);
  assert.deepEqual(days(w), []);
});

test('history: the weekly job deletes days older than a year', async () => {
  const w = world();
  player(w, 'u1');
  saveDay(w, 'u1', '-364 days'); saveDay(w, 'u1', '-368 days');
  await app.scheduled({ cron: '0 18 * * MON' }, w.env);
  assert.equal(days(w).length, 1);
});
