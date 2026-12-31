import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";

export type EventCategory = "gmail" | "jobs" | "productivity" | "approvals" | "system";
export type EventStatus = "started" | "succeeded" | "failed" | "skipped";

export interface AutomationEventRecord {
  id: string;
  eventType: string;
  category: EventCategory;
  title: string;
  description: string;
  status: EventStatus;
  sourceModule: string;
  relatedId: string | null;
  dedupeKey: string | null;
  metadata: Record<string, unknown> | null;
  executionId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  errorCategory: string | null;
  retryCount: number | null;
  createdAt: string;
}

export interface AutomationExecutionRecord {
  id: string;
  workflowType: string;
  status: EventStatus;
  relatedId: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  errorCategory: string | null;
  retryCount: number;
  createdAt: string;
}

export interface EventListQuery {
  category?: EventCategory;
  status?: EventStatus;
  eventType?: string;
  limit: number;
  offset: number;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function insertAutomationEvent(input: {
  eventType: string;
  category: EventCategory;
  title: string;
  description: string;
  status: EventStatus;
  sourceModule: string;
  relatedId?: string | null;
  dedupeKey?: string | null;
  metadata?: Record<string, unknown> | null;
  executionId?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  durationMs?: number | null;
  errorCategory?: string | null;
  retryCount?: number | null;
}): { event: AutomationEventRecord; created: boolean } {
  if (input.dedupeKey) {
    const existing = getAutomationEventByDedupeKey(input.dedupeKey);
    if (existing) {
      return { event: existing, created: false };
    }
  }

  const id = randomUUID();
  const createdAt = nowIso();
  try {
    getDatabase()
      .prepare(
        `INSERT INTO automation_events (
           id, event_type, category, title, description, status, source_module, related_id, dedupe_key,
           metadata_json, execution_id, started_at, completed_at, duration_ms, error_category, retry_count, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.eventType,
        input.category,
        input.title,
        input.description,
        input.status,
        input.sourceModule,
        input.relatedId ?? null,
        input.dedupeKey ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
        input.executionId ?? null,
        input.startedAt ?? null,
        input.completedAt ?? null,
        input.durationMs ?? null,
        input.errorCategory ?? null,
        input.retryCount ?? null,
        createdAt
      );
  } catch (error) {
    if (input.dedupeKey) {
      const existing = getAutomationEventByDedupeKey(input.dedupeKey);
      if (existing) {
        return { event: existing, created: false };
      }
    }
    throw error;
  }

  const stored = getAutomationEvent(id);
  if (!stored) {
    throw new Error("Event insert failed");
  }
  return { event: stored, created: true };
}

export function getAutomationEvent(id: string): AutomationEventRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM automation_events WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapEvent(row) : undefined;
}

export function getAutomationEventByDedupeKey(dedupeKey: string): AutomationEventRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM automation_events WHERE dedupe_key = ?").get(dedupeKey) as
    | Record<string, unknown>
    | undefined;
  return row ? mapEvent(row) : undefined;
}

export function listAutomationEvents(query: EventListQuery): { events: AutomationEventRecord[]; total: number } {
  const clauses: string[] = [];
  const values: Array<string | number> = [];
  if (query.category) {
    clauses.push("category = ?");
    values.push(query.category);
  }
  if (query.status) {
    clauses.push("status = ?");
    values.push(query.status);
  }
  if (query.eventType) {
    clauses.push("event_type = ?");
    values.push(query.eventType);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const totalRow = getDatabase()
    .prepare(`SELECT COUNT(*) AS c FROM automation_events ${where}`)
    .get(...values) as { c: number };
  const rows = getDatabase()
    .prepare(`SELECT * FROM automation_events ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
    .all(...values, query.limit, query.offset) as Record<string, unknown>[];
  return { events: rows.map(mapEvent), total: Number(totalRow.c) };
}

export function insertAutomationExecution(input: {
  workflowType: string;
  relatedId?: string | null;
}): AutomationExecutionRecord {
  const id = randomUUID();
  const startedAt = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO automation_executions (
         id, workflow_type, status, related_id, started_at, completed_at, duration_ms, error_category, retry_count, created_at
       ) VALUES (?, ?, 'started', ?, ?, NULL, NULL, NULL, 0, ?)`
    )
    .run(id, input.workflowType, input.relatedId ?? null, startedAt, startedAt);
  const stored = getAutomationExecution(id);
  if (!stored) {
    throw new Error("Execution insert failed");
  }
  return stored;
}

export function completeAutomationExecution(
  id: string,
  status: Exclude<EventStatus, "started">,
  options?: { errorCategory?: string | null; retryCount?: number }
): AutomationExecutionRecord | undefined {
  const existing = getAutomationExecution(id);
  if (!existing) return undefined;
  const completedAt = nowIso();
  const durationMs = Math.max(0, new Date(completedAt).getTime() - new Date(existing.startedAt).getTime());
  getDatabase()
    .prepare(
      `UPDATE automation_executions
       SET status = ?, completed_at = ?, duration_ms = ?, error_category = ?, retry_count = ?
       WHERE id = ?`
    )
    .run(
      status,
      completedAt,
      durationMs,
      options?.errorCategory ?? null,
      options?.retryCount ?? existing.retryCount,
      id
    );
  return getAutomationExecution(id);
}

export function getAutomationExecution(id: string): AutomationExecutionRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM automation_executions WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapExecution(row) : undefined;
}

function mapEvent(row: Record<string, unknown>): AutomationEventRecord {
  return {
    id: String(row.id),
    eventType: String(row.event_type),
    category: row.category as EventCategory,
    title: String(row.title),
    description: String(row.description),
    status: row.status as EventStatus,
    sourceModule: String(row.source_module),
    relatedId: row.related_id == null ? null : String(row.related_id),
    dedupeKey: row.dedupe_key == null ? null : String(row.dedupe_key),
    metadata: row.metadata_json == null ? null : (JSON.parse(String(row.metadata_json)) as Record<string, unknown>),
    executionId: row.execution_id == null ? null : String(row.execution_id),
    startedAt: row.started_at == null ? null : String(row.started_at),
    completedAt: row.completed_at == null ? null : String(row.completed_at),
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    errorCategory: row.error_category == null ? null : String(row.error_category),
    retryCount: row.retry_count == null ? null : Number(row.retry_count),
    createdAt: String(row.created_at)
  };
}

function mapExecution(row: Record<string, unknown>): AutomationExecutionRecord {
  return {
    id: String(row.id),
    workflowType: String(row.workflow_type),
    status: row.status as EventStatus,
    relatedId: row.related_id == null ? null : String(row.related_id),
    startedAt: String(row.started_at),
    completedAt: row.completed_at == null ? null : String(row.completed_at),
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    errorCategory: row.error_category == null ? null : String(row.error_category),
    retryCount: Number(row.retry_count ?? 0),
    createdAt: String(row.created_at)
  };
}
