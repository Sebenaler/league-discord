import { discord } from './api.js';
import { balance, openWallet } from './gold.js';
import { GOLD, mention, option } from './ui.js';

// One mystery champion a day, the same for everyone. Gold by guesses used, which also sets the limit.
const PRIZES = [150, 125, 100, 75, 50, 25];
const TITLE_AFTER = 3, LETTER_AFTER = 5;

const USED = '(SELECT count(*) FROM guesses WHERE day = ?1 AND discord_id = ?2)';
// True while this guess still counts: some are left, it is new, and the puzzle is not solved.
const OPEN = `${USED} < ${PRIZES.length} AND NOT EXISTS
  (SELECT 1 FROM guesses WHERE day = ?1 AND discord_id = ?2 AND champion IN (?3, ?4))`;

const plain = (name) => name.toLowerCase().replace(/[^a-z]/g, ''); // so "kaisa" finds Kai'Sa
const count = (n) => `${n} guess${n === 1 ? '' : 'es'}`;
const resource = (c) => (['', 'None'].includes(c.resource) ? 'No resource' : c.resource);
// Not "melee" and "ranged": Lillia is melee at 325 and Rakan is ranged at 300.
const reach = (c) => (c.range > 325 ? 'Long range' : 'Short range');

function clues(c, answer) {
  const shared = c.tags.filter((t) => answer.tags.includes(t)).length;
  const all = shared === c.tags.length && shared === answer.tags.length;
  // An older champions.json does not have these fields.
  const compare = (field, text) => (c[field] === undefined || answer[field] === undefined ? []
    : [`${text(c) === text(answer) ? '✅' : '❌'} ${text(c)}`]);
  return [
    `${all ? '✅' : shared ? '🟨' : '❌'} ${c.tags.join('/')}`,
    ...compare('resource', resource), ...compare('range', reach),
    plain(answer.name) < plain(c.name) ? '⬆️ Earlier' : '⬇️ Later',
  ].join(' · ');
}

export function createGuess(ids, champions) {
  const byKey = new Map(champions.map((c) => [c.key, c]));

  // Suggests from the full list only, so it cannot hint at the answer.
  function suggest(env, i) {
    const typed = plain(option(i, 'champion') ?? '');
    const found = champions.filter((c) => plain(c.name).includes(typed))
      .sort((a, b) => plain(b.name).startsWith(typed) - plain(a.name).startsWith(typed));
    return Response.json({ type: 8, data: { choices: found.slice(0, 25).map(({ name }) => ({ name, value: name })) } });
  }

  const guessesToday = (env, day, user) =>
    env.DB.prepare('SELECT champion FROM guesses WHERE day = ? AND discord_id = ? ORDER BY rowid').bind(day, user);

  // Picks today's champion if nobody has yet, then reads it back, so everyone gets the same one.
  async function load(env, day, user) {
    const [, puzzle, mine] = await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO puzzles SELECT ?1, value FROM json_each(?2)
        ORDER BY value IN (SELECT champion FROM puzzles WHERE day >= date(?1, '-30 days')), random() LIMIT 1`)
        .bind(day, JSON.stringify([...byKey.keys()])),
      env.DB.prepare('SELECT champion FROM puzzles WHERE day = ?').bind(day),
      guessesToday(env, day, user),
    ]);
    return { answer: byKey.get(puzzle.results[0].champion), guesses: mine.results };
  }

  function progress(day, answer, guesses, note) {
    const used = guesses.length;
    const solved = guesses.some((g) => g.champion === answer.key);
    const over = solved || used >= PRIZES.length;
    const lines = guesses.map(({ champion }, n) => {
      const c = byKey.get(champion);
      return `${n + 1}. **${c.name}** · ${c === answer ? '🎉 Correct' : clues(c, answer)}`;
    });
    const hints = over ? [] : [
      used >= TITLE_AFTER && `💡 Title: **${answer.title}**`,
      used >= LETTER_AFTER && `💡 First letter: **${answer.name[0]}**`,
    ].filter(Boolean);
    const status = solved ? `You solved it in ${count(used)}.`
      : over ? `Out of guesses. It was **${answer.name}**, ${answer.title}.`
        : `${count(PRIZES.length - used)} left. Solving it now pays ${PRIZES[used]} gold.`;
    const next = Date.parse(day) / 1000 + 86_400;
    return { embeds: [{
      title: 'Guess the Champion', color: GOLD,
      description: [note, lines.join('\n'), hints.join('\n'), `${status}\nNext champion <t:${next}:R>.`].filter(Boolean).join('\n\n'),
      footer: { text: '✅ same · 🟨 partly · ❌ different. Earlier and Later: where the answer is in the alphabet.' },
    }] };
  }

  async function play(env, i) {
    const user = i.member.user.id;
    const day = new Date().toISOString().slice(0, 10);
    const typed = option(i, 'champion');
    const { answer, guesses } = await load(env, day, user);
    if (typed === undefined) {
      return progress(day, answer, guesses, guesses.length ? '' : 'Use `/guess` with a champion to start. Everyone gets the same one each day.');
    }
    const c = champions.find((x) => plain(x.name) === plain(typed));
    if (!c) return { content: 'There is no champion with that name, so no guess was used. Pick one from the list.' };

    // The prize goes first, because it checks that the guess is not there yet. Together in
    // one transaction, two guesses at once cannot both be paid or go over the limit.
    const guess = [day, user, c.key, answer.key];
    const solves = c === answer;
    const saved = await env.DB.batch([
      ...(solves ? [openWallet(env, user),
        env.DB.prepare(`UPDATE wallets SET gold = gold + json_extract(?5, '$[' || ${USED} || ']') WHERE discord_id = ?2 AND ${OPEN}`)
          .bind(...guess, JSON.stringify(PRIZES))] : []),
      env.DB.prepare(`INSERT INTO guesses SELECT ?1, ?2, ?3 WHERE ${OPEN}`).bind(...guess),
      guessesToday(env, day, user),
    ]);
    const now = saved.at(-1).results;
    if (!saved.at(-2).meta.changes) {
      const open = now.length < PRIZES.length && !now.some((g) => g.champion === answer.key);
      return progress(day, answer, now, open ? `You already guessed **${c.name}**, so no guess was used.` : '');
    }
    if (!solves) return progress(day, answer, now);
    await discord(env, 'POST', `/channels/${ids.chatChannelId}/messages`, {
      content: `🧩 ${mention(user)} solved today's \`/guess\` in ${count(now.length)}.`, allowed_mentions: { parse: [] },
    }).catch((e) => console.error(e.message));
    return progress(day, answer, now, `+${PRIZES[now.length - 1]} gold! You now have ${await balance(env, user)}.`);
  }

  return { play, suggest };
}
