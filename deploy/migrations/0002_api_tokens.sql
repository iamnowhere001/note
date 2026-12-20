CREATE TABLE api_tokens (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  token_hash      TEXT NOT NULL UNIQUE,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  revoked_at      INTEGER,
  rl_window_start INTEGER NOT NULL DEFAULT 0,
  rl_count        INTEGER NOT NULL DEFAULT 0
);
