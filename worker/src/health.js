import { discord } from './api.js';
import { mention } from './ui.js';

// How many failures in a row before staff are told, so brief hiccups stay quiet.
const JOBS = {
  riot: { limit: 3, bad: 'Riot is rejecting the API key, so ranks and results have stopped updating. Get a new key at <https://developer.riotgames.com> and replace it using the steps in the README.', good: 'Riot is accepting the API key again.' },
  refresh: { limit: 3, bad: 'The leaderboard refresh is not working.', good: 'The leaderboard refresh is working again.' },
  results: { limit: 3, bad: 'Posting match results is not working.', good: 'Match results are working again.' },
  channels: { limit: 1, bad: 'A channel the bot needs was deleted:', good: 'Every channel the bot needs is there again.' },
  weekly: { limit: 1, bad: 'The weekly recap failed.', good: 'The weekly recap is working again.' },
};
// Cloudflare can stop a run before it can report anything, so the two frequent timers watch each other.
const WATCHED = ['refresh', 'results'];
const SILENT = 20 * 60_000;

const isKeyError = (e) => e?.service === 'Riot' && [401, 403].includes(e.status);

export function createHealth(ids) {
  // Runs a timer's work and records how it went. `note` lets the work report each Riot lookup.
  async function watch(env, job, work) {
    let ok = 0, failed = 0, keyRejected = false, error = null, gone = null;
    const note = {
      ok: () => { ok++; },
      fail: (e) => {
        failed++;
        error = e;
        keyRejected ||= isKeyError(e);
      },
      gone: (names) => { gone = names; },
    };
    let thrown = null;
    try {
      await work(note);
    } catch (e) {
      thrown = error = e;
      keyRejected ||= isKeyError(e);
    }
    const outcomes = { [job]: keyRejected || !(thrown || (failed && !ok)) };
    if (keyRejected) outcomes.riot = false;
    else if (ok) outcomes.riot = true;
    if (gone) outcomes.channels = !gone.length;
    try {
      await record(env, outcomes, error, gone);
    } catch (e) {
      console.error(`health: ${e.message}`);
    }
    if (thrown) throw thrown; // still shows as an error in Cloudflare
  }

  async function record(env, outcomes, error, gone) {
    const now = Date.now();
    const { results } = await env.DB.prepare('SELECT * FROM health').all();
    const before = Object.fromEntries(results.map((r) => [r.job, r]));
    const saves = Object.entries(outcomes).map(([job, good]) => env.DB.prepare(good
      ? 'INSERT INTO health (job, last_ok) VALUES (?1, ?2) ON CONFLICT (job) DO UPDATE SET fails = 0, last_ok = ?2'
      : 'INSERT INTO health (job, fails, last_ok) VALUES (?1, 1, ?2) ON CONFLICT (job) DO UPDATE SET fails = fails + 1').bind(job, now));

    const news = [];
    for (const [job, { limit }] of Object.entries(JOBS)) {
      const row = before[job] ?? { fails: 0, alerted: 0, last_ok: now };
      const good = outcomes[job];
      const silent = good === undefined && WATCHED.includes(job) && now - row.last_ok > SILENT;
      if (good && row.alerted) news.push({ job, bad: false });
      else if (!row.alerted && (silent || (good === false && row.fails + 1 >= limit))) news.push({ job, bad: true, silent });
    }
    // Only the run that changes `alerted` sends the message, so overlapping timers report once.
    const changed = await env.DB.batch([...saves, ...news.map((n) => env.DB
      .prepare('UPDATE health SET alerted = ?1 WHERE job = ?2 AND alerted != ?1').bind(n.bad ? 1 : 0, n.job))]);
    const mine = news.filter((n, i) => changed[saves.length + i].meta.changes);
    if (!mine.length) return;

    const anyBad = mine.some((n) => n.bad);
    const lines = mine.map(({ job, bad, silent }) => {
      if (!bad) return `✅ ${JOBS[job].good}`;
      const why = silent ? 'It has not finished a run in 20 minutes. Check the Worker\'s logs in Cloudflare.'
        : job === 'channels' ? `${gone.join(', ')}. Create it again, then follow "Replace a deleted channel" in the README.`
        : job !== 'riot' && error ? `\`${String(error.message).replaceAll('`', "'").slice(0, 200)}\`` : '';
      return `⚠️ ${JOBS[job].bad} ${why}`.trim();
    });
    try {
      await discord(env, 'POST', `/channels/${ids.staffChannelId}/messages`, {
        content: `${anyBad ? `${mention(ids.ownerId)}\n` : ''}${lines.join('\n')}`,
        allowed_mentions: { users: anyBad ? [ids.ownerId] : [] },
      });
    } catch (e) {
      // Nobody was told, so let the next run try again.
      await env.DB.batch(mine.map((n) => env.DB.prepare('UPDATE health SET alerted = ? WHERE job = ?').bind(n.bad ? 0 : 1, n.job)));
      throw e;
    }
  }

  // A deleted channel only fails when there is something to post, so look for it instead.
  async function checkChannels(env, note) {
    try {
      const there = new Set((await discord(env, 'GET', `/guilds/${ids.guildId}/channels`)).map((c) => c.id));
      note.gone(Object.entries({
        leaderboard: ids.leaderboardChannelId, 'match results': ids.resultsChannelId, 'main chat': ids.chatChannelId,
        'looking for group': ids.lfgChannelId, 'staff chat': ids.staffChannelId,
      }).filter(([, id]) => !there.has(id)).map(([name]) => name));
    } catch (e) {
      console.error(e.message);
    }
  }

  return { watch, checkChannels };
}
