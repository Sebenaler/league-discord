import { mention, pick } from './ui.js';

const isMilestone = (n) => [3, 5, 7].includes(n) || (n >= 10 && n % 5 === 0);

// Works out the streak after a game. `total` is the season's wins and losses including it.
export function nextStreak(before, won, total) {
  const same = won ? 'wins' : 'losses';
  const other = won ? 'losses' : 'wins';
  // Already counted, when several games were found together.
  if (before && total.wins === before.wins && total.losses === before.losses && Math.sign(before.streak) === (won ? 1 : -1)) return before;
  const added = before ? total[same] - before[same] : 1;
  // If the other total moved too, games were missed and their order is unknown: start again.
  const unbroken = before && added >= 1 && total[other] === before[other];
  const running = unbroken && Math.sign(before.streak) === (won ? 1 : -1) ? Math.abs(before.streak) : 0;
  const length = unbroken ? running + added : 1;
  return { streak: won ? length : -length, wins: total.wins, losses: total.losses };
}

// Returns a message if the streak has just reached or passed a milestone, or null.
export function streakAlert(id, before, after) {
  const length = Math.abs(after.streak);
  const from = before && Math.sign(before.streak) === Math.sign(after.streak) ? Math.abs(before.streak) : 0;
  let reached = false;
  for (let n = from + 1; n <= length; n++) reached ||= isMilestone(n);
  if (!reached) return null;
  return after.streak > 0
    ? `🔥 ${mention(id)} has won **${length} in a row**. ${pick(['Someone stop them.', 'Duo invites incoming.', 'Smurf allegations pending.'])}`
    : `🧊 ${mention(id)} has lost **${length} in a row**. ${pick(['Maybe an ARAM?', 'The next one is the turnaround.', 'Losers queue is real.'])}`;
}
