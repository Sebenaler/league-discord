import assert from 'node:assert/strict';
import test from 'node:test';
import { player, saveGame, world } from './world.js';

const linked = (...who) => { const w = world(); for (const id of who) player(w, id); return w; };
let id = 0;
// Games both played on one team, each with the given result.
const together = (w, a, b, wins, losses, mine = {}, theirs = {}) => {
  for (let n = 0; n < wins + losses; n++) {
    const win = Number(n < wins);
    saveGame(w, ++id, a, { win, lp: win ? 20 : -15, ...mine });
    saveGame(w, id, b, { win, lp: win ? 20 : -15, ...theirs });
  }
};
const duo = async (w, user, friend) => (await w.cmd(user, 'duo', friend && { friend })).data;
const shown = (data) => {
  assert.equal(data.flags, undefined, 'posted publicly');
  assert.deepEqual(data.allowed_mentions, { parse: [] });
  return data.embeds[0].description;
};
const whispered = (data, expected) => {
  assert.equal(data.flags, 64);
  assert.match(data.content, expected);
};

test('duo: shows record, LP, best champions and a verdict without calling Riot', async () => {
  const w = linked('u1', 'u2');
  together(w, 'u1', 'u2', 2, 0, {}, { champion: 9999 }); // too new to be listed
  together(w, 'u1', 'u2', 1, 0, { champion: 9999 });
  const before = w.calls;
  assert.equal(shown(await duo(w, 'u1', 'u2')), ['<@u1> and <@u2>', '**3 games** · 3W 0L · 100% win rate', '**+120 LP** combined',
    'Best champions: <@u1> on **Ahri**, <@u2> on **a new champion** · 2W 0L', '*Never queue apart again.*'].join('\n'));
  assert.equal(w.calls - before, 2); // both are database queries
  assert.match(shown(await duo(w, 'u2', 'u1')), /<@u2> on \*\*a new champion\*\*, <@u1> on \*\*Ahri\*\*/);
});

test('duo: only counts games on the same team', async () => {
  const w = linked('u1', 'u2', 'u3');
  saveGame(w, ++id, 'u1');
  saveGame(w, id, 'u2', { team: 200, win: 0 });
  saveGame(w, ++id, 'u1'); // without them
  whispered(await duo(w, 'u1', 'u2'), /No ranked Solo\/Duo games with <@u2> on your team yet/);
  together(w, 'u1', 'u2', 1, 0);
  together(w, 'u1', 'u3', 3, 0);
  assert.match(shown(await duo(w, 'u1', 'u2')), /\*\*1 game\*\* · 1W 0L/);
  for (let n = 0; n < 5; n++) { saveGame(w, ++id, 'u2'); saveGame(w, id, 'u3', { team: 200, win: 0 }); }
  whispered(await duo(w, 'u1'), /No duos to rank yet/);
});

test('duo: the verdict depends on the win rate and needs 3 games', async () => {
  for (const [wins, losses, verdict] of [[2, 0, /Too early/], [2, 1, /Never queue apart/], [2, 2, /It works/], [2, 3, /Great friends/], [1, 3, /board game/]]) {
    const w = linked('u1', 'u2');
    together(w, 'u1', 'u2', wins, losses);
    assert.match(shown(await duo(w, 'u1', 'u2')), verdict);
  }
});

test('duo: the best champions have the most wins, then the best win rate', async () => {
  const w = linked('u1', 'u2');
  together(w, 'u1', 'u2', 1, 0, { champion: 1 });
  together(w, 'u1', 'u2', 2, 2, { champion: 2 });
  together(w, 'u1', 'u2', 2, 1);
  assert.match(shown(await duo(w, 'u1', 'u2')), /<@u1> on \*\*Ahri\*\*, .* · 2W 1L/);
});

test('duo: says when LP is only partly known, and leaves it out when none is', async () => {
  const w = linked('u1', 'u2');
  together(w, 'u1', 'u2', 0, 1, { lp: null }, { lp: null });
  const lost = shown(await duo(w, 'u1', 'u2'));
  assert.doesNotMatch(lost, /LP|Best champions/);
  together(w, 'u1', 'u2', 0, 1, { lp: null });
  assert.match(shown(await duo(w, 'u1', 'u2')), /\*\*-15 LP\*\* combined \(some games unknown\)/);
});

test('duo: clear private messages when there is nothing to show', async () => {
  const w = linked('u1', 'u2');
  together(w, 'u1', 'u2', 5, 0);
  whispered(await duo(w, 'u1', 'u1'), /cannot duo with yourself/);
  whispered(await duo(w, 'u9', 'u1'), /Link your League account/);
  const res = await w.send({ guild_id: 'g', token: 't', type: 2, member: { user: { id: 'u1' } },
    data: { name: 'duo', options: [{ name: 'friend', value: 'b1' }], resolved: { users: { b1: { bot: true } } } } });
  whispered((await res.json()).data, /Bots do not play/);
  const unlinked = (await duo(w, 'u1', 'u9')).content;
  await w.privacy('u2', 'hide');
  const hidden = await duo(w, 'u1', 'u2');
  whispered(hidden, /their results are not available/);
  assert.equal(hidden.content, unlinked.replace('u9', 'u2')); // does not say which it is
  whispered(await duo(w, 'u2', 'u1'), /Your results are hidden/);
});

test('duo: lists each of the best duos once, by win rate and then games', async () => {
  const w = linked('u1', 'u2', 'u3', 'u4');
  whispered(await duo(w, 'u1'), /at least 5 ranked/);
  together(w, 'u2', 'u1', 3, 2);
  together(w, 'u3', 'u1', 6, 4);
  together(w, 'u2', 'u3', 5, 0);
  together(w, 'u3', 'u4', 4, 0); // too few
  assert.deepEqual(shown(await duo(w, 'u4')).split('\n'), ['**1.** <@u2> and <@u3>: **100%** · 5W 0L',
    '**2.** <@u1> and <@u3>: **60%** · 6W 4L', '**3.** <@u1> and <@u2>: **60%** · 3W 2L']);
});

test('duo: hidden and unlinked members are never listed, and the list stops at 10', async () => {
  const w = linked('u1', 'u2', 'u3');
  together(w, 'u1', 'u2', 5, 0);
  together(w, 'u1', 'u3', 5, 0);
  together(w, 'u1', 'gone', 5, 0);
  await w.privacy('u2', 'hide');
  assert.equal(shown(await duo(w, 'u1')), '**1.** <@u1> and <@u3>: **100%** · 5W 0L');
  for (let n = 10; n < 21; n++) { player(w, `u${n}`); together(w, 'u1', `u${n}`, 5, 0); }
  assert.equal(shown(await duo(w, 'u1')).split('\n').length, 10);
});
