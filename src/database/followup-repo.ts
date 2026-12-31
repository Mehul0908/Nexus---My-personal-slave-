import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";
import type { FollowupMessage } from "../services/followup-detect.js";

export type FollowupStatus = "DETECTED" | "DRAFTED" | "SNOOZED" | "DISMISSED" | "REPLIED" | "SENT";

export interface SentEmailRecord {
  id: string;
  messageId: string | null;
  threadId: string | null;
  threadReliable: boolean;
  toAddress: string | null;
  subject: string;
  sentAt: string;
  snippet: string | null;
  bodyText: string | null;
  inReplyTo: string | null;
  referencesHeader: string | null;
}

export interface FollowupRecord {
  id: string;
  sentEmailId: string;
  threadId: string | null;
  subject: string;
  sentAt: string;
  waitingMs: number;
  suggestedAt: string;
  confidence: number;
  detectionReason: string;
  status: FollowupStatus;
  followupStage: number;
  snoozedUntil: string | null;
  draftId: string | null;
  dayMode: string;
  createdAt: string;
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function mapSent(row: Record<string, unknown>): SentEmailRecord {
  return {
    id: String(row.id),
    messageId: row.message_id == null ? null : String(row.message_id),
    threadId: row.thread_id == null ? null : String(row.thread_id),
    threadReliable: Number(row.thread_reliable) === 1,
    toAddress: row.to_address == null ? null : String(row.to_address),
    subject: String(row.subject),
    sentAt: String(row.sent_at),
    snippet: row.snippet == null ? null : String(row.snippet),
    bodyText: row.body_text == null ? null : String(row.body_text),
    inReplyTo: row.in_reply_to == null ? null : String(row.in_reply_to),
    referencesHeader: row.references_header == null ? null : String(row.references_header)
  };
}

function mapFollowup(row: Record<string, unknown>): FollowupRecord {
  return {
    id: String(row.id),
    sentEmailId: String(row.sent_email_id),
    threadId: row.thread_id == null ? null : String(row.thread_id),
    subject: String(row.subject),
    sentAt: String(row.sent_at),
    waitingMs: Number(row.waiting_ms),
    suggestedAt: String(row.suggested_at),
    confidence: Number(row.confidence),
    detectionReason: String(row.detection_reason),
    status: String(row.status) as FollowupStatus,
    followupStage: Number(row.followup_stage),
    snoozedUntil: row.snoozed_until == null ? null : String(row.snoozed_until),
    draftId: row.draft_id == null ? null : String(row.draft_id),
    dayMode: String(row.day_mode),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function upsertSentEmail(message: FollowupMessage): void {
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO sent_emails (
         id, message_id, thread_id, thread_reliable, to_address, subject, sent_at, snippet, body_text,
         in_reply_to, references_header, headers_json, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         message_id = excluded.message_id,
         thread_id = excluded.thread_id,
         thread_reliable = excluded.thread_reliable,
         to_address = excluded.to_address,
         subject = excluded.subject,
         sent_at = excluded.sent_at,
         snippet = excluded.snippet,
         body_text = excluded.body_text,
         in_reply_to = excluded.in_reply_to,
         references_header = excluded.references_header,
         headers_json = excluded.headers_json,
         updated_at = excluded.updated_at`
    )
    .run(
      message.id,
      message.messageId,
      message.threadId,
      message.threadReliable ? 1 : 0,
      message.toAddress,
      message.subject,
      message.sentAt,
      message.snippet,
      message.bodyText,
      message.inReplyTo,
      message.referencesHeader,
      JSON.stringify(message.headers),
      ts,
      ts
    );
}

export function getSentEmail(id: string): SentEmailRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM sent_emails WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapSent(row) : undefined;
}

export function listSentEmails(): SentEmailRecord[] {
  const rows = getDatabase().prepare("SELECT * FROM sent_emails ORDER BY sent_at DESC").all() as Record<string, unknown>[];
  return rows.map(mapSent);
}

export function getFollowup(id: string): FollowupRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM email_followups WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapFollowup(row) : undefined;
}

export function getFollowupBySentId(sentEmailId: string): FollowupRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM email_followups WHERE sent_email_id = ?").get(sentEmailId) as
    | Record<string, unknown>
    | undefined;
  return row ? mapFollowup(row) : undefined;
}

export function getFollowupByDraftId(draftId: string): FollowupRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM email_followups WHERE draft_id = ?").get(draftId) as
    | Record<string, unknown>
    | undefined;
  return row ? mapFollowup(row) : undefined;
}

export function listFollowups(status?: string): FollowupRecord[] {
  const rows = (
    status
      ? getDatabase().prepare("SELECT * FROM email_followups WHERE status = ? ORDER BY suggested_at ASC").all(status)
      : getDatabase().prepare("SELECT * FROM email_followups ORDER BY suggested_at ASC").all()
  ) as Record<string, unknown>[];
  return rows.map(mapFollowup);
}

export function insertFollowup(input: {
  sentEmailId: string;
  threadId: string | null;
  subject: string;
  sentAt: string;
  waitingMs: number;
  suggestedAt: string;
  confidence: number;
  detectionReason: string;
  dayMode: string;
}): FollowupRecord {
  const existing = getFollowupBySentId(input.sentEmailId);
  if (existing) return existing;
  const id = randomUUID();
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO email_followups (
         id, sent_email_id, thread_id, subject, sent_at, waiting_ms, suggested_at, confidence,
         detection_reason, status, followup_stage, snoozed_until, draft_id, day_mode, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DETECTED', 1, NULL, NULL, ?, ?, ?)`
    )
    .run(
      id,
      input.sentEmailId,
      input.threadId,
      input.subject,
      input.sentAt,
      input.waitingMs,
      input.suggestedAt,
      input.confidence,
      input.detectionReason,
      input.dayMode,
      ts,
      ts
    );
  return getFollowup(id)!;
}

export function updateFollowup(
  id: string,
  patch: Partial<{
    status: FollowupStatus;
    waitingMs: number;
    suggestedAt: string;
    followupStage: number;
    snoozedUntil: string | null;
    draftId: string | null;
    detectionReason: string;
  }>
): FollowupRecord {
  const current = getFollowup(id);
  if (!current) {
    throw new Error(`Follow-up not found: ${id}`);
  }
  getDatabase()
    .prepare(
      `UPDATE email_followups
       SET status = ?, waiting_ms = ?, suggested_at = ?, followup_stage = ?, snoozed_until = ?, draft_id = ?,
           detection_reason = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      patch.status ?? current.status,
      patch.waitingMs ?? current.waitingMs,
      patch.suggestedAt ?? current.suggestedAt,
      patch.followupStage ?? current.followupStage,
      patch.snoozedUntil === undefined ? current.snoozedUntil : patch.snoozedUntil,
      patch.draftId === undefined ? current.draftId : patch.draftId,
      patch.detectionReason ?? current.detectionReason,
      nowIso(),
      id
    );
  return getFollowup(id)!;
}

export function publicFollowup(record: FollowupRecord) {
  const sent = getSentEmail(record.sentEmailId);
  return {
    id: record.id,
    sentEmailId: record.sentEmailId,
    threadId: record.threadId,
    subject: record.subject,
    toAddress: sent?.toAddress ?? null,
    sentAt: record.sentAt,
    waitingMs: record.waitingMs,
    waitingDays: Math.floor(record.waitingMs / (24 * 60 * 60 * 1000)),
    suggestedAt: record.suggestedAt,
    confidence: record.confidence,
    detectionReason: record.detectionReason,
    status: record.status,
    followupStage: record.followupStage,
    snoozedUntil: record.snoozedUntil,
    draftId: record.draftId,
    dayMode: record.dayMode,
    snippet: sent?.snippet ?? null
  };
}
