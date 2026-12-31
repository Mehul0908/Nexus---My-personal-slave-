import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";

export type EmailCategory =
  | "important"
  | "work"
  | "personal"
  | "job_opportunities"
  | "promotional"
  | "spam";

export interface StoredEmail {
  gmailId: string;
  threadId: string;
  sender: string;
  senderEmail: string | null;
  subject: string;
  receivedAt: string;
  snippet: string | null;
  bodyText: string | null;
  category: EmailCategory | null;
  importanceScore: number | null;
  summary: string | null;
  requiresResponse: boolean;
  classifiedBy: string | null;
}

export type { ApprovalRecord } from "./approval-repo.js";
import type { ApprovalRecord } from "./approval-repo.js";
import {
  createApprovalRequest,
  getApprovalRecord,
  listApprovalRecords,
  transitionApproval
} from "./approval-repo.js";

function nowIso(): string {
  return new Date().toISOString();
}

export function isEmailProcessed(gmailId: string): boolean {
  const row = getDatabase()
    .prepare("SELECT gmail_id FROM processed_emails WHERE gmail_id = ?")
    .get(gmailId) as { gmail_id: string } | undefined;
  return Boolean(row);
}

export function markEmailProcessed(gmailId: string, threadId: string, category: string | null, status: string): void {
  getDatabase()
    .prepare(
      `INSERT INTO processed_emails (gmail_id, thread_id, processed_at, category, status)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(gmail_id) DO UPDATE SET
         processed_at = excluded.processed_at,
         category = excluded.category,
         status = excluded.status`
    )
    .run(gmailId, threadId, nowIso(), category, status);
}

