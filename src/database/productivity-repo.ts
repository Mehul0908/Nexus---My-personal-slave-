import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";
import { safeEmitAutomationEvent } from "../services/event-service.js";

function nowIso(): string {
  return new Date().toISOString();
}

export interface ReminderRecord {
  id: string;
  title: string;
  notes: string | null;
  dueAt: string;
  status: string;
  relatedId: string | null;
  createdAt: string;
  overdueEmailedAt: string | null;
}

function mapReminder(row: Record<string, unknown>): ReminderRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    notes: row.notes == null ? null : String(row.notes),
    dueAt: String(row.due_at),
    status: String(row.status),
    relatedId: row.related_id == null ? null : String(row.related_id),
    createdAt: String(row.created_at),
    overdueEmailedAt: row.overdue_emailed_at == null ? null : String(row.overdue_emailed_at)
  };
}

export interface CalendarEventRecord {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  source: string;
  location: string | null;
  notes: string | null;
  relatedId: string | null;
}

export interface JobRecord {
  id: string;
  title: string;
  company: string | null;
  url: string | null;
  description: string | null;
  sourceEmailId: string | null;
  score: number | null;
  scoreReasons: string[];
  status: string;
  deadlineAt: string | null;
  location: string | null;
  workMode: string | null;
  salaryRange: string | null;
  source: string | null;
  discoveredAt: string | null;
  appliedAt: string | null;
  priority: string;
  resumeVersion: string | null;
  coverLetter: string | null;
  recruiterName: string | null;
  recruiterEmail: string | null;
  notes: string | null;
  nextAction: string | null;
  nextActionAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  postedAt: string | null;
}

export function createReminder(input: { title: string; notes?: string; dueAt: string; relatedId?: string }): string {
  const id = randomUUID();
  getDatabase()
    .prepare(
      `INSERT INTO reminders (id, title, notes, due_at, status, related_id, created_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    )
    .run(id, input.title, input.notes ?? null, input.dueAt, input.relatedId ?? null, nowIso());
  safeEmitAutomationEvent({
    eventType: "productivity.reminder.created",
    category: "productivity",
    title: "Reminder created",
    description: input.title,
    status: "succeeded",
    sourceModule: "productivity-repo",
    relatedId: id,
    dedupeKey: `productivity.reminder.created:${id}`,
    metadata: { dueAt: input.dueAt }
  });
  return id;
}

export function listReminders(status?: string): ReminderRecord[] {
  const rows = (
    status
      ? getDatabase().prepare("SELECT * FROM reminders WHERE status = ? ORDER BY due_at ASC").all(status)
      : getDatabase().prepare("SELECT * FROM reminders ORDER BY due_at ASC").all()
  ) as Record<string, unknown>[];
  return rows.map(mapReminder);
}

export function dueReminders(now = new Date().toISOString()): ReminderRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM reminders WHERE status = 'pending' AND due_at <= ? AND notified_at IS NULL ORDER BY due_at ASC")
    .all(now) as Record<string, unknown>[];
  return rows.map(mapReminder);
}

export function unfinishedRemindersOlderThan(cutoffIso: string): ReminderRecord[] {
  const rows = getDatabase()
    .prepare(
      "SELECT * FROM reminders WHERE status = 'pending' AND created_at <= ? AND overdue_emailed_at IS NULL ORDER BY created_at ASC"
    )
    .all(cutoffIso) as Record<string, unknown>[];
  return rows.map(mapReminder);
}

export function markReminderOverdueEmailed(id: string): void {
  getDatabase().prepare("UPDATE reminders SET overdue_emailed_at = ? WHERE id = ?").run(nowIso(), id);
}

export function getReminder(id: string): ReminderRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM reminders WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapReminder(row) : undefined;
}

export function deleteReminder(id: string): boolean {
  const existing = getReminder(id);
  if (!existing) return false;
  getDatabase().prepare("DELETE FROM reminders WHERE id = ?").run(id);
  safeEmitAutomationEvent({
    eventType: "productivity.reminder.deleted",
    category: "productivity",
    title: "Task deleted",
    description: existing.title,
    status: "succeeded",
    sourceModule: "productivity-repo",
    relatedId: id,
    dedupeKey: `productivity.reminder.deleted:${id}`
  });
  return true;
}

export function markReminderNotified(id: string): void {
  getDatabase().prepare("UPDATE reminders SET notified_at = ? WHERE id = ?").run(nowIso(), id);
}

export function completeReminder(id: string): void {
  getDatabase().prepare("UPDATE reminders SET status = 'done' WHERE id = ?").run(id);
  safeEmitAutomationEvent({
    eventType: "productivity.reminder.completed",
    category: "productivity",
    title: "Reminder completed",
    description: `Reminder ${id} marked done.`,
    status: "succeeded",
    sourceModule: "productivity-repo",
    relatedId: id,
    dedupeKey: `productivity.reminder.completed:${id}`
  });
}

export function upsertCalendarEvent(event: Omit<CalendarEventRecord, "id"> & { id?: string }): string {
  const id = event.id ?? randomUUID();
  getDatabase()
    .prepare(
      `INSERT INTO calendar_events (id, title, starts_at, ends_at, source, location, notes, related_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         starts_at = excluded.starts_at,
         ends_at = excluded.ends_at,
         location = excluded.location,
         notes = excluded.notes`
    )
    .run(
      id,
      event.title,
      event.startsAt,
      event.endsAt,
      event.source,
      event.location,
      event.notes,
      event.relatedId,
      nowIso()
    );
  return id;
}

export function listUpcomingEvents(limit = 20): CalendarEventRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM calendar_events WHERE starts_at >= ? ORDER BY starts_at ASC LIMIT ?")
    .all(new Date(Date.now() - 60 * 60 * 1000).toISOString(), limit) as Record<string, unknown>[];
  return rows.map(mapEvent);
}

export function listEventsBetween(startIso: string, endIso: string): CalendarEventRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM calendar_events WHERE starts_at >= ? AND starts_at <= ? ORDER BY starts_at ASC")
    .all(startIso, endIso) as Record<string, unknown>[];
  return rows.map(mapEvent);
}

function mapEvent(row: Record<string, unknown>): CalendarEventRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    startsAt: String(row.starts_at),
    endsAt: row.ends_at == null ? null : String(row.ends_at),
    source: String(row.source),
    location: row.location == null ? null : String(row.location),
    notes: row.notes == null ? null : String(row.notes),
    relatedId: row.related_id == null ? null : String(row.related_id)
  };
}

export function upsertJob(job: {
  id?: string;
  title: string;
  company?: string | null;
  url?: string | null;
  description?: string | null;
  sourceEmailId?: string | null;
  score?: number | null;
  scoreReasons?: string[];
  status?: string;
  deadlineAt?: string | null;
}): string {
  const id = job.id ?? (job.sourceEmailId ? `email:${job.sourceEmailId}` : randomUUID());
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO jobs (id, title, company, url, description, source_email_id, score, score_reasons, status, deadline_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         company = excluded.company,
         url = excluded.url,
         description = excluded.description,
         score = excluded.score,
         score_reasons = excluded.score_reasons,
         deadline_at = excluded.deadline_at,
         updated_at = excluded.updated_at`
    )
    .run(
      id,
      job.title,
      job.company ?? null,
      job.url ?? null,
      job.description ?? null,
      job.sourceEmailId ?? null,
      job.score ?? null,
      JSON.stringify(job.scoreReasons ?? []),
      job.status ?? "SAVED",
      job.deadlineAt ?? null,
      ts,
      ts
    );
  return id;
}

export function listJobs(limit = 30): JobRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM jobs ORDER BY COALESCE(score, 0) DESC, updated_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapJob);
}

