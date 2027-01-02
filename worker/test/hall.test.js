import assert from 'node:assert/strict';
import test from 'node:test';
import { ContainerBuilder } from 'discord.js';
import { pack } from '../src/cards.js';
import { QUIET, recordCards } from '../src/hall.js';
import { finishGame, five, match, player, report, round, saveGame, words, world } from './world.js';

// Enough plain games for records to be announced: 5/1/9, 182 CS, 30:05, +20 LP.
const fill = (w, who, count = QUIET) => { for (let n = 0; n < count; n++) saveGame(w, `old${n}`, who, { ended_at: 1000 + n }); };
const show = async (w) => (await w.cmd('u1', 'hall')).data;
const line = (data, name) => data.embeds.map((e) => e.description).join('\n\n').split('\n\n').find((l) => l.startsWith(`**${name}:**`));
const chat = (w) => w.chat.map(words).join('\n');

test('hall: with no games yet, the answer is private', async () => {
  const w = world();
  player(w, 'u1');
  saveGame(w, 1, 'gone'); // not linked
  const data = await show(w);
  assert.equal(data.flags, 64);
  assert.match(data.content, /start with the next ranked game/);
});

test('hall: shows both lists in public, without a ping or a Riot call', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  const at = { ended_at: 1_700_000_000_500 };
  saveGame(w, 1, 'u1', { kills: 21, deaths: 2, assists: 4, cs: 300, lp: 31, ...at });
  saveGame(w, 2, 'u2', { kills: 1, deaths: 14, assists: 2, seconds: 3003, lp: -28, champion: 999, ...at });
  saveGame(w, 3, 'u1', { lp: null, ...at });
  w.calls = 0;
  const data = await show(w);
  assert.equal(w.calls, 1);
  assert.equal(data.flags, undefined);
  assert.deepEqual(data.allowed_mentions, { parse: [] });
  assert.deepEqual(data.embeds.map((e) => e.title), ['🏆 Hall of Fame', '💀 Hall of Shame']);
  assert.equal(line(data, 'Most kills'), '**Most kills:** 21 kills\n<@u1> as Ahri · <t:1700000000:d>');
  assert.match(line(data, 'Best KDA'), / 14 KDA\n<@u1>/);
  assert.match(line(data, 'Highest CS'), / 300 CS\n<@u1>/);
  assert.match(line(data, 'Biggest LP gain'), / \+31 LP\n<@u1>/);
  assert.match(line(data, 'Longest game'), / 50:03\n<@u2> as a new champion/);
  assert.match(line(data, 'Most deaths'), / 14 deaths\n<@u2>/);
  assert.match(line(data, 'Worst KDA'), / 0\.21 KDA\n<@u2>/);
  assert.match(line(data, 'Biggest LP loss'), / -28 LP\n<@u2>/);
});

test('hall: short games hold no KDA record, unknown LP is ignored, and no deaths count as one', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  saveGame(w, 1, 'u1', { seconds: 899, kills: 9, deaths: 0, assists: 9, lp: null });
  saveGame(w, 2, 'u1', { seconds: 899, kills: 0, deaths: 9, assists: 0, lp: null });
  assert.equal(line(await show(w), 'Best KDA'), '**Best KDA:** nobody yet');
  assert.equal(line(await show(w), 'Biggest LP gain'), '**Biggest LP gain:** nobody yet');
  saveGame(w, 3, 'u2', { seconds: 900, kills: 3, deaths: 0, assists: 4, lp: 15 });
  const data = await show(w);
  for (const name of ['Best KDA', 'Worst KDA']) assert.match(line(data, name), / 7 KDA\n<@u2>/);
  assert.equal(line(data, 'Biggest LP loss'), '**Biggest LP loss:** nobody yet'); // a gain is not a small loss
});

test('hall: on a tie, the earliest game keeps the record', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  saveGame(w, 1, 'u1', { ended_at: 2000 });
  saveGame(w, 2, 'u2', { ended_at: 1000 });
  for (const e of (await show(w)).embeds) assert.doesNotMatch(e.description, /<@u1>/);
});

