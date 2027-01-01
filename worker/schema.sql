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
-- Games already posted, so none counts twice.
CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, ended_at INTEGER NOT NULL);
-- One row per timer, plus 'riot' for the API key. alerted: staff have been told.
CREATE TABLE IF NOT EXISTS health (
  job TEXT PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0,
  last_ok INTEGER NOT NULL DEFAULT 0, alerted INTEGER NOT NULL DEFAULT 0
);
-- Members who chose to hide their results. Their games are never looked up or posted.
CREATE TABLE IF NOT EXISTS hide_live (discord_id TEXT PRIMARY KEY);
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
