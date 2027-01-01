import { DatabaseSync } from "node:sqlite";
import {
  APPROVAL_CENTER_SCHEMA_SQL,
  BRIEFING_SCHEMA_SQL,
  FOLLOWUP_SCHEMA_SQL,
  GROWTH_SCHEMA_SQL,
  JOB_TRACKER_SCHEMA_SQL,
  COMMAND_SCHEMA_SQL,
  EVENTS_SCHEMA_SQL,
  PRODUCTIVITY_SCHEMA_SQL,
  SCHEMA_SQL
} from "./schema.js";
import { getLogger } from "../utils/logger.js";

export type SqlValue = string | number | bigint | null | Uint8Array;

let database: DatabaseSync | undefined;

export function openDatabase(databasePath: string): DatabaseSync {
  if (database) {
    return database;
  }

  database = new DatabaseSync(databasePath);
  database.exec("PRAGMA busy_timeout = 5000;");
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec(SCHEMA_SQL);
  database.exec(PRODUCTIVITY_SCHEMA_SQL);
  database.exec(COMMAND_SCHEMA_SQL);
  database.exec(EVENTS_SCHEMA_SQL);
  migrateApprovalCenter(database);
  database.exec(BRIEFING_SCHEMA_SQL);
  migrateFollowups(database);
  migrateJobTracker(database);
  migrateReminders(database);
  migrateGrowth(database);
  const applied = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("001_initial") as { name: string } | undefined;

  if (!applied) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(1, "001_initial", new Date().toISOString());
  }

  const productivity = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("002_productivity") as { name: string } | undefined;
  if (!productivity) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(2, "002_productivity", new Date().toISOString());
  }

  const commands = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("003_command_center") as { name: string } | undefined;
  if (!commands) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(3, "003_command_center", new Date().toISOString());
  }

  const events = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("004_automation_timeline") as { name: string } | undefined;
  if (!events) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(4, "004_automation_timeline", new Date().toISOString());
  }

  const approvalCenter = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("005_approval_center") as { name: string } | undefined;
  if (!approvalCenter) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(5, "005_approval_center", new Date().toISOString());
  }

  const briefing = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("006_daily_briefing") as { name: string } | undefined;
  if (!briefing) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(6, "006_daily_briefing", new Date().toISOString());
  }

  const followups = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("007_email_followups") as { name: string } | undefined;
  if (!followups) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(7, "007_email_followups", new Date().toISOString());
  }

  const tracker = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("008_job_tracker") as { name: string } | undefined;
  if (!tracker) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(8, "008_job_tracker", new Date().toISOString());
  }

  const hunter = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("009_job_hunter") as { name: string } | undefined;
  if (!hunter) {
    database.exec(`
      UPDATE jobs
      SET posted_at = COALESCE(posted_at, discovered_at, created_at)
      WHERE posted_at IS NULL;
    `);
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(9, "009_job_hunter", new Date().toISOString());
  }

  const growth = database
    .prepare("SELECT name FROM schema_migrations WHERE name = ?")
    .get("010_growth") as { name: string } | undefined;
  if (!growth) {
    database
      .prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)")
      .run(10, "010_growth", new Date().toISOString());
  }

  getLogger().info({ databasePath }, "SQLite database ready");
  return database;
}

function columnExists(database: DatabaseSync, table: string, column: string): boolean {
  const rows = database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((row) => row.name === column);
}

function migrateApprovalCenter(database: DatabaseSync): void {
  const columns: Array<[string, string]> = [
    ["category", "TEXT"],
    ["title", "TEXT"],
    ["description", "TEXT"],
    ["risk_level", "TEXT"],
    ["risk_explanation", "TEXT"],
    ["expires_at", "TEXT"],
    ["action_summary", "TEXT"],
    ["result_summary", "TEXT"],
    ["execution_started_at", "TEXT"],
    ["execution_finished_at", "TEXT"],
    ["idempotency_key", "TEXT"]
  ];
  for (const [column, type] of columns) {
    if (!columnExists(database, "approvals", column)) {
      database.exec(`ALTER TABLE approvals ADD COLUMN ${column} ${type}`);
    }
  }

  database.exec(APPROVAL_CENTER_SCHEMA_SQL);
  database.exec(`
    UPDATE approvals
    SET category = CASE action_type
      WHEN 'send_email' THEN 'EMAIL_SEND'
      WHEN 'submit_application' THEN 'JOB_APPLICATION_SUBMIT'
      WHEN 'calendar_create' THEN 'CALENDAR_CREATE'
      ELSE 'OTHER'
    END
    WHERE category IS NULL OR category = '';
  `);
  database.exec(`
    UPDATE approvals
    SET risk_level = CASE action_type
      WHEN 'send_email' THEN 'CRITICAL'
      WHEN 'submit_application' THEN 'CRITICAL'
      WHEN 'calendar_create' THEN 'MEDIUM'
      ELSE 'MEDIUM'
    END
    WHERE risk_level IS NULL OR risk_level = '';
  `);
  database.exec(`
    UPDATE approvals
    SET title = CASE action_type
      WHEN 'send_email' THEN 'Send email'
      WHEN 'submit_application' THEN 'Submit job application'
      WHEN 'calendar_create' THEN 'Create calendar event'
      ELSE 'Review ' || action_type
    END
    WHERE title IS NULL OR title = '';
  `);
  database.exec(`
    UPDATE approvals
    SET description = COALESCE(title, action_type) || ' requires your explicit approval.'
    WHERE description IS NULL OR description = '';
  `);
  database.exec(`
    UPDATE approvals
    SET action_summary = COALESCE(title, action_type) || ' for ' || resource_id
    WHERE action_summary IS NULL OR action_summary = '';
  `);
  database.exec(`
    UPDATE approvals
    SET risk_explanation = CASE action_type
      WHEN 'send_email' THEN 'Sending email is an external action and still requires ALLOW_GMAIL_SEND=true after approval.'
      WHEN 'submit_application' THEN 'Submitting a job application is an external action and still requires ALLOW_JOB_SUBMIT=true after approval.'
      ELSE 'Local data change that can be reviewed later, such as creating a calendar event.'
    END
    WHERE risk_explanation IS NULL OR risk_explanation = '';
  `);
}