test('hall: hidden and unlinked members hold no records, and the next best takes over', async () => {
  const w = world();
  for (const [n, who] of ['u1', 'u2', 'u3'].entries()) { player(w, who); saveGame(w, n, who, { kills: 30 - n }); }
  await w.privacy('u1', 'hide');
  assert.match(line(await show(w), 'Most kills'), / 29 kills\n<@u2>/);
  await w.unlink('u2');
  const data = await show(w);
  assert.match(line(data, 'Most kills'), / 28 kills\n<@u3>/);
  assert.doesNotMatch(JSON.stringify(data), /<@u[12]>/);
  await w.privacy('u1', 'show');
  assert.match(line(await show(w), 'Most kills'), / 30 kills\n<@u1>/);
});

test('records: one card for everything a member broke, posted once without a ping, even when runs overlap', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  fill(w, 'u2');
  finishGame(w, 7, ['u1'], { kills: 24, deaths: 12, championId: 999 });
  await Promise.all([five(w), five(w)]);
  await Promise.all([report(w), report(w)]);
  await round(w);
  assert.equal(w.chat.length, 1);
  assert.deepEqual(w.chat[0].allowed_mentions, { parse: [] });
  assert.equal(w.chat[0].components.length, 1);
  assert.equal(chat(w), ['## 🏆 New server record', '<@u1>', '**Most kills:** 24 kills, was 5 kills by <@u2>',
    '**Most deaths:** 12 deaths, was 1 death by <@u2>', '**Worst KDA:** 2.75 KDA, was 14 KDA by <@u2>',
    '-# a new champion · 24/12/9 · 182 CS · 30:05 · See them all with `/hall`'].join('\n'));
});

test('records: nothing is announced until enough games are saved', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  fill(w, 'u2', QUIET - 1);
  for (let n = 0; n < 5; n++) saveGame(w, `gone${n}`, 'gone'); // not shown, so not counted
  finishGame(w, 1, ['u1'], { kills: 20 });
  await round(w);
  assert.equal(w.chat.length, 0);
  finishGame(w, 2, ['u1'], { kills: 21 }); // the 20th was the game before
  await round(w);
  assert.match(chat(w), /21 kills, was 20 kills by <@u1>/);
});

test('records: a tie is not announced, and a first LP record breaks nothing', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  for (let n = 0; n < QUIET; n++) saveGame(w, `old${n}`, 'u2', { lp: null });
  finishGame(w, 1, ['u1']); w.lp = 70;
  await round(w);
  assert.match(line(await show(w), 'Biggest LP gain'), /\+20 LP\n<@u1>/);
  assert.doesNotMatch(chat(w), /record/);
});

test('records: each game in a run is compared with the one before it', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  fill(w, 'u2');
  for (const [n, kills] of [20, 18, 22].entries()) {
    finishGame(w, n, ['u1'], { kills, deaths: 2, assists: 0, win: n !== 1 });
    w.matches[`NA1_${n}`].info.gameEndTimestamp += n * 1000;
  }
  await round(w);
  assert.deepEqual(chat(w).match(/\d+ kills, was \d+ kills/g), ['20 kills, was 5 kills', '22 kills, was 20 kills']);
});

test('records: one saved by another run in the meantime still has to be beaten', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  fill(w, 'u2');
  finishGame(w, 7, ['u1'], { kills: 20, deaths: 2 });
  await five(w);
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/NA1_7')) saveGame(w, 6, 'u2', { kills: 25 });
    return real(url, init);
  };
  await report(w);
  assert.equal(w.results.length, 1);
  assert.doesNotMatch(chat(w), /Most kills/);
});

test('records: only the best of two members in one game gets it, and not if they have just hidden', async () => {
  const play = async (during = () => {}) => {
    const w = world();
    for (const who of ['u1', 'u2', 'u3']) player(w, who);
    fill(w, 'u3');
    finishGame(w, 7, ['u1', 'u2'], { kills: 20, deaths: 2 });
    w.matches.NA1_7.info.participants[1].kills = 23;
    await five(w);
    const real = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith('/NA1_7')) during(w);
      return real(url, init);
    };
    await report(w);
    return chat(w);
  };
  const text = await play();
  assert.match(text, /<@u2>\n\*\*Most kills:\*\* 23 kills/);
  assert.doesNotMatch(text, /20 kills/);
  const hidden = await play((w) => w.db.exec("INSERT INTO hide_live VALUES ('u2')"));
  assert.match(hidden, /<@u1>\n\*\*Most kills:\*\* 20 kills/);
  assert.doesNotMatch(hidden, /<@u2>/);
});

