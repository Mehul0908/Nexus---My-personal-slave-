import { randomUUID } from "node:crypto";
import { getDatabase } from "./db.js";
import { commandPlanSchema, type CommandIntent, type CommandPlan } from "../ai/command-schemas.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";

export type CommandStatus = "needs_confirmation" | "executed" | "cancelled" | "failed" | "unknown";

export interface CommandHistoryRecord {
  id: string;
  userInput: string;
  intent: CommandIntent | string;
  status: CommandStatus | string;
  resultSummary: string | null;
  plan: CommandPlan | null;
  createdAt: string;
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createCommandHistory(input: {
  userInput: string;
  intent: string;
  status: CommandStatus;
  resultSummary?: string | null;
  plan?: CommandPlan | null;
}): string {
  const id = randomUUID();
  const ts = nowIso();
  getDatabase()
    .prepare(
      `INSERT INTO command_history (id, user_input, intent, status, result_summary, plan_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      sanitizeUntrustedText(input.userInput, 500),
      input.intent,
      input.status,
      input.resultSummary ? sanitizeUntrustedText(input.resultSummary, 4000) : null,
      input.plan ? JSON.stringify(input.plan) : null,
      ts,
      ts
    );
  return id;
}

export function updateCommandHistory(
  id: string,
  status: CommandStatus,
  resultSummary?: string | null
): void {
  getDatabase()
    .prepare("UPDATE command_history SET status = ?, result_summary = ?, updated_at = ? WHERE id = ?")
    .run(status, resultSummary ? sanitizeUntrustedText(resultSummary, 4000) : null, nowIso(), id);
}

export function getCommandHistory(id: string): CommandHistoryRecord | undefined {
  const row = getDatabase().prepare("SELECT * FROM command_history WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapCommand(row) : undefined;
}

export function listCommandHistory(limit = 30): CommandHistoryRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM command_history ORDER BY created_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapCommand);
}

function parseStoredPlan(value: unknown): CommandPlan | null {
  if (value == null) return null;
  try {
    const parsed = commandPlanSchema.safeParse(JSON.parse(String(value)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function mapCommand(row: Record<string, unknown>): CommandHistoryRecord {
  return {
    id: String(row.id),
    userInput: String(row.user_input),
    intent: String(row.intent),
    status: String(row.status),
    resultSummary: row.result_summary == null ? null : String(row.result_summary),
    plan: parseStoredPlan(row.plan_json),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  };
}
