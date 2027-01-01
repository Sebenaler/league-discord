// Games being played right now. Riot answers for one player at a time, and only once the game has started.
import { getLiveGame } from './api.js';

// Riot's basic key allows 100 calls in two minutes, and the timers need some of them. So everyone who
// opens the page within a minute gets the same answer, and with more members than this, they take turns.
export const CHECKS = 20;
const KEEP = 60_000;
export const RANKED_5S = 710; // not in Riot's public list of queues, so taken from real games
const QUEUES = {
  400: 'Normal Draft', 420: 'Ranked Solo/Duo', 440: 'Ranked Flex', 450: 'ARAM', 480: 'Swiftplay',
  490: 'Quickplay', 700: 'Clash', [RANKED_5S]: 'Ranked 5s', 1700: 'Arena', 2400: 'ARAM: Mayhem',
};

const side = (p) => (p.teamId === 100 ? 'blue' : 'red');

// describe: turns a row of members into what the website may see.
export function createLive(champion, describe) {
  function game(g, members) {
    const shown = (p) => { const m = members.get(p.puuid); return m && !m.hidden ? m : null; };
    const sides = new Set(g.participants.filter(shown).map(side));
    return {
      id: `${g.platformId}_${g.gameId}`, queue: QUEUES[g.gameQueueConfigId] ?? 'Other mode',
      startedAt: g.gameStartTime || null, // null: still loading
      bans: g.bannedChampions.filter((b) => b.championId > 0).map((b) => ({ side: side(b), champion: champion(b.championId) })),
      players: g.participants.map((p) => {
        const m = shown(p);
        // Everyone else is only a champion, except opponents in Ranked 5s, where the game shows names too.
        // Never a member who hides their results, or a player whose name Riot hides.
        const named = g.gameQueueConfigId === RANKED_5S && sides.has(side(p) === 'blue' ? 'red' : 'blue')
          && p.puuid && !members.has(p.puuid) && p.riotId?.includes('#');
        return { side: side(p), champion: champion(p.championId), member: m && describe(m), name: named ? p.riotId : null };
      }),
    };
  }

  // Kept in memory. Cloudflare may run a few copies of the bot or restart it, and then it asks again sooner.
  let last = null;

  // complete is false if Riot did not answer for everyone, so an empty list may be wrong.
  return async function live(env) {
    if (last && Date.now() - last.at < KEEP) return last.answer;
    const { results } = await env.DB.prepare(`SELECT *, discord_id IN (SELECT discord_id FROM hide_live) AS hidden
      FROM members ORDER BY checked_at`).all();
    const members = new Map(results.map((m) => [m.puuid, m]));
    const answers = await Promise.allSettled(
      results.filter((m) => !m.hidden).slice(0, CHECKS).map((m) => getLiveGame(env, m.puuid)));
    const failed = answers.filter((a) => a.status === 'rejected');
    for (const { reason } of failed) console.error(reason.message);
    // Friends in the same game get the same answer, so keep one of each.
    const games = new Map(answers.filter((a) => a.value).map(({ value: g }) => [g.gameId, game(g, members)]));
    last = { at: Date.now(), answer: { games: [...games.values()], complete: failed.length === 0 } };
    return last.answer;
  };
}