export function getJob(id: string): JobRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapJob(row) : undefined;
}

function optionalText(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

function mapJob(row: Record<string, unknown>): JobRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    company: optionalText(row.company),
    url: optionalText(row.url),
    description: optionalText(row.description),
    sourceEmailId: optionalText(row.source_email_id),
    score: row.score == null ? null : Number(row.score),
    scoreReasons: row.score_reasons ? (JSON.parse(String(row.score_reasons)) as string[]) : [],
    status: String(row.status),
    deadlineAt: optionalText(row.deadline_at),
    location: optionalText(row.location),
    workMode: optionalText(row.work_mode),
    salaryRange: optionalText(row.salary_range),
    source: optionalText(row.source),
    discoveredAt: optionalText(row.discovered_at) ?? optionalText(row.created_at),
    appliedAt: optionalText(row.applied_at),
    priority: optionalText(row.priority) ?? "medium",
    resumeVersion: optionalText(row.resume_version),
    coverLetter: optionalText(row.cover_letter),
    recruiterName: optionalText(row.recruiter_name),
    recruiterEmail: optionalText(row.recruiter_email),
    notes: optionalText(row.notes),
    nextAction: optionalText(row.next_action),
    nextActionAt: optionalText(row.next_action_at),
    createdAt: optionalText(row.created_at),
    updatedAt: optionalText(row.updated_at),
    postedAt: optionalText(row.posted_at) ?? optionalText(row.discovered_at) ?? optionalText(row.created_at)
  };
}

export function saveJobDocument(jobId: string, docType: string, content: string): string {
  const id = randomUUID();
  getDatabase()
    .prepare("INSERT INTO job_documents (id, job_id, doc_type, content, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, jobId, docType, content, nowIso());
  return id;
}

export function listJobDocuments(jobId: string): Array<{ id: string; docType: string; content: string; createdAt: string }> {
  const rows = getDatabase()
    .prepare("SELECT * FROM job_documents WHERE job_id = ? ORDER BY created_at DESC")
    .all(jobId) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    docType: String(row.doc_type),
    content: String(row.content),
    createdAt: String(row.created_at)
  }));
}

export function saveDailySummary(dayKey: string, content: string): void {
  getDatabase()
    .prepare(
      `INSERT INTO daily_summaries (day_key, content, created_at) VALUES (?, ?, ?)
       ON CONFLICT(day_key) DO UPDATE SET content = excluded.content, created_at = excluded.created_at`
    )
    .run(dayKey, content, nowIso());
}

export function getDailySummary(dayKey: string): string | undefined {
  const row = getDatabase().prepare("SELECT content FROM daily_summaries WHERE day_key = ?").get(dayKey) as
    | { content: string }
    | undefined;
  return row?.content;
}
