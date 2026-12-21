CREATE TABLE blobs (
  key   TEXT NOT NULL,
  chunk INTEGER NOT NULL,
  data  BLOB NOT NULL,
  PRIMARY KEY (key, chunk)
);

CREATE TABLE setup_state (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
