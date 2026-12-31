import { randomUUID } from "node:crypto";
import { getDatabase, withTransaction } from "./db.js";
import {
  canTransition,
  categoryForAction,
  DEFAULT_APPROVAL_TTL_MS,
  riskForAction,
  titleForAction,
  type ApprovalCategory,
  type ApprovalStatus,
  type RiskLevel
} from "../services/approval-catalog.js";
import { AppError } from "../utils/errors.js";
import { safeEmitAutomationEvent } from "../services/event-service.js";
import { sanitizeApprovalValue, validateApprovalPayload } from "../services/approval-payload.js";
import { describeApproval } from "../services/approval-copy.js";

export interface ApprovalRecord {
  id: string;
  actionType: string;
  resourceId: string;
  payload: unknown;
  status: ApprovalStatus;
  requestedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  result: unknown;
  category: ApprovalCategory;
  title: string;
  description: string;
  riskLevel: RiskLevel;
  riskExplanation: string;
  expiresAt: string | null;
  actionSummary: string | null;
  resultSummary: string | null;
  executionStartedAt: string | null;
  executionFinishedAt: string | null;
  idempotencyKey: string | null;
}

export interface ApprovalHistoryRecord {
  id: string;
  approvalId: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  actor: string | null;
  summary: string;
  createdAt: string;
}

