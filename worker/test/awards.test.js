import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { shop } from '../../server.config.js';
import { leaderboardMessage, titleNames } from '../src/ranks.js';
import { app, finishGame, five, player, report, round, runs, saveGame, tablesWith, words, world } from './world.js';

const recap = (w) => app.scheduled({ cron: '0 18 * * MON' }, w.env);
const held = (w) => Object.fromEntries(w.db.prepare('SELECT * FROM awards').all().map((a) => [a.award, a.discord_id]));
const fields = (w) => Object.fromEntries(w.chat.at(-1).embeds[0].fields.map((f) => [f.name, f.value]));
const board = (w) => words(w.board);
let n = 0;
const play = (w, who, count, extra) => { for (let i = 0; i < count; i++) saveGame(w, `a${++n}`, who, extra); };
// Four members who each clearly win one award, in the order they are given out.
const fourWinners = (w) => {
  for (const who of ['u1', 'u2', 'u3', 'u4', 'u5']) player(w, who);
  play(w, 'u1', 3, { deaths: 12 });
  play(w, 'u2', 3, { vision: 3 });
  play(w, 'u3', 3, { cs: 300 });
  for (const id of ['x', 'y']) {
    saveGame(w, id, 'u4', { kills: 0, deaths: 4, assists: 2 });
    saveGame(w, id, 'u5');
  }
};
const WINNERS = { '💀 Most Deaths': 'u1', '🙈 Ward Hater': 'u2', '🌾 CS Goblin': 'u3', '🎒 Carried by Friends': 'u4' };

test('awards: the recap names a winner for each, without pinging anyone', async () => {
  const w = world();
  fourWinners(w);
  w.calls = 0;
  await recap(w);
  assert.ok(w.calls < 10, `${w.calls} calls`);
  assert.deepEqual(fields(w), {
    '💀 Most Deaths': '<@u1>: 12.0 deaths per game',
    '🙈 Ward Hater': '<@u2>: 0.1 vision score per minute',
    '🌾 CS Goblin': '<@u3>: 10.0 CS per minute',
    '🎒 Carried by Friends': '<@u4>: 0.5 KDA in 2 wins with friends',
  });
  assert.deepEqual(w.chat[0].allowed_mentions, { parse: [] });
  assert.deepEqual(held(w), WINNERS);
});

test('awards: too few games or only old games win nothing', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2'); player(w, 'u3');
  play(w, 'u1', 2, { deaths: 20 });
  play(w, 'u2', 3, { deaths: 15, ended_at: Date.now() - 8 * 86_400_000 });
  await recap(w);
  assert.equal(w.chat.length, 0);
  play(w, 'u3', 3);
  await recap(w);
  assert.equal(fields(w)['💀 Most Deaths'], '<@u3>: 1.0 deaths per game');
});

test('awards: Carried by Friends needs two wins on the same team as a member', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  const together = (id, one = {}, two = {}) => { saveGame(w, id, 'u1', { kills: 0, assists: 0, ...one }); saveGame(w, id, 'u2', two); };
  together('won');
  together('lost', { win: 0 }, { win: 0 });
  together('against', {}, { win: 0, team: 200 });
  play(w, 'u1', 2);
  await recap(w);
  assert.equal(fields(w)['🎒 Carried by Friends'], undefined);
  together('again');
  await recap(w);
  assert.equal(fields(w)['🎒 Carried by Friends'], '<@u1>: 0.0 KDA in 2 wins with friends');
});

test('awards: ties go to whoever played more, and one player can win several if nobody else qualifies', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  play(w, 'u1', 3);
  await recap(w);
  assert.deepEqual(held(w), { '💀 Most Deaths': 'u1', '🙈 Ward Hater': 'u1', '🌾 CS Goblin': 'u1' });
  play(w, 'u2', 4);
  await recap(w);
  assert.deepEqual(held(w), { '💀 Most Deaths': 'u2', '🙈 Ward Hater': 'u1', '🌾 CS Goblin': 'u2' });
});

