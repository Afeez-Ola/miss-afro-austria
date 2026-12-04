-- Contestant directory and journal
CREATE TABLE IF NOT EXISTS contestants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  heritage_country TEXT,
  city TEXT,
  bio TEXT,
  quote TEXT,
  image_key TEXT,
  video_url TEXT,
  year INTEGER NOT NULL DEFAULT 2027,
  status TEXT NOT NULL DEFAULT 'finalist',
  published INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contestants_published ON contestants(published, year, sort_order);

CREATE TABLE IF NOT EXISTS news_posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  excerpt TEXT,
  body TEXT,
  image_key TEXT,
  category TEXT NOT NULL DEFAULT 'Journal',
  status TEXT NOT NULL DEFAULT 'draft',
  author TEXT NOT NULL DEFAULT 'Miss Afro Austria',
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_news_status ON news_posts(status, published_at);

INSERT OR IGNORE INTO news_posts (
  id, slug, title, excerpt, body, image_key, category, status, author, published_at, created_at, updated_at
) VALUES (
  'launch-2027-applications',
  'applications-open-2027',
  'Applications for Miss Afro Austria 2027 are now open',
  'The search for the 2027 crown has begun. Women of African heritage, aged 18–25, are invited to apply through the new applicant portal.',
  'The search for Miss Afro Austria 2027 has officially begun. From today, women of African heritage aged 18–25 can apply through the new applicant portal for a place in the 2027 season.

This is the next chapter of a story that began in Budapest in 2001, when Miss Afro Hungary created a platform for visibility, heritage and representation in Central Europe. In summer 2027, that story arrives in Vienna.

Applications close on 28 February 2027. Shortlisted applicants will be invited to regional auditions in Vienna, Graz, Linz or Salzburg in Q1 2027, before the leadership bootcamp and the grand gala finale in Vienna.

The applicant portal lets you save your progress, upload your photographs securely and follow your application status. There is no fee to apply. Our only official channels are this website, irokoawards@gmail.com and +36 20 351 0972.',
  NULL,
  'Announcement',
  'published',
  'Iroko Events International',
  '2026-12-04T12:00:00Z',
  '2026-12-04T12:00:00Z',
  '2026-12-04T12:00:00Z'
);
