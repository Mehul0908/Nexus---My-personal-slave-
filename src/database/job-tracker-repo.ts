import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";
import { getJob, type JobRecord } from "./productivity-repo.js";

export const JOB_STATUSES = [
  "SAVED",
  "PREPARING",
  "APPLIED",
  "ASSESSMENT",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
  "GHOSTED"
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

const HUNT_INBOX_SOURCES = new Set(["linkedin-alert", "naukri-alert", "remotive", "jobicy", "remoteok"]);

export function isHuntInboxJob(job: { status: string; source?: string | null }): boolean {
  return job.status === "SAVED" && Boolean(job.source && HUNT_INBOX_SOURCES.has(job.source));
}

export function isTrackedJob(job: { status: string; source?: string | null }): boolean {
  if (job.status !== "SAVED") return true;
  const source = job.source ?? "manual";
  return source === "manual";
}

export interface JobActivityRecord {
  id: string;
  jobId: string;
  activityType: string;
  title: string;
  details: string | null;
  sourceType: string | null;
  sourceId: string | null;
  createdAt: string;
}

export interface JobSuggestionRecord {
  id: string;
  jobId: string;
  emailId: string | null;
  eventType: string;
  suggestedStatus: string;
  confidence: number;
  reason: string;
  extractedAt: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function isJobStatus(value: string): value is JobStatus {
  return (JOB_STATUSES as readonly string[]).includes(value);
}

export function listTrackerJobs(limit = 500): JobRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM jobs ORDER BY updated_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map((row) => getJob(String(row.id))).filter((job): job is JobRecord => Boolean(job));
}

export function findDuplicateJob(input: {
  title: string;
  company?: string | null;
  url?: string | null;
  sourceEmailId?: string | null;
  excludeId?: string;
}): JobRecord | undefined {
  const jobs = listTrackerJobs(1000);
  const title = normalize(input.title);
  const company = normalize(input.company ?? "");
  const url = normalizeUrl(input.url ?? "");
  return jobs.find((job) => {
    if (input.excludeId && job.id === input.excludeId) return false;
    if (input.sourceEmailId && job.sourceEmailId === input.sourceEmailId) return true;
    if (url && normalizeUrl(job.url ?? "") === url) return true;
    return Boolean(title && company && normalize(job.title) === title && normalize(job.company ?? "") === company);
  });
}

export function insertTrackerJob(input: {
  id?: string;
  title: string;
  company?: string | null;
  url?: string | null;
  description?: string | null;
  sourceEmailId?: string | null;
  status?: JobStatus;
  deadlineAt?: string | null;
  location?: string | null;
  workMode?: string | null;
  salaryRange?: string | null;
  source?: string | null;
  discoveredAt?: string | null;
  appliedAt?: string | null;
  priority?: string | null;
  resumeVersion?: string | null;
  coverLetter?: string | null;
  recruiterName?: string | null;
  recruiterEmail?: string | null;
  notes?: string | null;
  nextAction?: string | null;
  nextActionAt?: string | null;
  postedAt?: string | null;
}): JobRecord {
  const id = input.id ?? randomUUID();
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO jobs (
        id, title, company, url, description, source_email_id, score, score_reasons, status, deadline_at,
        created_at, updated_at, location, work_mode, salary_range, source, discovered_at, applied_at, priority,
        resume_version, cover_letter, recruiter_name, recruiter_email, notes, next_action, next_action_at, posted_at
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.title,
      input.company ?? null,
      input.url ?? null,
      input.description ?? null,
      input.sourceEmailId ?? null,
      input.status ?? "SAVED",
      input.deadlineAt ?? null,
      ts,
      ts,
      input.location ?? null,
      input.workMode ?? null,
      input.salaryRange ?? null,
      input.source ?? (input.sourceEmailId ? "gmail" : "manual"),
      input.discoveredAt ?? ts,
      input.appliedAt ?? null,
      input.priority ?? "medium",
      input.resumeVersion ?? null,
      input.coverLetter ?? null,
      input.recruiterName ?? null,
      input.recruiterEmail ?? null,
      input.notes ?? null,
      input.nextAction ?? null,
      input.nextActionAt ?? null,
      input.postedAt ?? input.discoveredAt ?? ts
    );
  const created = getJob(id);
  if (!created) {
    throw new Error("Job was not stored.");
  }
  return created;
}

export function updateTrackerJob(
  id: string,
  patch: Partial<{
    title: string;
    company: string | null;
    url: string | null;
    description: string | null;
    deadlineAt: string | null;
    location: string | null;
    workMode: string | null;
    salaryRange: string | null;
    source: string | null;
    appliedAt: string | null;
    priority: string;
    resumeVersion: string | null;
    coverLetter: string | null;
    recruiterName: string | null;
    recruiterEmail: string | null;
    notes: string | null;
    nextAction: string | null;
    nextActionAt: string | null;
    status: JobStatus;
  }>
): JobRecord {
  const current = getJob(id);
  if (!current) {
    throw new Error("Job not found.");
  }
  const next = {
    title: patch.title ?? current.title,
    company: patch.company !== undefined ? patch.company : current.company,
    url: patch.url !== undefined ? patch.url : current.url,
    description: patch.description !== undefined ? patch.description : current.description,
    deadlineAt: patch.deadlineAt !== undefined ? patch.deadlineAt : current.deadlineAt,
    location: patch.location !== undefined ? patch.location : current.location,
    workMode: patch.workMode !== undefined ? patch.workMode : current.workMode,
    salaryRange: patch.salaryRange !== undefined ? patch.salaryRange : current.salaryRange,
    source: patch.source !== undefined ? patch.source : current.source,
    appliedAt: patch.appliedAt !== undefined ? patch.appliedAt : current.appliedAt,
    priority: patch.priority ?? current.priority,
    resumeVersion: patch.resumeVersion !== undefined ? patch.resumeVersion : current.resumeVersion,
    coverLetter: patch.coverLetter !== undefined ? patch.coverLetter : current.coverLetter,
    recruiterName: patch.recruiterName !== undefined ? patch.recruiterName : current.recruiterName,
    recruiterEmail: patch.recruiterEmail !== undefined ? patch.recruiterEmail : current.recruiterEmail,
    notes: patch.notes !== undefined ? patch.notes : current.notes,
    nextAction: patch.nextAction !== undefined ? patch.nextAction : current.nextAction,
    nextActionAt: patch.nextActionAt !== undefined ? patch.nextActionAt : current.nextActionAt,
    status: patch.status ?? current.status
  };
  getDatabase()
    .prepare(
      `UPDATE jobs SET
        title = ?, company = ?, url = ?, description = ?, deadline_at = ?, location = ?, work_mode = ?,
        salary_range = ?, source = ?, applied_at = ?, priority = ?, resume_version = ?, cover_letter = ?,
        recruiter_name = ?, recruiter_email = ?, notes = ?, next_action = ?, next_action_at = ?, status = ?,
        updated_at = ?
       WHERE id = ?`
    )
    .run(
      next.title,
      next.company,
      next.url,
      next.description,
      next.deadlineAt,
      next.location,
      next.workMode,
      next.salaryRange,
      next.source,
      next.appliedAt,
      next.priority,
      next.resumeVersion,
      next.coverLetter,
      next.recruiterName,
      next.recruiterEmail,
      next.notes,
      next.nextAction,
      next.nextActionAt,
      next.status,
      nowIso(),
      id
    );
  const updated = getJob(id);
  if (!updated) {
    throw new Error("Job not found.");
  }
  return updated;
}

export function deleteTrackerJob(id: string): void {
  const db = getDatabase();
  db.prepare("DELETE FROM job_status_suggestions WHERE job_id = ?").run(id);
  db.prepare("DELETE FROM job_activity WHERE job_id = ?").run(id);
  db.prepare("DELETE FROM job_documents WHERE job_id = ?").run(id);
  db.prepare("DELETE FROM jobs WHERE id = ?").run(id);
}

export function addJobActivity(input: {
  jobId: string;
  activityType: string;
  title: string;
  details?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
}): JobActivityRecord {
  const id = randomUUID();
  const createdAt = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO job_activity (id, job_id, activity_type, title, details, source_type, source_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.jobId,
      input.activityType,
      input.title,
      input.details ?? null,
      input.sourceType ?? null,
      input.sourceId ?? null,
      createdAt
    );
  return {
    id,
    jobId: input.jobId,
    activityType: input.activityType,
    title: input.title,
    details: input.details ?? null,
    sourceType: input.sourceType ?? null,
    sourceId: input.sourceId ?? null,
    createdAt
  };
}

export function listJobActivity(jobId: string, limit = 100): JobActivityRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM job_activity WHERE job_id = ? ORDER BY created_at DESC LIMIT ?")
    .all(jobId, limit) as Record<string, unknown>[];
  return rows.map(mapActivity);
}

