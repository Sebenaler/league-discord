import { mention } from './ui.js';

// Fewer games than this cannot win, so one bad game is not enough.
const MIN_GAMES = 3;
const MIN_WINS_TOGETHER = 2; // for Carried by Friends
const WEEK = 7 * 86_400_000;

// The highest score wins. At most one person holds each award, so they add little text to the leaderboard.
const AWARDS = [
  { name: '💀 Most Deaths', score: (p) => p.deaths, value: (p) => `${p.deaths.toFixed(1)} deaths per game` },
  { name: '🙈 Ward Hater', score: (p) => -p.vision, value: (p) => `${p.vision.toFixed(1)} vision score per minute` },
  { name: '🌾 CS Goblin', score: (p) => p.cs, value: (p) => `${p.cs.toFixed(1)} CS per minute` },
  { name: '🎒 Carried by Friends', score: (p) => -p.kda, value: (p) => `${p.kda.toFixed(1)} KDA in ${p.together} wins with friends`,
    qualifies: (p) => p.together >= MIN_WINS_TOGETHER },
];

// One row per member who played this week. together: wins with another member on the same team. kda: in those wins.
// The order settles ties: more games first, then the older Discord account.
export const weekStats = (env) => env.DB.prepare(`SELECT discord_id, COUNT(*) AS games, AVG(deaths) AS deaths,
    SUM(vision) * 60.0 / SUM(seconds) AS vision, SUM(cs) * 60.0 / SUM(seconds) AS cs, SUM(together) AS together,
    SUM(together * (kills + assists)) * 1.0 / MAX(1, SUM(together * deaths)) AS kda
  FROM (SELECT *, win AND COUNT(*) OVER (PARTITION BY match_id, team) > 1 AS together FROM shown_games WHERE ended_at > ?)
  GROUP BY discord_id ORDER BY games DESC, LENGTH(discord_id), discord_id`).bind(Date.now() - WEEK);

// Returns [{ id, name, value }]. Someone wins a second award only if nobody else qualifies for it.
export function pickAwards(stats) {
  const winners = new Set();
  return AWARDS.flatMap(({ name, score, value, qualifies = (p) => p.games >= MIN_GAMES }) => {
    const ranked = stats.filter(qualifies).sort((a, b) => score(b) - score(a));
    const winner = ranked.find((p) => !winners.has(p.discord_id)) ?? ranked[0];
    if (!winner) return [];
    winners.add(winner.discord_id);
    return [{ id: winner.discord_id, name, value: value(winner) }];
  });
}

export const awardField = ({ id, name, value }) => ({ name, value: `${mention(id)}: ${value}` });

// Replaces last week's awards. Skips anyone who unlinked since they were picked.
export const saveAwards = (env, awards) => [
  env.DB.prepare('DELETE FROM awards'),
  ...awards.map((a) => env.DB.prepare('INSERT INTO awards (discord_id, award) SELECT discord_id, ? FROM members WHERE discord_id = ?')
    .bind(a.name, a.id)),
];

export const shownAwards = (env) => env.DB
  .prepare('SELECT * FROM awards WHERE discord_id NOT IN (SELECT discord_id FROM hide_live) ORDER BY rowid');