test('records: the busiest run stays under 50 calls with a record, a streak and a loss message for everyone', async () => {
  const w = world();
  for (let n = 0; n < 20; n++) player(w, `x${n}`);
  fill(w, 'x19');
  for (let n = 0; n < 20; n++) w.db.prepare('INSERT INTO streaks VALUES (?, -2, ?, ?)').run(`x${n}`, w.record[0], w.record[1] - 1);
  for (let n = 0; n < 8; n++) {
    w.db.prepare('INSERT INTO due (discord_id, games, score, since) VALUES (?, 9, 1, 1)').run(`x${n}`);
    w.matches[`NA1_${n}`] = match([`p-x${n}`, `p-x${n + 10}`], { win: false, deaths: 10 + n });
    w.matches[`NA1_${n}`].info.participants[1].kills = 10 + n;
    w.matches[`NA1_${n}`].info.gameEndTimestamp += n * 1000;
  }
  // The two friends who are refreshed in this run also climb past everyone.
  w.db.exec("UPDATE members SET lp = 1 WHERE discord_id IN ('x10', 'x11')");
  w.channels = ['staff'];
  w.db.prepare("INSERT INTO loss_messages (riot_id, message) VALUES ('Faker#NA1', ?)").run('x'.repeat(200));
  for (let n = 0; n < 5; n++) { // Ranked 5s games to save in the same run
    w.db.prepare('INSERT INTO fives (discord_id, total, shown_since, due_since) VALUES (?, 1, 0, 1)').run(`x${n}`);
    w.matches[`NA1_5${n}`] = match([`p-x${n}`]);
    w.matches[`NA1_5${n}`].info.queueId = 710;
  }
  w.calls = 0;
  await report(w);
  assert.equal(w.results.length, 6);
  assert.equal(chat(w).match(/🏁/g).length, 2);
  for (const card of [/New server record/g, /losses in a row/g, /### 💀/g]) assert.equal(chat(w).match(card).length, 12);
  assert.ok(w.calls < 50, `used ${w.calls} calls`);
  console.log(`calls in the busiest run with records: ${w.calls}`);
  await report(w); // the games that were left, which is still a lot of cards
  await report(w);
  assert.equal(w.db.prepare('SELECT count(*) n FROM games_5s').get().n, 1); // the Ranked 5s game waited until it was quiet
});

test('records: a card with every record fits Discord limits', () => {
  const keys = ['most_kills', 'best_kda', 'most_cs', 'lp_gain', 'longest', 'most_deaths', 'worst_kda', 'lp_loss'];
  const game = (n) => ({ saved: QUIET, discord_id: '1'.repeat(19), champion: 999, kills: n, deaths: n, assists: n, cs: n, seconds: n,
    ...Object.fromEntries(keys.map((k) => [k, n])) });
  const [card] = recordCards([game(1000)], [game(2000)], () => 'a new champion');
  new ContainerBuilder(card).toJSON(); // throws if invalid
  assert.equal(words(card).match(/, was /g).length, 8);
  for (const m of pack(Array(30).fill(card))) assert.ok(words(m).length <= 4000 && m.components.length * 2 <= 40);
});

test('hall: friends who share a record in one game are both named', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  fill(w, 'u1');
  for (const who of ['u1', 'u2']) saveGame(w, 'long', who, { seconds: 3600, ended_at: 1_700_000_000_000 });
  saveGame(w, 'later', 'u1', { seconds: 3600, ended_at: 1_700_000_001_000 }); // a tie in another game does not count
  assert.match(line(await show(w), 'Longest game'), / 60:00\n<@u1> as Ahri and <@u2> as Ahri · /);
  const game = (id, seconds) => ({ discord_id: id, match_id: 'new', champion: 103, kills: 1, deaths: 1, assists: 1, cs: 1, seconds, longest: seconds });
  const [card, ...rest] = recordCards([{ ...game('u3', 10), saved: QUIET }], [game('u1', 20), game('u2', 20)], () => 'Ahri');
  assert.equal(rest.length, 0);
  assert.match(words(card), /0:20, shared with <@u2>, was 0:10 by <@u3>/);
});
