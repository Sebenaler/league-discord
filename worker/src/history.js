// Saves today's rank, replacing any saved earlier today, so each day keeps its last one.
// It copies the members row, so run it after that is updated. Unranked days are skipped, and so are
// hidden members: a day's wins, losses and LP would give their results away.
// The puuid check skips anyone who linked a different account during this run.
export const saveDay = (env, m) => env.DB.prepare(`INSERT INTO rank_days (discord_id, day, tier, division, lp, wins, losses)
  SELECT discord_id, date('now'), tier, division, lp, wins, losses FROM members
    WHERE discord_id = ? AND puuid = ? AND tier IS NOT NULL AND discord_id NOT IN (SELECT discord_id FROM hide_live)
  ON CONFLICT (discord_id, day) DO UPDATE SET tier = excluded.tier, division = excluded.division, lp = excluded.lp,
    wins = excluded.wins, losses = excluded.losses`).bind(m.discord_id, m.puuid);

export const deleteOldDays = (env) => env.DB.prepare("DELETE FROM rank_days WHERE day < date('now', '-1 year')");
