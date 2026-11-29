-- D1 SQLite schema for POW! Paws of War global leaderboard on Cloudflare Pages.
-- Optional to run manually (functions/api/leaderboard.js also auto-creates tables if missing).

CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  time INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  level INTEGER NOT NULL,
  loop INTEGER NOT NULL,
  bosses INTEGER NOT NULL,
  weapon TEXT NOT NULL,
  wave INTEGER NOT NULL DEFAULT 0,
  date INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, date ASC, id ASC);

CREATE TABLE IF NOT EXISTS rate_limits (
  ip_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
