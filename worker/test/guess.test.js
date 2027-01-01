import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { app as plainApp, ids, lastReply, setGold, tablesWith, world } from './world.js';

const champion = (key, name, tags, resource, range) => ({ key, id: name.replace(/\W/g, ''), name, title: `the Title of ${key}`, tags, resource, range });
const list = [
  champion(1, 'Ahri', ['Mage', 'Assassin'], 'Mana', 550),
  champion(2, 'Annie', ['Mage'], 'Mana', 625),
  champion(3, 'Garen', ['Fighter', 'Tank'], 'None', 175),
  champion(4, "Kai'Sa", ['Marksman'], 'Mana', 525),
  champion(5, 'Lux', ['Mage', 'Support'], 'Mana', 550),
  champion(6, 'Syndra', ['Mage'], 'Mana', 550),
  champion(7, "Vel'Koz", ['Mage', 'Support'], 'Mana', 525),
  champion(8, 'Zed', ['Assassin'], 'Energy', 125),
];
const today = () => new Date().toISOString().slice(0, 10);
const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const hex = (b) => Buffer.from(b).toString('hex');
const publicKey = hex(await crypto.subtle.exportKey('raw', keys.publicKey));

// The shared world, but with its own list of champions. answer: today's champion, or null to let the bot pick.
function game({ champions = list, answer = 5 } = {}) {
  const w = world();
  const app = createApp({ ...ids, publicKey }, champions);
  if (answer) w.db.prepare('INSERT INTO puzzles VALUES (?, ?)').run(today(), answer);
  const send = async (user, type, options) => {
    const body = JSON.stringify({ type, guild_id: 'g', token: 't', member: { user: { id: user } }, data: { name: 'guess', options } });
    const at = String(Math.floor(Date.now() / 1000));
    const sig = await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(at + body));
    const waits = [];
    const res = await app.fetch(new Request('https://x', { method: 'POST', body,
      headers: { 'X-Signature-Ed25519': hex(sig), 'X-Signature-Timestamp': at } }), w.env, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
    return res.json();
  };
  w.guess = async (user, name) => {
    w.ack = await send(user, 2, name === undefined ? [] : [{ name: 'champion', value: name }]);
    return lastReply(w) ?? w.replies.at(-1).embeds[0].description;
  };
  w.suggest = async (typed) => (await send('u1', 4, [{ name: 'champion', value: typed, focused: true }])).data.choices.map((c) => c.name);
  w.used = (user) => w.db.prepare('SELECT count(*) AS n FROM guesses WHERE discord_id = ?').get(user).n;
  w.answer = () => w.db.prepare('SELECT champion FROM puzzles WHERE day = ?').get(today())?.champion;
  return w;
}

test('guess: suggests at most 25 names, without the database or a hint at the answer', async () => {
  const w = game();
  assert.deepEqual(await w.suggest('a'), ['Ahri', 'Annie', 'Garen', "Kai'Sa", 'Syndra']);
  assert.deepEqual(await w.suggest('KAIS'), ["Kai'Sa"]);
  assert.deepEqual(await w.suggest('nobody'), []);
  assert.equal(w.calls, 0);
  const many = game({ champions: Array.from({ length: 170 }, (_, n) => champion(n + 1, `Name${n}`, ['Mage'])) });
  assert.equal((await many.suggest('')).length, 25);
});

test('guess: everyone gets the same random champion, and recent ones are skipped', async () => {
  const w = game({ answer: null });
  for (const c of list.slice(0, 6)) w.db.prepare("INSERT INTO puzzles VALUES (date('now', ?), ?)").run(`-${c.key} days`, c.key);
  w.db.exec("INSERT INTO puzzles VALUES (date('now', '-31 days'), 7)");
  w.db.exec("INSERT INTO puzzles VALUES (date('now', '-30 days'), 8)");
  await Promise.all([w.guess('u1'), w.guess('u2')]);
  assert.equal(w.answer(), 7);
  const picked = new Set();
  for (let n = 0; n < 60; n++) {
    const fresh = game({ answer: null });
    await fresh.guess('u1');
    picked.add(fresh.answer());
  }
  assert.ok(picked.size > 1);
});

test('guess: still works when every champion was used lately', async () => {
  const w = game({ answer: null, champions: [list[0]] });
  w.db.exec("INSERT INTO puzzles VALUES (date('now', '-1 day'), 1)");
  await w.guess('u1');
  assert.equal(w.answer(), 1);
});

