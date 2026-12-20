CREATE TABLE passkeys (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  public_key   TEXT NOT NULL,
  sign_count   INTEGER NOT NULL DEFAULT 0,
  transports   TEXT NOT NULL DEFAULT '[]',
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE webauthn_challenges (
  challenge  TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
