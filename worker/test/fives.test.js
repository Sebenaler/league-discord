import assert from 'node:assert/strict';
import test from 'node:test';
import { five, match, player, report, round, runs, tablesWith, world } from './world.js';

const HOUR = 3_600_000;
const start = async (...who) => {
  const w = world();
  w.fives = 3; // already played this season
  for (const id of who) player(w, id);
  await round(w);
  w.db.exec('UPDATE fives SET shown_since = shown_since - 86400000');
  return w;
};
// A finished Ranked 5s game. ago: how long ago it ended, in milliseconds.
const finish = (w, id, who, extra = {}, ago = 0) => {
  w.matches[`NA1_${id}`] = match(who.map((x) => `p-${x}`), extra);
  Object.assign(w.matches[`NA1_${id}`].info, { queueId: 710, gameEndTimestamp: Date.now() + 1000 - ago });
  w.fives++;
};
const saved = (w) => w.db.prepare('SELECT match_id, discord_id FROM games_5s ORDER BY 1, 2').all().map((g) => `${g.match_id} ${g.discord_id}`);
const due = (w) => w.db.prepare('SELECT count(*) n FROM fives WHERE due_since IS NOT NULL').get().n;

test('fives: a new game is saved and posted for every member in it, and changes nothing else', async () => {
  const w = await start('u1', 'u2', 'u3');
  const before = ['wallets', 'streaks', 'games', 'due'].map((t) => w.db.prepare(`SELECT * FROM ${t}`).all());
  await round(w);
  assert.equal(w.askedFives, undefined); // nothing new, so Riot is not asked
  finish(w, 1, ['u1', 'u2', 'stranger'], { kills: 12, teamId: 200 });
  await round(w);
  assert.deepEqual(saved(w), ['NA1_1 u1', 'NA1_1 u2']);
  const g = w.db.prepare("SELECT * FROM games_5s WHERE discord_id = 'u1'").get();
  assert.deepEqual([g.kills, g.cs, g.team, g.win, g.seconds, g.champion, g.lp], [12, 182, 200, 1, 1805, 103, null]);
  assert.deepEqual(['wallets', 'streaks', 'games', 'due'].map((t) => w.db.prepare(`SELECT * FROM ${t}`).all()), before);
  assert.equal(w.chat.length, 0);
  await runs(2, () => round(w));
  assert.equal(w.results.length, 1); // one card for everyone, posted once
  const [card] = w.results[0].embeds;
  assert.match(card.title, /VICTORY/);
  assert.match(card.description, /<@u1> as \*\*Ahri\*\*\n\*\*12\/1\/9\*\* · 182 CS\n\n<@u2>/);
  assert.doesNotMatch(card.description, /LP|gold|Now|stranger/);
  assert.equal(card.footer.text, 'Ranked 5s · 30:05');
  assert.deepEqual(w.results[0].allowed_mentions, { parse: [] });
});

test('fives: several games, one found late and a remake', async () => {
  const w = await start('u1');
  finish(w, 1, ['u1'], {}, HOUR);
  finish(w, 2, ['u1'], { gameEndedInEarlySurrender: true });
  finish(w, 3, ['u1']);
  const late = w.matches.NA1_3; delete w.matches.NA1_3;
  await runs(3, () => round(w));
  assert.deepEqual(saved(w), ['NA1_1 u1']);
  w.matches.NA1_3 = late;
  await runs(3, () => round(w));
  finish(w, 4, ['u1']);
  await runs(3, () => round(w));
  assert.deepEqual(saved(w), ['NA1_1 u1', 'NA1_3 u1', 'NA1_4 u1']);
  assert.equal(w.results.length, 3); // not the remake
  assert.equal(due(w), 0);
});

test('fives: a game Riot cannot open does not block the others, and the bot gives up in the end', async () => {
  const w = await start('u1');
  finish(w, 1, ['u1']); finish(w, 2, ['u1']);
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => (String(url).endsWith('/matches/NA1_1') ? new Response('', { status: 404 }) : real(url, init));
  await runs(3, () => round(w));
  assert.deepEqual(saved(w), ['NA1_2 u1']);
  await runs(8, () => round(w));
  assert.equal(due(w), 0);
  const asked = w.askedFives.length;
  await runs(3, () => round(w));
  assert.equal(w.askedFives.length, asked);
});

test('fives: games from before linking or while hidden are never saved', async () => {
  const w = await start('u2');
  finish(w, 1, ['u1', 'u2'], {}, HOUR);
  player(w, 'u1'); // links after the game
  await runs(3, () => round(w));
  assert.deepEqual(saved(w), ['NA1_1 u2']);
  await w.privacy('u2', 'hide');
  finish(w, 2, ['u1', 'u2']);
  await runs(3, () => round(w));
  assert.deepEqual(saved(w), ['NA1_1 u2', 'NA1_2 u1']);
  w.matches.NA1_2.info.gameEndTimestamp -= HOUR;
  await w.privacy('u2', 'show');
  await runs(3, () => round(w));
  assert.deepEqual(saved(w), ['NA1_1 u2', 'NA1_2 u1']);
  assert.deepEqual(w.db.prepare('SELECT discord_id FROM shown_games_5s ORDER BY 1').all().map((g) => g.discord_id), ['u1', 'u2']);
});

test('fives: hiding while the game is being looked up still keeps it out', async () => {
  const w = await start('u1', 'u2');
  finish(w, 1, ['u1', 'u2']);
  await five(w);
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const res = await real(url, init);
    if (String(url).endsWith('/matches/NA1_1')) { globalThis.fetch = real; await w.privacy('u2', 'hide'); }
    return res;
  };
  await report(w);
  assert.deepEqual(saved(w), ['NA1_1 u1']);
  assert.equal(w.results.length, 1);
  assert.doesNotMatch(JSON.stringify(w.results), /u2/);
});

test('fives: unlinking deletes them', async () => {
  const w = await start('u1', 'u2');
  finish(w, 1, ['u1', 'u2']);
  await round(w);
  await w.unlink('u1');
  assert.deepEqual(saved(w), ['NA1_1 u2']);
  assert.ok(!tablesWith(w, '"u1"').some((t) => ['games_5s', 'fives'].includes(t)));
});

test('fives: a new season does not look like new games', async () => {
  const w = await start('u1');
  w.fives = 0;
  await round(w);
  assert.equal(due(w), 0);
  finish(w, 1, ['u1']);
  await round(w);
  assert.deepEqual(saved(w), ['NA1_1 u1']);
});
