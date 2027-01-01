import assert from 'node:assert/strict';
import test from 'node:test';
import { ContainerBuilder } from 'discord.js';
import { add, finishGame, player, round, saveGame, words, world } from './world.js';

const rename = (w, id, name) => w.db.prepare('UPDATE members SET riot_id = ? WHERE discord_id = ?').run(name, id);
// Checks what every public card must satisfy, then returns its text.
const shown = ({ type, data }) => {
  assert.equal(type, 4);
  assert.equal(data.flags, 1 << 15); // public, and layout-based
  assert.deepEqual(data.allowed_mentions, { parse: [] });
  assert.equal(data.components.length, 1);
  new ContainerBuilder(data.components[0]).toJSON(); // throws if invalid
  const text = words(data);
  assert.ok(text.length <= 4000);
  return text;
};
const whispered = ({ data }) => { assert.equal(data.flags, 64); return data.content; };

test('profile: shows your own card from one database call', async () => {
  const w = world();
  player(w, 'u1');
  rename(w, 'u1', 'Test_*Player*#NA1');
  w.db.exec(`UPDATE members SET avatar = 'https://x.co/a.png';
    INSERT INTO week_start VALUES ('u1', 1405, 8);
    INSERT INTO streaks VALUES ('u1', 3, 6, 4);
    INSERT INTO titles VALUES ('u1', 'silly', 1), ('u1', 'fancy', 0)`);
  for (let n = 1; n <= 12; n++) saveGame(w, n, 'u1', { ended_at: n, win: n > 9 ? 1 : 0, lp: n === 12 ? null : n > 9 ? 20 : -18 });
  saveGame(w, 13, 'someone else');
  w.calls = 0;
  const reply = await w.cmd('u1', 'profile');
  assert.equal(w.calls, 1);
  assert.equal(shown(reply), [
    '## Test\\_\\*Player\\*\\#NA1',
    '<@u1> · *Silly*',
    '<:g:1> **Gold II, 50 LP** · 60% win rate · 6W 4L',
    '+45 LP this week · 🔥 3 wins in a row',
    '### Last 10 games, newest first',
    '🟩🟩🟩🟥🟥🟥🟥🟥🟥🟥',
    '🟩 **Ahri** · 5/1/9',
    '🟩 **Ahri** · 5/1/9 · +20 LP',
    '🟩 **Ahri** · 5/1/9 · +20 LP',
    '🟥 **Ahri** · 5/1/9 · -18 LP',
    '🟥 **Ahri** · 5/1/9 · -18 LP',
    '### Most played in saved games',
    '**Ahri** · 12 games · 25% win rate · 5.0/1.0/9.0 average KDA',
  ].join('\n'));
  assert.match(JSON.stringify(reply), /x\.co\/a\.png/);
});

test('profile: shows another linked member, and not your own games', async () => {
  const w = world();
  player(w, 'u1'); player(w, 'u2');
  rename(w, 'u2', 'TestPlayer#NA1');
  saveGame(w, 1, 'u1');
  const text = shown(await w.cmd('u1', 'profile', { member: 'u2' }));
  assert.match(text, /TestPlayer/);
  assert.match(text, /No saved games yet/);
  assert.doesNotMatch(text, /u1|Ahri|Most played|in a row|this week/);
});

test('profile: the three most played champions, including ones too new to be listed', async () => {
  const w = world();
  player(w, 'u1');
  const play = (champion, games) => games.forEach((g, n) => saveGame(w, `${champion}-${n}`, 'u1', { champion, ended_at: n, ...g }));
  play(103, [{ kills: 1, deaths: 2, assists: 3 }, { kills: 2, deaths: 2, assists: 4, win: 0 }, { kills: 2, deaths: 0, assists: 4 }]);
  play(9999, [{}, {}]);
  play(1, [{ ended_at: 50 }]);
  play(2, [{ ended_at: 1 }]);
  const top = shown(await w.cmd('u1', 'profile')).split('saved games\n')[1].split('\n');
  assert.deepEqual(top, [
    '**Ahri** · 3 games · 67% win rate · 1.7/1.3/3.7 average KDA',
    '**New champion** · 2 games · 100% win rate · 5.0/1.0/9.0 average KDA',
    '**New champion** · 1 game · 100% win rate · 5.0/1.0/9.0 average KDA',
  ]);
});

