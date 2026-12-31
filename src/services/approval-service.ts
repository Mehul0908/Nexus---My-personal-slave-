import type { AppConfig } from "../config/index.js";
import { loadConfig } from "../config/index.js";
import { createApproval, getApproval, getDraft, hasNotificationRelatedId, listApprovals } from "../database/repositories.js";
import { describeApproval } from "./approval-copy.js";
import { notifyUser } from "../notifications/notifier.js";
import {
  expireStaleApprovals,
  getApprovalRecord,
  listApprovalHistory,
  listApprovalRecords,
  publicApproval,
  transitionApproval,
  type ApprovalRecord
} from "../database/approval-repo.js";
import { ApprovalRequiredError, AppError } from "../utils/errors.js";
import { getLogger } from "../utils/logger.js";
import {
  classifyErrorCategory,
  safeEmitAutomationEvent,
  safeFinishWorkflowExecution,
  safeStartWorkflowExecution
} from "./event-service.js";
import { getApprovalHandler } from "./approval-execution.js";
import type { ApprovalCategory, ApprovalStatus, RiskLevel } from "./approval-catalog.js";

function enrichApprovalPayload(record: ApprovalRecord): unknown {
  const payload = record.payload && typeof record.payload === "object" ? { ...(record.payload as Record<string, unknown>) } : {};
  if (record.actionType !== "send_email") {
    return payload;
  }
  const draftId = typeof payload.draftId === "string" ? payload.draftId : record.resourceId;
  const draft = getDraft(draftId);
  if (!draft) {
    return payload;
  }
  return {
    ...payload,
    to: typeof payload.to === "string" && payload.to ? payload.to : draft.to_address,
    subject: typeof payload.subject === "string" && payload.subject ? payload.subject : draft.subject,
    draftId
  };
}

export function presentApproval(record: ApprovalRecord) {
  const payload = enrichApprovalPayload(record);
  const copy = describeApproval(record.actionType, payload);
  const base = publicApproval({ ...record, payload });
  return {
    ...base,
    title: copy.title,
    description: copy.description,
    actionSummary: copy.actionSummary,
    why: copy.why,
    ifApproved: copy.ifApproved,
    riskExplanation: copy.why
  };
}

async function announceApproval(approvalId: string): Promise<void> {
  try {
    const relatedId = `approval:${approvalId}`;
    if (hasNotificationRelatedId(relatedId)) {
      return;
    }
    const record = getApprovalRecord(approvalId);
    if (!record) {
      return;
    }
    const presented = presentApproval(record);
    const config = loadConfig();
    await notifyUser(config, presented.title, `${presented.description}\n${presented.why}`, relatedId);
  } catch {
    // Approval creation should not fail if the notice cannot be stored.
  }
}

export function requestSendApproval(draftId: string, payload: unknown): string {
  const id = createApproval("send_email", draftId, payload);
  void announceApproval(id).catch(() => undefined);
  return id;
}

export async function requestApprovalNotice(approvalId: string): Promise<void> {
  await announceApproval(approvalId);
}

export function listPendingApprovals() {
  return listApprovals("pending").map(presentApproval);
}

export function listApprovalsFiltered(query: {
  status?: ApprovalStatus | "all";
  category?: ApprovalCategory;
  risk?: RiskLevel;
  from?: string;
  to?: string;
}) {
  return listApprovalRecords(query).map(presentApproval);
}

export function getApprovalDetails(approvalId: string) {
  const approval = getApprovalRecord(approvalId);
  if (!approval) {
    throw new AppError(`Approval not found: ${approvalId}`, { code: "NOT_FOUND" });
  }
  return presentApproval(approval);
}

export function getApprovalAuditHistory(approvalId: string) {
  const approval = getApprovalRecord(approvalId);
  if (!approval) {
    throw new AppError(`Approval not found: ${approvalId}`, { code: "NOT_FOUND" });
  }
  return listApprovalHistory(approvalId);
}

function assertNotExpired(approval: ApprovalRecord): void {
  expireStaleApprovals();
  const latest = getApprovalRecord(approval.id);
  if (!latest) {
    throw new AppError(`Approval not found: ${approval.id}`, { code: "NOT_FOUND" });
  }
  if (latest.status === "expired") {
    throw new AppError("This approval has expired and cannot be changed.", { code: "EXPIRED" });
  }
}

export function approveRequest(approvalId: string, decidedBy = "local-user"): ApprovalRecord {
  const approval = getApproval(approvalId);
  if (!approval) {
    throw new AppError(`Approval not found: ${approvalId}`, { code: "NOT_FOUND" });
  }
  assertNotExpired(approval);
  const updated = transitionApproval(approvalId, "approved", {
    actor: decidedBy,
    summary: `${approval.actionType} was approved.`,
    expectedFrom: ["pending"]
  });
  safeEmitAutomationEvent({
    eventType: "approval.accepted",
    category: "approvals",
    title: "Approval accepted",
    description: `${approval.actionType} was approved.`,
    status: "succeeded",
    sourceModule: "approval-service",
    relatedId: approvalId,
    dedupeKey: `approval.accepted:${approvalId}`,
    metadata: { actionType: approval.actionType, riskLevel: approval.riskLevel }
  });
  return updated;
}