export function listRecentJobActivity(limit = 20): JobActivityRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM job_activity ORDER BY created_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapActivity);
}

export function hasJobActivity(jobId: string, activityType: string | null, sourceId?: string): boolean {
  if (!activityType) return false;
  const row = sourceId
    ? getDatabase()
        .prepare("SELECT id FROM job_activity WHERE job_id = ? AND activity_type = ? AND source_id = ?")
        .get(jobId, activityType, sourceId)
    : getDatabase().prepare("SELECT id FROM job_activity WHERE job_id = ? AND activity_type = ?").get(jobId, activityType);
  return Boolean(row);
}

export function insertSuggestion(input: {
  jobId: string;
  emailId?: string | null;
  eventType: string;
  suggestedStatus: string;
  confidence: number;
  reason: string;
  extractedAt?: string | null;
}): JobSuggestionRecord | undefined {
  const existing = getDatabase()
    .prepare("SELECT * FROM job_status_suggestions WHERE job_id = ? AND IFNULL(email_id, '') = ? AND event_type = ?")
    .get(input.jobId, input.emailId ?? "", input.eventType) as Record<string, unknown> | undefined;
  if (existing) {
    return mapSuggestion(existing);
  }
  const id = randomUUID();
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO job_status_suggestions (
        id, job_id, email_id, event_type, suggested_status, confidence, reason, extracted_at, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
    )
    .run(
      id,
      input.jobId,
      input.emailId ?? null,
      input.eventType,
      input.suggestedStatus,
      input.confidence,
      input.reason,
      input.extractedAt ?? null,
      ts,
      ts
    );
  return getSuggestion(id);
}