test('awards: shown beside a shop title on the leaderboard and in game posts until the next recap', async () => {
  const w = world();
  fourWinners(w);
  w.db.exec("INSERT INTO titles VALUES ('u1', 'silly', 1)");
  await recap(w);
  finishGame(w, 1, ['u1', 'u2', 'u5']);
  await round(w);
  assert.match(board(w), /<@u1>\n\*Silly · 💀 Most Deaths\*/);
  assert.match(board(w), /<@u4> \*🎒 Carried by Friends\*/);
  const post = w.results[0].embeds[0].description;
  assert.match(post, /<@u1> \(\*Silly · 💀 Most Deaths\*\) as/);
  assert.match(post, /<@u2> \(\*🙈 Ward Hater\*\) as/);
  assert.match(post, /<@u5> as/);

  w.db.exec('DELETE FROM games');
  await recap(w);
  await five(w);
  assert.deepEqual(held(w), {});
  assert.match(board(w), /<@u1>\n\*Silly\*/);
});

test('awards: hidden members never win, and hiding later stops showing the award', async () => {
  const w = world();
  fourWinners(w);
  await w.privacy('u1', 'hide');
  await recap(w);
  assert.ok(!JSON.stringify(w.chat).includes('u1') && !Object.values(held(w)).includes('u1'));
  await w.privacy('u3', 'hide');
  await five(w);
  assert.doesNotMatch(board(w), /CS Goblin/);
  assert.match(board(w), /Carried by Friends/);
});

test('awards: removed by unlinking and by linking a different account', async () => {
  const w = world();
  for (const who of ['member-one', 'member-two']) {
    w.roles[who] = [];
    player(w, who);
    play(w, who, 3);
  }
  await recap(w);
  assert.ok(tablesWith(w, 'member-one').includes('awards') && tablesWith(w, 'member-two').includes('awards'));
  await w.unlink('member-one');
  assert.deepEqual(tablesWith(w, 'member-one'), []);
  await w.link('member-two');
  w.icon = w.db.prepare('SELECT icon FROM pending').get().icon;
  await w.verify('member-two');
  assert.deepEqual(held(w), {});
  assert.doesNotMatch(board(w), /Most Deaths|Ward Hater/);
});

test('awards: a failed post keeps the old ones, and running again is harmless', async () => {
  const w = world();
  fourWinners(w);
  w.db.exec("INSERT INTO awards VALUES ('u5', '💀 Most Deaths')");
  w.chatFails = true;
  await runs(1, () => recap(w));
  assert.deepEqual(held(w), { '💀 Most Deaths': 'u5' });
  w.chatFails = false;
  await recap(w);
  await recap(w);
  assert.deepEqual(held(w), WINNERS);
  w.db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  assert.deepEqual(held(w), WINNERS);
});

test('awards: a full leaderboard with every title and award fits in one message', async () => {
  const w = world();
  fourWinners(w);
  await recap(w);
  const names = Object.keys(held(w));
  const id = (i) => String(10n ** 18n + BigInt(i));
  const longest = shop.reduce((a, b) => (b.name.length > a.name.length ? b : a));
  const members = Array.from({ length: 20 }, (_, i) => ({ discord_id: id(i), tier: 'GRANDMASTER', division: 'I', lp: 1000, wins: 1000, losses: 1000 }));
  const message = leaderboardMessage(members, {
    crests: { GRANDMASTER: `<:rank_grandmaster:${id(0)}>` }, gains: new Map(members.map((m) => [m.discord_id, 1000])),
    titles: titleNames({ shop: [{ id: 'long', name: longest.name }] }, members.map((m) => ({ discord_id: m.discord_id, role_id: 'long' })),
      names.map((award, i) => ({ discord_id: id(i), award }))),
  });
  const length = words(message).length;
  assert.ok(names.every((name) => words(message).includes(name)) && length <= 4000, `${length} characters`);
});