test('profile: hidden results leave only what the leaderboard shows', async () => {
  const w = world();
  player(w, 'u1');
  saveGame(w, 1, 'u1');
  await w.privacy('u1', 'hide');
  w.db.exec("INSERT INTO week_start VALUES ('u1', 1460, 8); INSERT INTO streaks VALUES ('u1', 3, 6, 4)");
  for (const viewer of ['u1', 'u2']) {
    const text = shown(await w.cmd(viewer, 'profile', { member: 'u1' }));
    assert.match(text, /Gold II, 50 LP\*\* · 60% win rate · 6W 4L\n-10 LP this week\n-# This member hides their results\.$/);
  }
});

test('profile: unranked members work, with and without games', async () => {
  const w = world();
  add(w, 'u1');
  w.db.exec("UPDATE members SET division = NULL, lp = 0, wins = 0, losses = 0; INSERT INTO week_start VALUES ('u1', NULL, 0)");
  assert.match(shown(await w.cmd('u1', 'profile')), /<@u1>\n\*\*Unranked\*\*\n-# No saved games yet\.$/);
  saveGame(w, 1, 'u1', { lp: null });
  assert.match(shown(await w.cmd('u1', 'profile')), /\*\*Unranked\*\*\n### Last 1 game, newest first\n🟩\n/);
});

test('profile: a streak is left out while newer games are still being looked up', async () => {
  const w = world();
  player(w, 'u1');
  finishGame(w, 1, ['u1'], { win: false });
  await round(w);
  assert.match(shown(await w.cmd('u1', 'profile')), /🧊 1 loss in a row/);
  w.db.exec('UPDATE members SET wins = wins + 1');
  assert.doesNotMatch(shown(await w.cmd('u1', 'profile')), /in a row/);
});

test('profile: private answers for bots and for people who are not linked', async () => {
  const w = world();
  player(w, 'u1');
  assert.match(whispered(await w.cmd('u2', 'profile')), /You have not linked.*`\/link`/);
  assert.match(whispered(await w.cmd('u1', 'profile', { member: 'u2' })), /<@u2> has not linked/);
  const res = await w.send({ type: 2, guild_id: 'g', token: 't', member: { user: { id: 'u1' } },
    data: { name: 'profile', options: [{ name: 'member', value: 'b1' }], resolved: { users: { b1: { bot: true } } } } });
  assert.match(whispered(await res.json()), /Bots do not have/);
});

test('profile: nothing is left after unlinking', async () => {
  const w = world();
  player(w, 'u1');
  saveGame(w, 1, 'u1');
  await w.unlink('u1');
  assert.match(whispered(await w.cmd('u1', 'profile')), /not linked/);
  assert.equal(w.db.prepare('SELECT count(*) n FROM games').get().n, 0);
});

test('profile: the longest card fits Discord limits', async () => {
  const w = world();
  player(w, 'u1');
  rename(w, 'u1', `${'*'.repeat(16)}#${'_'.repeat(5)}`);
  w.db.exec("INSERT INTO week_start VALUES ('u1', 0, 0); INSERT INTO streaks VALUES ('u1', -40, 6, 4); INSERT INTO titles VALUES ('u1', 'fancy', 1)");
  for (let n = 0; n < 30; n++) saveGame(w, n, 'u1', { champion: n % 3, kills: 50, deaths: 50, assists: 50, lp: -100 });
  shown(await w.cmd('u1', 'profile'));
});

test('profile: shows a weekly award next to the shop title', async () => {
  const w = world();
  player(w, 'u1');
  w.db.exec("INSERT INTO titles VALUES ('u1', 'silly', 1); INSERT INTO awards VALUES ('u1', '🌾 CS Goblin')");
  assert.match(shown(await w.cmd('u1', 'profile')), /<@u1> · \*Silly · 🌾 CS Goblin\*/);
});
