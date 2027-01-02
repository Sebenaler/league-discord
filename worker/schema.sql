-- high: the best rank announced so far, in divisions. dropped: a tier drop was announced since.
CREATE TABLE IF NOT EXISTS members (
  discord_id TEXT PRIMARY KEY,
  puuid TEXT NOT NULL UNIQUE,
  riot_id TEXT NOT NULL,
  tier TEXT, division TEXT,
  lp INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER NOT NULL DEFAULT 0,
  avatar TEXT,
  high INTEGER,
  dropped INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pending (
  discord_id TEXT PRIMARY KEY,
  puuid TEXT NOT NULL,
  riot_id TEXT NOT NULL,
  icon INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
-- Weekly recap: where everyone stood when the week began.
CREATE TABLE IF NOT EXISTS week_start (
  discord_id TEXT PRIMARY KEY, score INTEGER, games INTEGER NOT NULL
);
-- Weekly awards, held until the next recap. Each has one winner.
CREATE TABLE IF NOT EXISTS awards (discord_id TEXT NOT NULL, award TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS parties (
  id TEXT PRIMARY KEY, host TEXT NOT NULL, mode TEXT NOT NULL, note TEXT,
  players TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wallets (
  discord_id TEXT PRIMARY KEY, gold INTEGER NOT NULL DEFAULT 500, daily TEXT
);
-- Members with ranked games to look up. games and score: where they stood before them.
CREATE TABLE IF NOT EXISTS due (
  discord_id TEXT PRIMARY KEY, games INTEGER NOT NULL, score INTEGER,
  since INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0
);
-- Games already posted or saved, so none counts twice.
CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, ended_at INTEGER NOT NULL);
-- Stats from finished Solo/Duo games, kept until the member unlinks. champion: Riot's numeric key.
-- cs: lane and neutral minions. team: 100 or 200. lp: the change, or null if unknown.
-- Anything shown to members must read shown_games below, never this table, or it would show hidden games.
CREATE TABLE IF NOT EXISTS games (
  match_id TEXT NOT NULL, discord_id TEXT NOT NULL,
  ended_at INTEGER NOT NULL, seconds INTEGER NOT NULL,
  win INTEGER NOT NULL, champion INTEGER NOT NULL,
  kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL,
  cs INTEGER NOT NULL, vision INTEGER NOT NULL, pentas INTEGER NOT NULL,
  team INTEGER NOT NULL, lp INTEGER,
  PRIMARY KEY (match_id, discord_id)
);
CREATE INDEX IF NOT EXISTS games_by_member ON games (discord_id, ended_at);
CREATE INDEX IF NOT EXISTS games_by_time ON games (ended_at);
-- The same for Ranked 5s. In its own table so it never counts toward Solo/Duo stats.
-- lp is always null. Anything shown to members must read shown_games_5s, never this table.
CREATE TABLE IF NOT EXISTS games_5s (
  match_id TEXT NOT NULL, discord_id TEXT NOT NULL,
  ended_at INTEGER NOT NULL, seconds INTEGER NOT NULL,
  win INTEGER NOT NULL, champion INTEGER NOT NULL,
  kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL,
  cs INTEGER NOT NULL, vision INTEGER NOT NULL, pentas INTEGER NOT NULL,
  team INTEGER NOT NULL, lp INTEGER,
  PRIMARY KEY (match_id, discord_id)
);
CREATE INDEX IF NOT EXISTS games_5s_by_member ON games_5s (discord_id, ended_at);
-- Who may have new Ranked 5s games. total: games this season at the last refresh. shown_since: nothing from before
-- this is saved. due_since: the refresh before the total went up, or null if there is nothing to look up.
CREATE TABLE IF NOT EXISTS fives (
  discord_id TEXT PRIMARY KEY, total INTEGER NOT NULL, shown_since INTEGER NOT NULL,
  due_since INTEGER, tries INTEGER NOT NULL DEFAULT 0
);
-- When chat was last told that one member passed another on the ladder, so two who keep swapping are not posted every game.
CREATE TABLE IF NOT EXISTS passes (
  passer TEXT NOT NULL, passed TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (passer, passed)
);
-- One row per timer, plus 'riot' for the API key. alerted: staff have been told.
CREATE TABLE IF NOT EXISTS health (
  job TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0,
  last_ok INTEGER NOT NULL DEFAULT 0, alerted INTEGER NOT NULL DEFAULT 0
);
-- Members who chose to hide their results. Their games are never looked up or posted.
CREATE TABLE IF NOT EXISTS hide_live (discord_id TEXT PRIMARY KEY);
-- The saved games that may be shown: only linked members who do not hide their results.
CREATE VIEW IF NOT EXISTS shown_games AS SELECT * FROM games
  WHERE discord_id IN (SELECT discord_id FROM members) AND discord_id NOT IN (SELECT discord_id FROM hide_live);
CREATE VIEW IF NOT EXISTS shown_games_5s AS SELECT * FROM games_5s
  WHERE discord_id IN (SELECT discord_id FROM members) AND discord_id NOT IN (SELECT discord_id FROM hide_live);
-- Each member's rank at the end of each UTC day, kept for a year. Days while they are hidden or unranked are missing.
-- wins and losses are season totals. Anything shown to members must read shown_rank_days, never this table.
CREATE TABLE IF NOT EXISTS rank_days (
  discord_id TEXT NOT NULL, day TEXT NOT NULL,
  tier TEXT NOT NULL, division TEXT NOT NULL, lp INTEGER NOT NULL,
  wins INTEGER NOT NULL, losses INTEGER NOT NULL,
  PRIMARY KEY (discord_id, day)
);
CREATE VIEW IF NOT EXISTS shown_rank_days AS SELECT * FROM rank_days
  WHERE discord_id IN (SELECT discord_id FROM members) AND discord_id NOT IN (SELECT discord_id FROM hide_live);
-- streak: wins in a row, or losses in a row as a negative number. wins and losses
-- are the season totals at that point, which show whether any games were missed.
CREATE TABLE IF NOT EXISTS streaks (
  discord_id TEXT PRIMARY KEY, streak INTEGER NOT NULL,
  wins INTEGER NOT NULL, losses INTEGER NOT NULL
);
-- Shop titles a member owns. At most one is worn.
CREATE TABLE IF NOT EXISTS titles (
  discord_id TEXT NOT NULL, role_id TEXT NOT NULL, worn INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (discord_id, role_id)
);
-- How many more ranked games pay double.
CREATE TABLE IF NOT EXISTS boosts (discord_id TEXT PRIMARY KEY, games INTEGER NOT NULL);
-- Custom messages for when a player loses a ranked game. One is picked at random.
CREATE TABLE IF NOT EXISTS loss_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, riot_id TEXT NOT NULL COLLATE NOCASE, message TEXT NOT NULL
);
-- The mystery champion for each UTC day, by Riot's numeric key. Kept for a month so none repeats.
CREATE TABLE IF NOT EXISTS puzzles (day TEXT PRIMARY KEY, champion INTEGER NOT NULL);
-- Guesses at recent puzzles, in the order they were made.
CREATE TABLE IF NOT EXISTS guesses (
  day TEXT NOT NULL, discord_id TEXT NOT NULL, champion INTEGER NOT NULL,
  PRIMARY KEY (day, discord_id, champion)
);
