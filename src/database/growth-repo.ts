import { getDatabase } from "./db.js";
import type { GrowthDifficulty, GrowthTrack } from "../growth/questions.js";

export type GrowthItemStatus = "pending" | "done";

export interface GrowthSettingsRecord {
  dsaDifficulty: GrowthDifficulty;
  systemDesignDifficulty: GrowthDifficulty;
  updatedAt: string;
}

export interface GrowthDayRecord {
  dayKey: string;
  dsaQuestionId: string;
  dsaDifficulty: GrowthDifficulty;
  dsaStatus: GrowthItemStatus;
  dsaNotes: string | null;
  dsaCompletedAt: string | null;
  systemDesignQuestionId: string;
  systemDesignDifficulty: GrowthDifficulty;
  systemDesignStatus: GrowthItemStatus;
  systemDesignNotes: string | null;
  systemDesignCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function asDifficulty(value: unknown): GrowthDifficulty {
  return value === "easy" || value === "hard" ? value : "medium";
}

function asStatus(value: unknown): GrowthItemStatus {
  return value === "done" ? "done" : "pending";
}

function mapDay(row: Record<string, unknown>): GrowthDayRecord {
  return {
    dayKey: String(row.day_key),
    dsaQuestionId: String(row.dsa_question_id),
    dsaDifficulty: asDifficulty(row.dsa_difficulty),
    dsaStatus: asStatus(row.dsa_status),
    dsaNotes: row.dsa_notes == null ? null : String(row.dsa_notes),
    dsaCompletedAt: row.dsa_completed_at == null ? null : String(row.dsa_completed_at),
    systemDesignQuestionId: String(row.system_design_question_id),
    systemDesignDifficulty: asDifficulty(row.system_design_difficulty),
    systemDesignStatus: asStatus(row.system_design_status),
    systemDesignNotes: row.system_design_notes == null ? null : String(row.system_design_notes),
    systemDesignCompletedAt: row.system_design_completed_at == null ? null : String(row.system_design_completed_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}

export function getGrowthSettings(): GrowthSettingsRecord {
  const row = getDatabase().prepare("SELECT * FROM growth_settings WHERE id = 1").get() as Record<string, unknown> | undefined;
  if (!row) {
    const stamp = nowIso();
    getDatabase()
      .prepare(
        "INSERT INTO growth_settings (id, dsa_difficulty, system_design_difficulty, updated_at) VALUES (1, 'medium', 'medium', ?)"
      )
      .run(stamp);
    return { dsaDifficulty: "medium", systemDesignDifficulty: "medium", updatedAt: stamp };
  }
  return {
    dsaDifficulty: asDifficulty(row.dsa_difficulty),
    systemDesignDifficulty: asDifficulty(row.system_design_difficulty),
    updatedAt: String(row.updated_at)
  };
}

export function saveGrowthSettings(input: {
  dsaDifficulty?: GrowthDifficulty;
  systemDesignDifficulty?: GrowthDifficulty;
}): GrowthSettingsRecord {
  const current = getGrowthSettings();
  const next = {
    dsaDifficulty: input.dsaDifficulty ?? current.dsaDifficulty,
    systemDesignDifficulty: input.systemDesignDifficulty ?? current.systemDesignDifficulty,
    updatedAt: nowIso()
  };
  getDatabase()
    .prepare(
      `INSERT INTO growth_settings (id, dsa_difficulty, system_design_difficulty, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         dsa_difficulty = excluded.dsa_difficulty,
         system_design_difficulty = excluded.system_design_difficulty,
         updated_at = excluded.updated_at`
    )
    .run(next.dsaDifficulty, next.systemDesignDifficulty, next.updatedAt);
  return next;
}

export function getGrowthDay(dayKey: string): GrowthDayRecord | null {
  const row = getDatabase().prepare("SELECT * FROM growth_days WHERE day_key = ?").get(dayKey) as
    | Record<string, unknown>
    | undefined;
  return row ? mapDay(row) : null;
}

export function listGrowthDays(limit = 60): GrowthDayRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM growth_days ORDER BY day_key DESC LIMIT ?")
    .all(limit) as Array<Record<string, unknown>>;
  return rows.map(mapDay);
}

export function listAssignedQuestionIds(track: GrowthTrack): string[] {
  const column = track === "dsa" ? "dsa_question_id" : "system_design_question_id";
  const rows = getDatabase()
    .prepare(`SELECT DISTINCT ${column} AS question_id FROM growth_days`)
    .all() as Array<{ question_id: string }>;
  return rows.map((row) => row.question_id);
}

export function upsertGrowthDay(record: Omit<GrowthDayRecord, "createdAt" | "updatedAt"> & { createdAt?: string }): GrowthDayRecord {
  const existing = getGrowthDay(record.dayKey);
  const stamp = nowIso();
  const createdAt = existing?.createdAt ?? record.createdAt ?? stamp;
  getDatabase()
    .prepare(
      `INSERT INTO growth_days (
         day_key, dsa_question_id, dsa_difficulty, dsa_status, dsa_notes, dsa_completed_at,
         system_design_question_id, system_design_difficulty, system_design_status, system_design_notes, system_design_completed_at,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(day_key) DO UPDATE SET
         dsa_question_id = excluded.dsa_question_id,
         dsa_difficulty = excluded.dsa_difficulty,
         dsa_status = excluded.dsa_status,
         dsa_notes = excluded.dsa_notes,
         dsa_completed_at = excluded.dsa_completed_at,
         system_design_question_id = excluded.system_design_question_id,
         system_design_difficulty = excluded.system_design_difficulty,
         system_design_status = excluded.system_design_status,
         system_design_notes = excluded.system_design_notes,
         system_design_completed_at = excluded.system_design_completed_at,
         updated_at = excluded.updated_at`
    )
    .run(
      record.dayKey,
      record.dsaQuestionId,
      record.dsaDifficulty,
      record.dsaStatus,
      record.dsaNotes,
      record.dsaCompletedAt,
      record.systemDesignQuestionId,
      record.systemDesignDifficulty,
      record.systemDesignStatus,
      record.systemDesignNotes,
      record.systemDesignCompletedAt,
      createdAt,
      stamp
    );
  return getGrowthDay(record.dayKey)!;
}