export async function executeApprovedAction(
  config: AppConfig,
  approvalId: string,
  decidedBy = "local-user"
): Promise<unknown> {
  const approval = getApprovalRecord(approvalId);
  if (!approval) {
    throw new AppError(`Approval not found: ${approvalId}`, { code: "NOT_FOUND" });
  }
  assertNotExpired(approval);
  if (approval.status === "executed") {
    throw new AppError("This approval was already executed.", { code: "INVALID_STATE" });
  }
  if (approval.status !== "approved") {
    throw new AppError(`Approval is ${approval.status} and cannot be executed.`, { code: "INVALID_STATE" });
  }

  const handler = getApprovalHandler(approval.actionType);
  transitionApproval(approvalId, "executing", {
    actor: decidedBy,
    summary: "Execution started.",
    expectedFrom: ["approved"]
  });
  const execution = safeStartWorkflowExecution("approval.execute", approvalId);
  safeEmitAutomationEvent({
    eventType: "approval.execution.started",
    category: "approvals",
    title: "Approval execution started",
    description: `${approval.actionType} execution started.`,
    status: "started",
    sourceModule: "approval-service",
    relatedId: approvalId,
    dedupeKey: `approval.execution.started:${approvalId}`,
    metadata: { actionType: approval.actionType },
    ...(execution?.id ? { executionId: execution.id } : {})
  });

  try {
    const outcome = await handler(config, approval);
    const finished = transitionApproval(approvalId, "executed", {
      actor: decidedBy,
      summary: outcome.summary,
      result: outcome.result,
      resultSummary: outcome.summary,
      expectedFrom: ["executing"]
    });
    const workflow = safeFinishWorkflowExecution(execution?.id, "succeeded");
    safeEmitAutomationEvent({
      eventType: "approval.execution.completed",
      category: "approvals",
      title: "Approval execution completed",
      description: outcome.summary,
      status: "succeeded",
      sourceModule: "approval-service",
      relatedId: approvalId,
      dedupeKey: `approval.execution.completed:${approvalId}`,
      metadata: { actionType: approval.actionType, sent: outcome.result.sent, submitted: outcome.result.submitted },
      ...(execution?.id ? { executionId: execution.id } : {}),
      ...(workflow?.startedAt ? { startedAt: workflow.startedAt } : {}),
      ...(workflow?.completedAt ? { completedAt: workflow.completedAt } : {}),
      ...(workflow?.durationMs != null ? { durationMs: workflow.durationMs } : {})
    });
    getLogger().info({ approvalId, actionType: approval.actionType }, "Approval execution completed");
    return finished.result ?? outcome.result;
  } catch (error) {
    transitionApproval(approvalId, "failed", {
      actor: decidedBy,
      summary: error instanceof Error ? error.message : "Execution failed.",
      result: { error: error instanceof Error ? error.message : String(error) },
      resultSummary: error instanceof Error ? error.message : "Execution failed.",
      expectedFrom: ["executing"]
    });
    const workflow = safeFinishWorkflowExecution(execution?.id, "failed", { errorCategory: classifyErrorCategory(error) });
    safeEmitAutomationEvent({
      eventType: "approval.execution.failed",
      category: "approvals",
      title: "Approval execution failed",
      description: error instanceof Error ? error.message : "Execution failed.",
      status: "failed",
      sourceModule: "approval-service",
      relatedId: approvalId,
      errorCategory: classifyErrorCategory(error),
      ...(execution?.id ? { executionId: execution.id } : {}),
      ...(workflow?.durationMs != null ? { durationMs: workflow.durationMs } : {})
    });
    throw error;
  }
}

export async function approveAction(config: AppConfig, approvalId: string, decidedBy = "local-user"): Promise<unknown> {
  approveRequest(approvalId, decidedBy);
  return executeApprovedAction(config, approvalId, decidedBy);
}

export function rejectAction(approvalId: string, decidedBy = "local-user"): void {
  const approval = getApproval(approvalId);
  if (!approval) {
    throw new AppError(`Approval not found: ${approvalId}`, { code: "NOT_FOUND" });
  }
  assertNotExpired(approval);
  if (approval.status === "rejected") {
    throw new AppError("Approval is already rejected", { code: "INVALID_STATE" });
  }
  transitionApproval(approvalId, "rejected", {
    actor: decidedBy,
    summary: `${approval.actionType} was rejected.`,
    expectedFrom: ["pending"]
  });
  safeEmitAutomationEvent({
    eventType: "approval.rejected",
    category: "approvals",
    title: "Approval rejected",
    description: `${approval.actionType} was rejected.`,
    status: "succeeded",
    sourceModule: "approval-service",
    relatedId: approvalId,
    dedupeKey: `approval.rejected:${approvalId}`,
    metadata: { actionType: approval.actionType }
  });
}

export function assertSendRequiresApproval(config: AppConfig, approvalId?: string): void {
  if (!config.security.requireApprovalForSend) {
    throw new ApprovalRequiredError("Sending without approval is disabled in this system");
  }
  if (!approvalId) {
    throw new ApprovalRequiredError("send_email requires an approval id");
  }
  const approval = getApproval(approvalId);
  if (!approval || (approval.status !== "approved" && approval.status !== "executed")) {
    throw new ApprovalRequiredError("Email send blocked until you explicitly approve it");
  }
}