function migrateReminders(database: DatabaseSync): void {
  if (!columnExists(database, "reminders", "overdue_emailed_at")) {
    database.exec("ALTER TABLE reminders ADD COLUMN overdue_emailed_at TEXT");
  }
}

function migrateFollowups(database: DatabaseSync): void {
  const columns: Array<[string, string]> = [
    ["mailbox", "TEXT NOT NULL DEFAULT 'inbox'"],
    ["message_id", "TEXT"],
    ["in_reply_to", "TEXT"],
    ["references_header", "TEXT"],
    ["gm_thread_id", "TEXT"]
  ];
  for (const [column, type] of columns) {
    if (!columnExists(database, "emails", column)) {
      database.exec(`ALTER TABLE emails ADD COLUMN ${column} ${type}`);
    }
  }
  database.exec(FOLLOWUP_SCHEMA_SQL);
}

function migrateGrowth(database: DatabaseSync): void {
  database.exec(GROWTH_SCHEMA_SQL);
}

function migrateJobTracker(database: DatabaseSync): void {
  const columns: Array<[string, string]> = [
    ["location", "TEXT"],
    ["work_mode", "TEXT"],
    ["salary_range", "TEXT"],
    ["source", "TEXT"],
    ["discovered_at", "TEXT"],
    ["applied_at", "TEXT"],
    ["priority", "TEXT NOT NULL DEFAULT 'medium'"],
    ["resume_version", "TEXT"],
    ["cover_letter", "TEXT"],
    ["recruiter_name", "TEXT"],
    ["recruiter_email", "TEXT"],
    ["notes", "TEXT"],
    ["next_action", "TEXT"],
    ["next_action_at", "TEXT"],
    ["posted_at", "TEXT"]
  ];
  for (const [column, type] of columns) {
    if (!columnExists(database, "jobs", column)) {
      database.exec(`ALTER TABLE jobs ADD COLUMN ${column} ${type}`);
    }
  }
  database.exec(`
    UPDATE jobs
    SET status = 'SAVED'
    WHERE status IS NULL OR status = '' OR lower(status) = 'new';
  `);
  database.exec(`
    UPDATE jobs
    SET discovered_at = COALESCE(discovered_at, created_at),
        source = COALESCE(source, CASE WHEN source_email_id IS NOT NULL THEN 'gmail' ELSE 'manual' END)
    WHERE discovered_at IS NULL OR source IS NULL;
  `);
  database.exec(JOB_TRACKER_SCHEMA_SQL);
}

export function getDatabase(): DatabaseSync {
  if (!database) {
    throw new Error("Database has not been opened yet");
  }
  return database;
}

export function closeDatabase(): void {
  if (database) {
    database.close();
    database = undefined;
  }
  transactionDepth = 0;
}

let transactionDepth = 0;

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDatabase();
  const savepoint = `sp_approval_${transactionDepth}`;
  if (transactionDepth === 0) {
    db.exec("BEGIN");
  } else {
    db.exec(`SAVEPOINT ${savepoint}`);
  }
  transactionDepth += 1;
  try {
    const result = fn(db);
    transactionDepth -= 1;
    if (transactionDepth === 0) {
      db.exec("COMMIT");
    } else {
      db.exec(`RELEASE SAVEPOINT ${savepoint}`);
    }
    return result;
  } catch (error) {
    transactionDepth = Math.max(0, transactionDepth - 1);
    if (transactionDepth === 0) {
      db.exec("ROLLBACK");
    } else {
      db.exec(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    }
    throw error;
  }
}
