CREATE TABLE IF NOT EXISTS audience_round (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'scheduled', 'closed', 'published')),
  opens_at INTEGER,
  closes_at INTEGER,
  finalists TEXT NOT NULL DEFAULT '[]',
  viewer_email INTEGER NOT NULL DEFAULT 0,
  identity_salt TEXT NOT NULL DEFAULT (lower(hex(randomblob(32))))
);

INSERT OR IGNORE INTO audience_round (id) VALUES (1);

CREATE TABLE IF NOT EXISTS audience_codes (
  id TEXT PRIMARY KEY,
  digest TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('venue', 'email')),
  voter_key TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  expires_at INTEGER,
  ip_key TEXT,
  revoked INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS audience_codes_voter ON audience_codes(voter_key, issued_at);
CREATE INDEX IF NOT EXISTS audience_codes_ip ON audience_codes(ip_key, issued_at);

CREATE TABLE IF NOT EXISTS audience_ballots (
  receipt TEXT PRIMARY KEY,
  code_id TEXT NOT NULL UNIQUE REFERENCES audience_codes(id),
  voter_key TEXT NOT NULL UNIQUE,
  finalist_id TEXT NOT NULL,
  cast_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audience_ballots_finalist ON audience_ballots(finalist_id);
