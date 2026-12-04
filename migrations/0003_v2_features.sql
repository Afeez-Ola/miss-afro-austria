-- Miss Afro Austria 2027 — Press/Partner enquiries and double opt-in newsletter
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'partnership',
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  organisation TEXT,
  role TEXT,
  interest TEXT,
  message TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  deck_unlocked INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status, created_at);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  topics TEXT NOT NULL DEFAULT '["season","events"]',
  status TEXT NOT NULL DEFAULT 'pending',
  confirm_token TEXT UNIQUE,
  manage_token TEXT NOT NULL UNIQUE,
  consent_at TEXT NOT NULL,
  confirmed_at TEXT,
  unsubscribed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_newsletter_status ON newsletter_subscribers(status, language);