export function getSuggestion(id: string): JobSuggestionRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM job_status_suggestions WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapSuggestion(row) : undefined;
}

export function listSuggestions(status = "pending"): JobSuggestionRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM job_status_suggestions WHERE status = ? ORDER BY created_at DESC")
    .all(status) as Record<string, unknown>[];
  return rows.map(mapSuggestion);
}

export function updateSuggestionStatus(id: string, status: string): JobSuggestionRecord | undefined {
  getDatabase().prepare("UPDATE job_status_suggestions SET status = ?, updated_at = ? WHERE id = ?").run(status, nowIso(), id);
  return getSuggestion(id);
}

function mapActivity(row: Record<string, unknown>): JobActivityRecord {
  return {
    id: String(row.id),
    jobId: String(row.job_id),
    activityType: String(row.activity_type),
    title: String(row.title),
    details: row.details == null ? null : String(row.details),
    sourceType: row.source_type == null ? null : String(row.source_type),
    sourceId: row.source_id == null ? null : String(row.source_id),
    createdAt: String(row.created_at)
  };
}

function mapSuggestion(row: Record<string, unknown>): JobSuggestionRecord {
  return {
    id: String(row.id),
    jobId: String(row.job_id),
    emailId: row.email_id == null ? null : String(row.email_id),
    eventType: String(row.event_type),
    suggestedStatus: String(row.suggested_status),
    confidence: Number(row.confidence),
    reason: String(row.reason),
    extractedAt: row.extracted_at == null ? null : String(row.extracted_at),
    status: String(row.status),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeUrl(value: string): string {
  return value.trim().toLowerCase().replace(/\/+$/, "");
}