export interface ApprovalListQuery {
  status?: ApprovalStatus | "all";
  category?: ApprovalCategory;
  risk?: RiskLevel;
  from?: string;
  to?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function asStatus(value: string): ApprovalStatus {
  return value as ApprovalStatus;
}

export function mapApproval(row: Record<string, unknown>): ApprovalRecord {
  const actionType = String(row.action_type);
  const risk = riskForAction(actionType);
  return {
    id: String(row.id),
    actionType,
    resourceId: String(row.resource_id),
    payload: JSON.parse(String(row.payload_json)),
    status: asStatus(String(row.status)),
    requestedAt: String(row.requested_at),
    decidedAt: row.decided_at == null ? null : String(row.decided_at),
    decidedBy: row.decided_by == null ? null : String(row.decided_by),
    result: row.result_json == null ? null : JSON.parse(String(row.result_json)),
    category: (row.category as ApprovalCategory | null) ?? categoryForAction(actionType),
    title: row.title == null || row.title === "" ? titleForAction(actionType) : String(row.title),
    description:
      row.description == null || row.description === ""
        ? `${titleForAction(actionType)} is waiting for your decision.`
        : String(row.description),
    riskLevel: (row.risk_level as RiskLevel | null) ?? risk.level,
    riskExplanation: row.risk_explanation == null || row.risk_explanation === "" ? risk.explanation : String(row.risk_explanation),
    expiresAt: row.expires_at == null ? null : String(row.expires_at),
    actionSummary: row.action_summary == null ? null : String(row.action_summary),
    resultSummary: row.result_summary == null ? null : String(row.result_summary),
    executionStartedAt: row.execution_started_at == null ? null : String(row.execution_started_at),
    executionFinishedAt: row.execution_finished_at == null ? null : String(row.execution_finished_at),
    idempotencyKey: row.idempotency_key == null ? null : String(row.idempotency_key)
  };
}

function appendHistory(input: {
  approvalId: string;
  eventType: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  actor?: string | null;
  summary: string;
}): void {
  getDatabase()
    .prepare(
      `INSERT INTO approval_history (id, approval_id, event_type, from_status, to_status, actor, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomUUID(),
      input.approvalId,
      input.eventType,
      input.fromStatus ?? null,
      input.toStatus ?? null,
      input.actor ?? null,
      input.summary,
      nowIso()
    );
}

export function expireStaleApprovals(now = nowIso()): number {
  const rows = getDatabase()
    .prepare(
      `SELECT id, status FROM approvals
       WHERE status IN ('pending', 'approved') AND expires_at IS NOT NULL AND expires_at <= ?`
    )
    .all(now) as Array<{ id: string; status: string }>;
  for (const row of rows) {
    try {
      transitionApproval(row.id, "expired", {
        actor: "system",
        summary: "Approval expired before it was executed.",
        expectedFrom: ["pending", "approved"]
      });
      safeEmitAutomationEvent({
        eventType: "approval.expired",
        category: "approvals",
        title: "Approval expired",
        description: "An approval expired before it was executed.",
        status: "skipped",
        sourceModule: "approval-repo",
        relatedId: row.id,
        dedupeKey: `approval.expired:${row.id}`
      });
    } catch {
      // Another request already moved this approval.
    }
  }
  return rows.length;
}

export function findOpenApproval(actionType: string, resourceId: string): ApprovalRecord | undefined {
  expireStaleApprovals();
  const row = getDatabase()
    .prepare(
      `SELECT * FROM approvals
       WHERE action_type = ? AND resource_id = ? AND status IN ('pending', 'approved', 'executing')
       ORDER BY requested_at DESC LIMIT 1`
    )
    .get(actionType, resourceId) as Record<string, unknown> | undefined;
  return row ? mapApproval(row) : undefined;
}

export function createApprovalRequest(actionType: string, resourceId: string, payload: unknown, summary?: string): string {
  validateApprovalPayload(actionType, payload);
  expireStaleApprovals();

  return withTransaction(() => {
    const existing = getDatabase()
      .prepare(
        `SELECT * FROM approvals
         WHERE action_type = ? AND resource_id = ? AND status IN ('pending', 'approved', 'executing')
         ORDER BY requested_at DESC LIMIT 1`
      )
      .get(actionType, resourceId) as Record<string, unknown> | undefined;
    if (existing) {
      return String(existing.id);
    }

    const id = randomUUID();
    const requestedAt = nowIso();
    const expiresAt = new Date(Date.now() + DEFAULT_APPROVAL_TTL_MS).toISOString();
    const category = categoryForAction(actionType);
    const risk = riskForAction(actionType);
    const copy = describeApproval(actionType, payload);
    const title = copy.title || titleForAction(actionType);
    const actionSummary = summary ?? copy.actionSummary;
    const idempotencyKey = `${actionType}:${resourceId}`;

    try {
      getDatabase()
        .prepare(
          `INSERT INTO approvals (
             id, action_type, resource_id, payload_json, status, requested_at,
             category, title, description, risk_level, risk_explanation, expires_at,
             action_summary, idempotency_key
           ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          actionType,
          resourceId,
          JSON.stringify(payload),
          requestedAt,
          category,
          title,
          copy.description,
          risk.level,
          copy.why,
          expiresAt,
          actionSummary,
          idempotencyKey
        );
    } catch (error) {
      const raced = getDatabase()
        .prepare(
          `SELECT id FROM approvals
           WHERE idempotency_key = ? AND status IN ('pending', 'approved', 'executing')
           ORDER BY requested_at DESC LIMIT 1`
        )
        .get(idempotencyKey) as { id: string } | undefined;
      if (raced) {
        return raced.id;
      }
      throw error;
    }

    appendHistory({
      approvalId: id,
      eventType: "requested",
      toStatus: "pending",
      actor: "system",
      summary: actionSummary
    });
    safeEmitAutomationEvent({
      eventType: "approval.created",
      category: "approvals",
      title: "Approval created",
      description: copy.description,
      status: "succeeded",
      sourceModule: "approval-repo",
      relatedId: id,
      dedupeKey: `approval.created:${id}`,
      metadata: { actionType, resourceId, category, riskLevel: risk.level }
    });
    return id;
  });
}

