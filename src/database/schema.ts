export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS processed_emails (
  gmail_id TEXT PRIMARY KEY,
  thread_id TEXT,
  processed_at TEXT NOT NULL,
  category TEXT,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emails (
  gmail_id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  sender_email TEXT,
  subject TEXT NOT NULL,
  received_at TEXT NOT NULL,
  snippet TEXT,
  body_text TEXT,
  category TEXT,
  importance_score INTEGER,
  summary TEXT,
  requires_response INTEGER NOT NULL DEFAULT 0,
  classified_by TEXT,
  raw_headers_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reply_drafts (
  id TEXT PRIMARY KEY,
  gmail_id TEXT NOT NULL,
  thread_id TEXT NOT NULL,
  to_address TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  gmail_draft_id TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (gmail_id) REFERENCES emails(gmail_id)
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  result_json TEXT
);

CREATE TABLE IF NOT EXISTS task_history (
  id TEXT PRIMARY KEY,
  task_type TEXT NOT NULL,
  status TEXT NOT NULL,
  input_json TEXT,
  output_json TEXT,
  error_text TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  related_id TEXT,
  created_at TEXT NOT NULL,
  delivered INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rate_limit_usage (
  provider TEXT NOT NULL,
  window_key TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  token_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, window_key)
);

CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_emails_received_at ON emails(received_at);
CREATE INDEX IF NOT EXISTS idx_emails_category ON emails(category);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);
CREATE INDEX IF NOT EXISTS idx_task_history_started ON task_history(started_at);
`;

export const PRODUCTIVITY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  due_at TEXT NOT NULL,
  status TEXT NOT NULL,
  related_id TEXT,
  created_at TEXT NOT NULL,
  notified_at TEXT
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  source TEXT NOT NULL,
  location TEXT,
  notes TEXT,
  related_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  company TEXT,
  url TEXT,
  description TEXT,
  source_email_id TEXT,
  score INTEGER,
  score_reasons TEXT,
  status TEXT NOT NULL,
  deadline_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_documents (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  doc_type TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_summaries (
  day_key TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(due_at, status);
CREATE INDEX IF NOT EXISTS idx_calendar_starts ON calendar_events(starts_at);
CREATE INDEX IF NOT EXISTS idx_jobs_score ON jobs(score);
`;

export const COMMAND_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS command_history (
  id TEXT PRIMARY KEY,
  user_input TEXT NOT NULL,
  intent TEXT NOT NULL,
  status TEXT NOT NULL,
  result_summary TEXT,
  plan_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_command_history_created ON command_history(created_at);
`;

export const EVENTS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS automation_executions (
  id TEXT PRIMARY KEY,
  workflow_type TEXT NOT NULL,
  status TEXT NOT NULL,
  related_id TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  duration_ms INTEGER,
  error_category TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL,
  source_module TEXT NOT NULL,
  related_id TEXT,
  dedupe_key TEXT UNIQUE,
  metadata_json TEXT,
  execution_id TEXT,
  started_at TEXT,
  completed_at TEXT,
  duration_ms INTEGER,
  error_category TEXT,
  retry_count INTEGER,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_events_created ON automation_events(created_at);
CREATE INDEX IF NOT EXISTS idx_automation_events_category ON automation_events(category);
CREATE INDEX IF NOT EXISTS idx_automation_events_status ON automation_events(status);
CREATE INDEX IF NOT EXISTS idx_automation_events_type ON automation_events(event_type);
CREATE INDEX IF NOT EXISTS idx_automation_executions_started ON automation_executions(started_at);
CREATE INDEX IF NOT EXISTS idx_automation_executions_status ON automation_executions(status);
`;

export const APPROVAL_CENTER_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS approval_history (
  id TEXT PRIMARY KEY,
  approval_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  actor TEXT,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_approval_history_approval ON approval_history(approval_id, created_at);
CREATE INDEX IF NOT EXISTS idx_approvals_requested ON approvals(requested_at);
CREATE INDEX IF NOT EXISTS idx_approvals_category ON approvals(category);
CREATE INDEX IF NOT EXISTS idx_approvals_risk ON approvals(risk_level);
CREATE UNIQUE INDEX IF NOT EXISTS idx_approvals_open_idempotency
  ON approvals(idempotency_key)
  WHERE idempotency_key IS NOT NULL AND status IN ('pending', 'approved', 'executing');
`;

export const BRIEFING_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS daily_briefings (
  id TEXT PRIMARY KEY,
  briefing_date TEXT NOT NULL,
  briefing_type TEXT NOT NULL,
  structured_json TEXT NOT NULL,
  priorities_json TEXT NOT NULL,
  recommendations_json TEXT NOT NULL,
  content TEXT NOT NULL,
  generation_source TEXT NOT NULL,
  duration_ms INTEGER,
  generated_at TEXT NOT NULL,
  notified_at TEXT,
  UNIQUE(briefing_date, briefing_type)
);

CREATE TABLE IF NOT EXISTS briefing_runs (
  id TEXT PRIMARY KEY,
  briefing_date TEXT NOT NULL,
  briefing_type TEXT NOT NULL,
  status TEXT NOT NULL,
  duration_ms INTEGER,
  error_text TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_daily_briefings_date ON daily_briefings(briefing_date, briefing_type);
CREATE INDEX IF NOT EXISTS idx_briefing_runs_created ON briefing_runs(created_at);
`;

export const FOLLOWUP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sent_emails (
  id TEXT PRIMARY KEY,
  message_id TEXT,
  thread_id TEXT,
  thread_reliable INTEGER NOT NULL DEFAULT 0,
  to_address TEXT,
  subject TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  snippet TEXT,
  body_text TEXT,
  in_reply_to TEXT,
  references_header TEXT,
  headers_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_followups (
  id TEXT PRIMARY KEY,
  sent_email_id TEXT NOT NULL UNIQUE,
  thread_id TEXT,
  subject TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  waiting_ms INTEGER NOT NULL,
  suggested_at TEXT NOT NULL,
  confidence REAL NOT NULL,
  detection_reason TEXT NOT NULL,
  status TEXT NOT NULL,
  followup_stage INTEGER NOT NULL DEFAULT 1,
  snoozed_until TEXT,
  draft_id TEXT,
  day_mode TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (sent_email_id) REFERENCES sent_emails(id)
);

CREATE INDEX IF NOT EXISTS idx_sent_emails_sent_at ON sent_emails(sent_at);
CREATE INDEX IF NOT EXISTS idx_email_followups_status ON email_followups(status, suggested_at);
`;

export const JOB_TRACKER_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS job_activity (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT,
  source_type TEXT,
  source_id TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE TABLE IF NOT EXISTS job_status_suggestions (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  email_id TEXT,
  event_type TEXT NOT NULL,
  suggested_status TEXT NOT NULL,
  confidence REAL NOT NULL,
  reason TEXT NOT NULL,
  extracted_at TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE INDEX IF NOT EXISTS idx_job_activity_job ON job_activity(job_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_job_suggestions_unique ON job_status_suggestions(job_id, email_id, event_type);
CREATE INDEX IF NOT EXISTS idx_job_suggestions_status ON job_status_suggestions(status, created_at);
`;

export const GROWTH_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS growth_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  dsa_difficulty TEXT NOT NULL,
  system_design_difficulty TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS growth_days (
  day_key TEXT PRIMARY KEY,
  dsa_question_id TEXT NOT NULL,
  dsa_difficulty TEXT NOT NULL,
  dsa_status TEXT NOT NULL,
  dsa_notes TEXT,
  dsa_completed_at TEXT,
  system_design_question_id TEXT NOT NULL,
  system_design_difficulty TEXT NOT NULL,
  system_design_status TEXT NOT NULL,
  system_design_notes TEXT,
  system_design_completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_growth_days_updated ON growth_days(updated_at);
`;
