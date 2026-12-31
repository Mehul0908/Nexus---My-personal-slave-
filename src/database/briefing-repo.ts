import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";

export type BriefingType = "morning" | "evening";
export type BriefingSource = "ai" | "fallback";

export interface DailyBriefingRecord {
  id: string;
  briefingDate: string;
  briefingType: BriefingType;
  structured: unknown;
  priorities: unknown;
  recommendations: unknown;
  content: string;
  generationSource: BriefingSource;
  durationMs: number | null;
  generatedAt: string;
  notifiedAt: string | null;
}

export interface BriefingJobRow {
  id: string;
  title: string;
  company: string | null;
  score: number | null;
  status: string;
  deadlineAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function mapBriefing(row: Record<string, unknown>): DailyBriefingRecord {
  return {
    id: String(row.id),
    briefingDate: String(row.briefing_date),
    briefingType: String(row.briefing_type) as BriefingType,
    structured: JSON.parse(String(row.structured_json)),
    priorities: JSON.parse(String(row.priorities_json)),
    recommendations: JSON.parse(String(row.recommendations_json)),
    content: String(row.content),
    generationSource: String(row.generation_source) as BriefingSource,
    durationMs: row.duration_ms == null ? null : Number(row.duration_ms),
    generatedAt: String(row.generated_at),
    notifiedAt: row.notified_at == null ? null : String(row.notified_at)
  };
}

export function getBriefingByDateType(briefingDate: string, briefingType: BriefingType): DailyBriefingRecord | undefined {
  const row = getDatabase()
    .prepare("SELECT * FROM daily_briefings WHERE briefing_date = ? AND briefing_type = ?")
    .get(briefingDate, briefingType) as Record<string, unknown> | undefined;
  return row ? mapBriefing(row) : undefined;
}

export function getBriefingById(id: string): DailyBriefingRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM daily_briefings WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapBriefing(row) : undefined;
}

export function listBriefings(limit = 30): DailyBriefingRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM daily_briefings ORDER BY generated_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapBriefing);
}

export function saveBriefing(input: {
  briefingDate: string;
  briefingType: BriefingType;
  structured: unknown;
  priorities: unknown;
  recommendations: unknown;
  content: string;
  generationSource: BriefingSource;
  durationMs: number;
  replaceExisting?: boolean;
}): DailyBriefingRecord {
  const existing = getBriefingByDateType(input.briefingDate, input.briefingType);
  if (existing && !input.replaceExisting) {
    return existing;
  }

  const id = existing?.id ?? randomUUID();
  const generatedAt = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO daily_briefings (
         id, briefing_date, briefing_type, structured_json, priorities_json, recommendations_json,
         content, generation_source, duration_ms, generated_at, notified_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(briefing_date, briefing_type) DO UPDATE SET
         structured_json = excluded.structured_json,
         priorities_json = excluded.priorities_json,
         recommendations_json = excluded.recommendations_json,
         content = excluded.content,
         generation_source = excluded.generation_source,
         duration_ms = excluded.duration_ms,
         generated_at = excluded.generated_at`
    )
    .run(
      id,
      input.briefingDate,
      input.briefingType,
      JSON.stringify(input.structured),
      JSON.stringify(input.priorities),
      JSON.stringify(input.recommendations),
      input.content,
      input.generationSource,
      input.durationMs,
      generatedAt,
      existing?.notifiedAt ?? null
    );

  const stored = getBriefingByDateType(input.briefingDate, input.briefingType);
  if (!stored) {
    throw new Error("Briefing save failed");
  }
  return stored;
}

export function markBriefingNotified(id: string): void {
  getDatabase().prepare("UPDATE daily_briefings SET notified_at = ? WHERE id = ?").run(nowIso(), id);
}

export function recordBriefingRun(input: {
  briefingDate: string;
  briefingType: BriefingType;
  status: "succeeded" | "failed";
  durationMs: number;
  errorText?: string;
}): void {
  getDatabase()
    .prepare(
      `INSERT INTO briefing_runs (id, briefing_date, briefing_type, status, duration_ms, error_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(randomUUID(), input.briefingDate, input.briefingType, input.status, input.durationMs, input.errorText ?? null, nowIso());
}

export function getBriefingAnalytics(): {
  generated: number;
  failures: number;
  averageDurationMs: number;
} {
  const generated = getDatabase().prepare("SELECT COUNT(*) AS c FROM daily_briefings").get() as { c: number };
  const failures = getDatabase().prepare("SELECT COUNT(*) AS c FROM briefing_runs WHERE status = 'failed'").get() as { c: number };
  const avg = getDatabase().prepare("SELECT AVG(duration_ms) AS avg_ms FROM daily_briefings WHERE duration_ms IS NOT NULL").get() as {
    avg_ms: number | null;
  };
  return {
    generated: Number(generated.c),
    failures: Number(failures.c),
    averageDurationMs: avg.avg_ms == null ? 0 : Math.round(Number(avg.avg_ms))
  };
}

export function listJobsForBriefing(limit = 40): BriefingJobRow[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM jobs ORDER BY COALESCE(score, 0) DESC, updated_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    company: row.company == null ? null : String(row.company),
    score: row.score == null ? null : Number(row.score),
    status: String(row.status),
    deadlineAt: row.deadline_at == null ? null : String(row.deadline_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  }));
}

export function listApprovalsHandledSince(sinceIso: string): Array<{ id: string; actionType: string; status: string; decidedAt: string | null }> {
  const rows = getDatabase()
    .prepare(
      `SELECT id, action_type, status, decided_at FROM approvals
       WHERE decided_at IS NOT NULL AND decided_at >= ?
       ORDER BY decided_at DESC`
    )
    .all(sinceIso) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    actionType: String(row.action_type),
    status: String(row.status),
    decidedAt: row.decided_at == null ? null : String(row.decided_at)
  }));
}
