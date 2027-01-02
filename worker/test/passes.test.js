import assert from 'node:assert/strict';
import test from 'node:test';
import { passedBy } from '../src/passes.js';
import { finishGame, five, player, report, round, tablesWith, words, world } from './world.js';

const cards = (w) => w.chat.flatMap((m) => m.components).map(words).filter((c) => c.includes('🏁'));
// The fake Riot gives everyone the same rank, so each test sets who is where and refreshes only the one who played.
const start = (ranks) => {
  const w = world();
  for (const [id, lp] of Object.entries(ranks)) { player(w, id); w.db.prepare('UPDATE members SET lp = ? WHERE discord_id = ?').run(lp, id); }
  const real = globalThis.fetch;
  w.now = { ...ranks };
  globalThis.fetch = (url, init) => {
    const who = /entries\/by-puuid\/p-(\w+)/.exec(url)?.[1];
    if (who) w.lp = w.now[who];
    return real(url, init);
  };
  return w;
};

test('passes: climbing past someone is posted once, with the new rank and lead', async () => {
  const w = start({ ann: 40, bo: 55, cy: 99 });
  w.now.ann = 60;
  await Promise.all([five(w), five(w)]); // two runs at once
  await five(w);
  assert.equal(cards(w).length, 1);
  assert.match(cards(w)[0], /^## 🏁 <@ann> passed <@bo>\n\*\*Gold II, 60 LP\*\* · 5 LP ahead\n/);
  assert.ok(w.chat.every((m) => m.allowed_mentions.parse.length === 0)); // pings nobody
});

test('passes: two who keep swapping are posted once a day for each direction', async () => {
  const w = start({ ann: 40, bo: 55 });
  const swap = async (ann) => { w.now.ann = ann; await five(w); };
  await swap(60); await swap(40); await swap(60);
  assert.equal(cards(w).length, 1); // and nothing for falling behind
  w.now.bo = 70; await five(w);
  assert.match(cards(w).at(-1), /<@bo> passed <@ann>/);
  w.db.exec('UPDATE passes SET at = at - 86400001');
  w.now.ann = 80; await five(w);
  assert.equal(cards(w).length, 3);
});

test('passes: members who hide their results are left out, both ways', async () => {
  const w = start({ ann: 40, bo: 55, cy: 30 });
  await w.privacy('bo', 'hide');
  w.now.ann = 60; await five(w);
  w.now.bo = 90; await five(w);
  assert.deepEqual(cards(w), []);
  w.now.cy = 70; await five(w);
  assert.match(cards(w)[0], /<@cy> passed <@ann>\n/); // not bo
});

test('passes: noticed when a friend in the same game is refreshed early', async () => {
  const w = start({ ann: 40, bo: 55 });
  finishGame(w, 1, ['ann']);
  w.db.prepare("UPDATE members SET wins = 7, lp = 40 WHERE discord_id = 'bo'").run();
  w.db.prepare("INSERT INTO due (discord_id, games, score, since) VALUES ('bo', 10, 1, 1)").run();
  w.matches.NA1_1.info.participants.push({ ...w.matches.NA1_1.info.participants[0], puuid: 'p-bo' });
  w.now.ann = 60;
  await report(w);
  assert.match(cards(w)[0], /<@ann> passed <@bo>/);
});

test('passes: what counts', () => {
  const m = (id, tier, division, lp, games = 10) => ({ discord_id: id, tier, division, lp, wins: games, losses: 0 });
  const me = m('me', 'GOLD', 'I', 90), others = [me, m('a', 'GOLD', 'I', 95), m('b', 'PLATINUM', 'IV', 10), m('c', 'PLATINUM', 'III', 0), m('new', null, null, 0)];
  const names = (before, after) => passedBy(before, after, others).map((o) => o.discord_id);
  assert.deepEqual(names(me, m('me', 'PLATINUM', 'IV', 12, 11)), ['b', 'a']); // the best one first
  assert.deepEqual(names(me, m('me', 'PLATINUM', 'IV', 10, 11)), ['a']); // level with b is not past b
  assert.deepEqual(names(me, m('me', 'GOLD', 'II', 0, 11)), []);
  assert.deepEqual(names(m('me', null, null, 0), m('me', 'DIAMOND', 'I', 0)), []); // a first rank
  assert.deepEqual(names(me, m('me', 'DIAMOND', 'I', 0, 2)), []); // a new season
});

test('passes: unlinking deletes them, for either one', async () => {
  for (const who of ['ann', 'bo']) {
    const w = start({ ann: 40, bo: 55 });
    w.now.ann = 60; await round(w);
    assert.ok(tablesWith(w, `"${who}"`).includes('passes'));
    await w.unlink(who);
    assert.ok(!tablesWith(w, `"${who}"`).includes('passes'));
  }
});