test('guess: each wrong guess gives clues, hints unlock, and only the guesser sees them', async () => {
  const w = game(); // Lux
  assert.match(await w.guess('u1'), /6 guesses left. Solving it now pays 150 gold.\nNext champion <t:\d+:R>/);
  assert.equal(w.ack.data.flags, 64);
  assert.match(await w.guess('u1', 'Ahri'), /1\. \*\*Ahri\*\* · 🟨 Mage\/Assassin · ✅ Mana · ✅ Long range · ⬇️ Later/);
  assert.match(await w.guess('u1', 'zed'), /2\. \*\*Zed\*\* · ❌ Assassin · ❌ Energy · ❌ Short range · ⬆️ Earlier/);
  assert.doesNotMatch(await w.guess('u1'), /Title|First letter/);
  const third = await w.guess('u1', 'velkoz');
  assert.match(third, /3\. \*\*Vel'Koz\*\* · ✅ Mage\/Support/);
  assert.match(third, /Title: \*\*the Title of 5/);
  await w.guess('u1', 'Garen');
  const fifth = await w.guess('u1', 'Annie');
  assert.match(fifth, /First letter: \*\*L\*\*[^]*1 guess left. Solving it now pays 25 gold/);
  assert.doesNotMatch(fifth, /Lux/);
  assert.equal(await w.guess('u1'), fifth);
  assert.equal(w.chat.length, 0);
});

test('guess: works with a champion list that has no resource or range', async () => {
  const w = game({ champions: list.map(({ resource, range, ...c }) => c) });
  assert.match(await w.guess('u1', 'Ahri'), /\*\*Ahri\*\* · 🟨 Mage\/Assassin · ⬇️ Later/);
});

test('guess: repeats and unknown names are free, and six wrong guesses reveal the answer', async () => {
  const w = game();
  await w.guess('u1', 'Ahri');
  assert.match(await w.guess('u1', 'Ahri'), /already guessed \*\*Ahri\*\*/);
  assert.match(await w.guess('u1', 'Teemo'), /no champion with that name/);
  assert.match(await w.guess('u1', '!?'), /no champion with that name/);
  assert.equal(w.used('u1'), 1);
  for (const name of ['Annie', 'Garen', "Kai'Sa", 'Syndra']) assert.doesNotMatch(await w.guess('u1', name), /Lux/);
  assert.match(await w.guess('u1', 'Zed'), /Out of guesses. It was \*\*Lux\*\*/);
  assert.match(await w.guess('u1', 'Lux'), /Out of guesses/);
  assert.equal(w.used('u1'), 6);
  assert.equal(w.gold('u1'), 500); // a new wallet, and no prize
  assert.equal(w.chat.length, 0);
});

test('guess: fewer guesses pay more, and chat does not learn the champion', async () => {
  const wrong = ['Ahri', 'Annie', 'Garen', 'Syndra', 'Zed'];
  for (const [n, prize] of [150, 125, 100, 75, 50, 25].entries()) {
    const w = game();
    setGold(w, 'u1', 10);
    for (const name of wrong.slice(0, n)) await w.guess('u1', name);
    const reply = await w.guess('u1', 'Lux');
    assert.ok(reply.includes(`+${prize} gold! You now have ${10 + prize}.`), reply);
    assert.equal(w.gold('u1'), 10 + prize);
    assert.deepEqual(w.chat, [{ content: `🧩 <@u1> solved today's \`/guess\` in ${n + 1} guess${n ? 'es' : ''}.`, allowed_mentions: { parse: [] } }]);
    assert.match(await w.guess('u1', 'Zed'), /You solved it in/);
    await w.guess('u1', 'Lux');
    assert.equal(w.gold('u1'), 10 + prize);
    assert.equal(w.chat.length, 1);
  }
});

test('guess: guesses sent together are paid once and stay within the limit', async () => {
  const w = game();
  await Promise.all([w.guess('u1', 'Lux'), w.guess('u1', 'Lux'), w.guess('u1', 'Lux')]);
  assert.equal(w.gold('u1'), 650); // no League account, and a new wallet starts with 500
  assert.equal(w.chat.length, 1);
  for (const name of ['Ahri', 'Annie', 'Garen', 'Syndra', 'Zed']) await w.guess('u2', name);
  await Promise.all([w.guess('u2', "Kai'Sa"), w.guess('u2', "Vel'Koz"), w.guess('u2', 'Lux')]);
  assert.equal(w.used('u2'), 6);
  assert.equal(w.gold('u2'), w.chat.length === 2 ? 525 : 500);
});

test('guess: the prize stands when chat cannot be reached', async () => {
  const w = game();
  w.chatFails = true;
  assert.match(await w.guess('u1', 'Lux'), /\+150 gold/);
  assert.equal(w.gold('u1'), 650);
});

test('guess: a new day is a new puzzle, and old rows are removed each week', async () => {
  const w = game();
  await w.guess('u1', 'Lux');
  w.db.exec("UPDATE guesses SET day = date('now', '-2 days'); UPDATE puzzles SET day = date('now', '-2 days')");
  w.db.exec("INSERT INTO puzzles VALUES (date('now', '-40 days'), 1)");
  assert.match(await w.guess('u1'), /6 guesses left/);
  await w.guess('u1', list.find((c) => c.key !== w.answer()).name);
  await plainApp.scheduled({ cron: '0 18 * * MON' }, w.env);
  assert.equal(w.used('u1'), 1);
  assert.equal(w.db.prepare('SELECT count(*) AS n FROM puzzles').get().n, 2);
});

test('guess: unlinking everything deletes guesses, and replaying does not add up gold', async () => {
  const w = game();
  await w.guess('u1', 'Ahri');
  await w.unlink('u1');
  assert.equal(w.used('u1'), 1);
  for (let n = 0; n < 3; n++) {
    await w.guess('u1', 'Lux');
    assert.equal(w.gold('u1'), n ? 650 : 625);
    await w.unlink('u1', true);
    assert.deepEqual(tablesWith(w, 'u1'), []);
  }
});