export function getApprovalRecord(id: string): ApprovalRecord | undefined {
  expireStaleApprovals();
  const row = getDatabase().prepare("SELECT * FROM approvals WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? mapApproval(row) : undefined;
}

export function listApprovalRecords(query: ApprovalListQuery = {}): ApprovalRecord[] {
  expireStaleApprovals();
  const clauses: string[] = [];
  const values: Array<string> = [];
  if (query.status && query.status !== "all") {
    clauses.push("status = ?");
    values.push(query.status);
  }
  if (query.category) {
    clauses.push("category = ?");
    values.push(query.category);
  }
  if (query.risk) {
    clauses.push("risk_level = ?");
    values.push(query.risk);
  }
  if (query.from) {
    clauses.push("requested_at >= ?");
    values.push(query.from);
  }
  if (query.to) {
    clauses.push("requested_at <= ?");
    values.push(query.to);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = getDatabase()
    .prepare(`SELECT * FROM approvals ${where} ORDER BY requested_at DESC`)
    .all(...values) as Record<string, unknown>[];
  return rows.map(mapApproval);
}

export function transitionApproval(
  id: string,
  toStatus: ApprovalStatus,
  options: {
    actor?: string;
    summary: string;
    result?: unknown;
    resultSummary?: string;
    expectedFrom?: ApprovalStatus[];
  }
): ApprovalRecord {
  return withTransaction(() => {
    const current = getDatabase().prepare("SELECT * FROM approvals WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!current) {
      throw new AppError(`Approval not found: ${id}`, { code: "NOT_FOUND" });
    }
    const fromStatus = asStatus(String(current.status));
    if (options.expectedFrom && !options.expectedFrom.includes(fromStatus)) {
      throw new AppError(`Approval is already ${fromStatus}`, { code: "INVALID_STATE" });
    }
    if (!canTransition(fromStatus, toStatus)) {
      throw new AppError(`Cannot change approval from ${fromStatus} to ${toStatus}`, { code: "INVALID_STATE" });
    }

    const decided = ["approved", "rejected", "expired", "cancelled"].includes(toStatus);
    const executing = toStatus === "executing";
    const finished = ["executed", "failed"].includes(toStatus);
    const result = getDatabase()
      .prepare(
        `UPDATE approvals
         SET status = ?,
             decided_at = CASE WHEN ? THEN ? ELSE decided_at END,
             decided_by = CASE WHEN ? THEN ? ELSE decided_by END,
             result_json = COALESCE(?, result_json),
             result_summary = COALESCE(?, result_summary),
             execution_started_at = CASE WHEN ? THEN ? ELSE execution_started_at END,
             execution_finished_at = CASE WHEN ? THEN ? ELSE execution_finished_at END
         WHERE id = ? AND status = ?`
      )
      .run(
        toStatus,
        decided ? 1 : 0,
        nowIso(),
        decided ? 1 : 0,
        options.actor ?? "local-user",
        options.result === undefined ? null : JSON.stringify(options.result),
        options.resultSummary ?? null,
        executing ? 1 : 0,
        nowIso(),
        finished ? 1 : 0,
        nowIso(),
        id,
        fromStatus
      );

    if (Number(result.changes) !== 1) {
      throw new AppError("Approval state changed concurrently. Retry with the latest status.", { code: "CONFLICT" });
    }

    const eventType =
      toStatus === "approved"
        ? "approved"
        : toStatus === "rejected"
          ? "rejected"
          : toStatus === "expired"
            ? "expired"
            : toStatus === "executing"
              ? "execution_started"
              : toStatus === "executed"
                ? "execution_succeeded"
                : toStatus === "failed"
                  ? "execution_failed"
                  : toStatus;
    appendHistory({
      approvalId: id,
      eventType,
      fromStatus,
      toStatus,
      actor: options.actor ?? "local-user",
      summary: options.summary
    });

    const updated = getDatabase().prepare("SELECT * FROM approvals WHERE id = ?").get(id) as Record<string, unknown>;
    return mapApproval(updated);
  });
}

export function listApprovalHistory(approvalId: string): ApprovalHistoryRecord[] {
  const rows = getDatabase()
    .prepare("SELECT * FROM approval_history WHERE approval_id = ? ORDER BY created_at ASC")
    .all(approvalId) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    approvalId: String(row.approval_id),
    eventType: String(row.event_type),
    fromStatus: row.from_status == null ? null : String(row.from_status),
    toStatus: row.to_status == null ? null : String(row.to_status),
    actor: row.actor == null ? null : String(row.actor),
    summary: String(row.summary),
    createdAt: String(row.created_at)
  }));
}

export function publicApproval(record: ApprovalRecord) {
  return {
    id: record.id,
    actionType: record.actionType,
    resourceId: record.resourceId,
    status: record.status,
    requestedAt: record.requestedAt,
    decidedAt: record.decidedAt,
    decidedBy: record.decidedBy,
    result: sanitizeApprovalValue(record.result),
    category: record.category,
    title: record.title,
    description: record.description,
    riskLevel: record.riskLevel,
    riskExplanation: record.riskExplanation,
    expiresAt: record.expiresAt,
    relatedEntityId: record.resourceId,
    actionSummary: record.actionSummary,
    resultSummary: record.resultSummary,
    executionStartedAt: record.executionStartedAt,
    executionFinishedAt: record.executionFinishedAt,
    payload: sanitizeApprovalValue(record.payload)
  };
}
