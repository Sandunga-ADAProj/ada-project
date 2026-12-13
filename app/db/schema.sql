-- Sandunga — Neon PostgreSQL Schema
-- Note: The API auto-creates these tables on first request,
-- but you can also run this script manually in the Neon SQL Editor.

CREATE TABLE IF NOT EXISTS sandunga_state (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sandunga_audit_log (
  id SERIAL PRIMARY KEY,
  actor_role TEXT,
  key_name TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sandunga_audit_created_at
  ON sandunga_audit_log (created_at DESC);
