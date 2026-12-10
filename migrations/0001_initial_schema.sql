PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS scam_reports (
  id TEXT PRIMARY KEY NOT NULL,
  reference_code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN (
    'mobile_money_payment', 'phishing_website', 'impersonation',
    'online_shopping', 'job_investment', 'other'
  )),
  channel TEXT NOT NULL CHECK (channel IN (
    'sms', 'whatsapp', 'phone_call', 'social_media',
    'website', 'email', 'other'
  )),
  description TEXT NOT NULL CHECK (length(description) BETWEEN 20 AND 4000),
  region TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'under_review', 'verified', 'rejected', 'closed'
  )),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  reviewed_at TEXT,
  published_threat_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_scam_reports_status_created
  ON scam_reports(status, created_at DESC);

CREATE TABLE IF NOT EXISTS threat_intelligence (
  id TEXT PRIMARY KEY NOT NULL,
  report_id TEXT UNIQUE REFERENCES scam_reports(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 8 AND 180),
  summary TEXT NOT NULL CHECK (length(summary) BETWEEN 20 AND 2000),
  category TEXT NOT NULL,
  channel TEXT NOT NULL,
  region TEXT,
  source_label TEXT NOT NULL,
  evidence_note TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_threat_intelligence_public
  ON threat_intelligence(status, published_at DESC);

CREATE TABLE IF NOT EXISTS rate_limit_events (
  id TEXT PRIMARY KEY NOT NULL,
  scope TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_subject_created
  ON rate_limit_events(scope, subject_hash, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON audit_logs(created_at DESC);
