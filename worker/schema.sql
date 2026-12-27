-- Quick Ejari data plane schema (Cloudflare D1, database "quick-ejari").
--
-- This file is the source of truth for the tables behind api/ and worker/.
-- It was recovered from the live database on 2026-12-27 because the schema
-- only existed there, which meant the data plane could not be rebuilt from
-- the repo. Apply with:
--
--   npx wrangler d1 execute quick-ejari --remote --file worker/schema.sql
--
-- Every statement is IF NOT EXISTS so re-applying is safe.

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT,
  kind TEXT NOT NULL, code TEXT, message TEXT
);

CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL, used_at TEXT, purpose TEXT NOT NULL DEFAULT 'invite'
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email_hash TEXT NOT NULL, at TEXT NOT NULL,
  ok INTEGER NOT NULL, reason TEXT
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
  provider TEXT NOT NULL, model TEXT, source TEXT NOT NULL, pages INTEGER,
  bytes INTEGER, duration_ms INTEGER, status TEXT NOT NULL, error_code TEXT,
  input_tokens INTEGER, output_tokens INTEGER, exported INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, revoked_at TEXT, ua_hash TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'pending',
  is_admin INTEGER NOT NULL DEFAULT 0, totp_secret TEXT, totp_enrolled_at TEXT,
  recovery_hashes TEXT, created_at TEXT NOT NULL, approved_at TEXT, approved_by TEXT,
  last_login_at TEXT, note TEXT
);

CREATE INDEX IF NOT EXISTS idx_attempts_at ON login_attempts(at);

CREATE INDEX IF NOT EXISTS idx_events_at ON events(at);

CREATE INDEX IF NOT EXISTS idx_invites_email ON invites(email);

CREATE INDEX IF NOT EXISTS idx_runs_created ON runs(created_at);

CREATE INDEX IF NOT EXISTS idx_runs_user ON runs(user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