export function upsertEmail(email: StoredEmail): void {
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO emails (
         gmail_id, thread_id, sender, sender_email, subject, received_at, snippet, body_text,
         category, importance_score, summary, requires_response, classified_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(gmail_id) DO UPDATE SET
         sender = excluded.sender,
         sender_email = excluded.sender_email,
         subject = excluded.subject,
         snippet = excluded.snippet,
         body_text = excluded.body_text,
         category = excluded.category,
         importance_score = excluded.importance_score,
         summary = excluded.summary,
         requires_response = excluded.requires_response,
         classified_by = excluded.classified_by,
         updated_at = excluded.updated_at`
    )
    .run(
      email.gmailId,
      email.threadId,
      email.sender,
      email.senderEmail,
      email.subject,
      email.receivedAt,
      email.snippet,
      email.bodyText,
      email.category,
      email.importanceScore,
      email.summary,
      email.requiresResponse ? 1 : 0,
      email.classifiedBy,
      ts,
      ts
    );
}

export function getEmail(gmailId: string): StoredEmail | undefined {
  const row = getDatabase().prepare("SELECT * FROM emails WHERE gmail_id = ?").get(gmailId) as
    | Record<string, unknown>
    | undefined;
  if (!row) return undefined;
  return mapEmail(row);
}

export function listRecentEmails(limit = 20): StoredEmail[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM emails WHERE IFNULL(mailbox, 'inbox') = 'inbox' ORDER BY received_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapEmail);
}

export function listEmailsByCategory(category: EmailCategory, limit = 50): StoredEmail[] {
  const rows = getDatabase()
    .prepare(
      "SELECT * FROM emails WHERE IFNULL(mailbox, 'inbox') = 'inbox' AND category = ? ORDER BY received_at DESC LIMIT ?"
    )
    .all(category, limit) as Record<string, unknown>[];
  return rows.map(mapEmail);
}

export function searchStoredEmails(options: {
  limit?: number;
  category?: EmailCategory;
  requiresResponse?: boolean;
  importantOnly?: boolean;
  query?: string;
} = {}): StoredEmail[] {
  const clauses: string[] = [];
  const values: Array<string | number> = [];

  if (options.importantOnly) {
    clauses.push("(category = 'important' OR IFNULL(importance_score, 0) >= 70)");
  } else if (options.category) {
    clauses.push("category = ?");
    values.push(options.category);
  }
  if (options.requiresResponse) {
    clauses.push("requires_response = 1");
  }
  if (options.query) {
    clauses.push("(subject LIKE ? OR sender LIKE ? OR IFNULL(summary, '') LIKE ?)");
    const needle = `%${options.query.replace(/[%_]/g, "")}%`;
    values.push(needle, needle, needle);
  }

  clauses.push("IFNULL(mailbox, 'inbox') = 'inbox'");
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const limit = options.limit ?? 30;
  const rows = getDatabase()
    .prepare(`SELECT * FROM emails ${where} ORDER BY received_at DESC LIMIT ?`)
    .all(...values, limit) as Record<string, unknown>[];
  return rows.map(mapEmail);
}

function mapEmail(row: Record<string, unknown>): StoredEmail {
  return {
    gmailId: String(row.gmail_id),
    threadId: String(row.thread_id),
    sender: String(row.sender),
    senderEmail: row.sender_email == null ? null : String(row.sender_email),
    subject: String(row.subject),
    receivedAt: String(row.received_at),
    snippet: row.snippet == null ? null : String(row.snippet),
    bodyText: row.body_text == null ? null : String(row.body_text),
    category: (row.category as EmailCategory | null) ?? null,
    importanceScore: row.importance_score == null ? null : Number(row.importance_score),
    summary: row.summary == null ? null : String(row.summary),
    requiresResponse: Number(row.requires_response) === 1,
    classifiedBy: row.classified_by == null ? null : String(row.classified_by)
  };
}

export function createDraft(input: {
  gmailId: string;
  threadId: string;
  toAddress: string;
  subject: string;
  body: string;
  gmailDraftId?: string | null;
}): string {
  const id = randomUUID();
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO reply_drafts (id, gmail_id, thread_id, to_address, subject, body, gmail_draft_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, input.gmailId, input.threadId, input.toAddress, input.subject, input.body, input.gmailDraftId ?? null, "drafted", ts, ts);
  return id;
}

export function getDraft(id: string): Record<string, unknown> | undefined {
  return getDatabase().prepare("SELECT * FROM reply_drafts WHERE id = ?").get(id) as Record<string, unknown> | undefined;
}

export function listDrafts(limit = 20): Record<string, unknown>[] {
  return getDatabase()
    .prepare("SELECT * FROM reply_drafts ORDER BY created_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
}

export function updateDraftStatus(id: string, status: string, gmailDraftId?: string | null): void {
  getDatabase()
    .prepare("UPDATE reply_drafts SET status = ?, gmail_draft_id = COALESCE(?, gmail_draft_id), updated_at = ? WHERE id = ?")
    .run(status, gmailDraftId ?? null, nowIso(), id);
}

export function updateDraftContent(id: string, input: { subject: string; body: string; gmailDraftId?: string | null }): void {
  getDatabase()
    .prepare("UPDATE reply_drafts SET subject = ?, body = ?, gmail_draft_id = COALESCE(?, gmail_draft_id), updated_at = ? WHERE id = ?")
    .run(input.subject, input.body, input.gmailDraftId ?? null, nowIso(), id);
}

export function createApproval(actionType: string, resourceId: string, payload: unknown): string {
  return createApprovalRequest(actionType, resourceId, payload);
}

export function getApproval(id: string): ApprovalRecord | undefined {
  return getApprovalRecord(id);
}

export function listApprovals(status?: string): ApprovalRecord[] {
  if (!status) return listApprovalRecords({ status: "all" });
  return listApprovalRecords({ status: status as ApprovalRecord["status"] });
}

export function decideApproval(
  id: string,
  status: "approved" | "rejected" | "executed" | "failed",
  decidedBy: string,
  result?: unknown
): void {
  const current = getApprovalRecord(id);
  if (!current) {
    throw new Error(`Approval not found: ${id}`);
  }
  if (status === "approved" && current.status === "pending") {
    transitionApproval(id, "approved", { actor: decidedBy, summary: "Approval accepted.", expectedFrom: ["pending"] });
    return;
  }
  if (status === "rejected" && current.status === "pending") {
    transitionApproval(id, "rejected", { actor: decidedBy, summary: "Approval rejected.", expectedFrom: ["pending"] });
    return;
  }
  if ((status === "executed" || status === "failed") && current.status === "approved") {
    transitionApproval(id, "executing", { actor: decidedBy, summary: "Execution started.", expectedFrom: ["approved"] });
    transitionApproval(id, status, {
      actor: decidedBy,
      summary: status === "executed" ? "Execution succeeded." : "Execution failed.",
      result,
      expectedFrom: ["executing"]
    });
    return;
  }
  if ((status === "executed" || status === "failed") && current.status === "executing") {
    transitionApproval(id, status, {
      actor: decidedBy,
      summary: status === "executed" ? "Execution succeeded." : "Execution failed.",
      result,
      expectedFrom: ["executing"]
    });
    return;
  }
  transitionApproval(id, status, {
    actor: decidedBy,
    summary: `Approval marked ${status}.`,
    result
  });
}

export function startTask(taskType: string, input?: unknown): string {
  const id = randomUUID();
  getDatabase()
    .prepare(
      `INSERT INTO task_history (id, task_type, status, input_json, started_at)
       VALUES (?, ?, 'running', ?, ?)`
    )
    .run(id, taskType, input === undefined ? null : JSON.stringify(input), nowIso());
  return id;
}

export function listRecentTasks(limit = 8): Array<{
  id: string;
  taskType: string;
  status: string;
  errorText: string | null;
  startedAt: string;
  finishedAt: string | null;
}> {
  const rows = getDatabase()
    .prepare("SELECT id, task_type, status, error_text, started_at, finished_at FROM task_history ORDER BY started_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    taskType: String(row.task_type),
    status: String(row.status),
    errorText: row.error_text == null ? null : String(row.error_text),
    startedAt: String(row.started_at),
    finishedAt: row.finished_at == null ? null : String(row.finished_at)
  }));
}

export function finishTask(id: string, status: "succeeded" | "failed", output?: unknown, errorText?: string): void {
  getDatabase()
    .prepare(
      `UPDATE task_history
       SET status = ?, output_json = ?, error_text = ?, finished_at = ?
       WHERE id = ?`
    )
    .run(status, output === undefined ? null : JSON.stringify(output), errorText ?? null, nowIso(), id);
}

export function recordNotification(channel: string, title: string, body: string, relatedId?: string): string {
  const id = randomUUID();
  getDatabase()
    .prepare(
      `INSERT INTO notifications (id, channel, title, body, related_id, created_at, delivered)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    )
    .run(id, channel, title, body, relatedId ?? null, nowIso());
  return id;
}

export function markNotificationDelivered(id: string): void {
  getDatabase().prepare("UPDATE notifications SET delivered = 1 WHERE id = ?").run(id);
}

export function listNotifications(limit = 30): Array<{
  id: string;
  title: string;
  body: string;
  relatedId: string | null;
  createdAt: string;
  delivered: boolean;
}> {
  const rows = getDatabase()
    .prepare("SELECT id, title, body, related_id, created_at, delivered FROM notifications ORDER BY created_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    body: String(row.body),
    relatedId: row.related_id == null ? null : String(row.related_id),
    createdAt: String(row.created_at),
    delivered: Number(row.delivered) === 1
  }));
}

export function hasNotificationRelatedId(relatedId: string): boolean {
  const row = getDatabase().prepare("SELECT id FROM notifications WHERE related_id = ? LIMIT 1").get(relatedId) as
    | { id: string }
    | undefined;
  return Boolean(row);
}

export function getRateUsage(provider: string, windowKey: string): { requestCount: number; tokenCount: number } {
  const row = getDatabase()
    .prepare("SELECT request_count, token_count FROM rate_limit_usage WHERE provider = ? AND window_key = ?")
    .get(provider, windowKey) as { request_count: number; token_count: number } | undefined;
  return { requestCount: row?.request_count ?? 0, tokenCount: row?.token_count ?? 0 };
}

export function incrementRateUsage(provider: string, windowKey: string, requests: number, tokens: number): void {
  getDatabase()
    .prepare(
      `INSERT INTO rate_limit_usage (provider, window_key, request_count, token_count)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(provider, window_key) DO UPDATE SET
         request_count = request_count + excluded.request_count,
         token_count = token_count + excluded.token_count`
    )
    .run(provider, windowKey, requests, tokens);
}

export function getKv(key: string): string | undefined {
  const row = getDatabase().prepare("SELECT value FROM kv_store WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value;
}

export function setKv(key: string, value: string): void {
  getDatabase()
    .prepare(
      `INSERT INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .run(key, value, nowIso());
}

export function getStats(): Record<string, number> {
  const db = getDatabase();
  const count = (sql: string): number => {
    const row = db.prepare(sql).get() as { c: number };
    return Number(row.c);
  };
  return {
    processedEmails: count("SELECT COUNT(*) AS c FROM processed_emails"),
    storedEmails: count("SELECT COUNT(*) AS c FROM emails WHERE IFNULL(mailbox, 'inbox') = 'inbox'"),
    pendingApprovals: count("SELECT COUNT(*) AS c FROM approvals WHERE status = 'pending'"),
    drafts: count("SELECT COUNT(*) AS c FROM reply_drafts"),
    tasks: count("SELECT COUNT(*) AS c FROM task_history"),
    reminders: count("SELECT COUNT(*) AS c FROM reminders WHERE status = 'pending'"),
    jobs: count("SELECT COUNT(*) AS c FROM jobs"),
    events: count("SELECT COUNT(*) AS c FROM calendar_events"),
    followupsDue: count("SELECT COUNT(*) AS c FROM email_followups WHERE status IN ('DETECTED', 'DRAFTED') AND julianday(suggested_at) <= julianday('now')")
  };
}
