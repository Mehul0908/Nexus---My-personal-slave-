import { AppError, RateLimitError, ValidationError } from "../utils/errors.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";
import {
  completeAutomationExecution,
  getAutomationEvent,
  getAutomationExecution,
  insertAutomationEvent,
  insertAutomationExecution,
  listAutomationEvents,
  type AutomationEventRecord,
  type AutomationExecutionRecord,
  type EventCategory,
  type EventStatus
} from "../database/event-repo.js";
import { getLogger } from "../utils/logger.js";

export const EVENT_CATEGORIES = ["gmail", "jobs", "productivity", "approvals", "system"] as const;
export const EVENT_STATUSES = ["started", "succeeded", "failed", "skipped"] as const;

const SENSITIVE_KEY = /(password|secret|token|authorization|api[_-]?key|app[_-]?password|credential|cookie|bodytext|body_text|^body$|raw)/i;

export interface EmitEventInput {
  eventType: string;
  category: EventCategory;
  title: string;
  description: string;
  status: EventStatus;
  sourceModule: string;
  relatedId?: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
  executionId?: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  errorCategory?: string;
  retryCount?: number;
}

type EventListener = (event: AutomationEventRecord) => void;
const listeners = new Set<EventListener>();

export function onAutomationEvent(listener: EventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function sanitizeEventMetadata(input: unknown, depth = 0): Record<string, unknown> | null {
  if (!input || typeof input !== "object" || Array.isArray(input) || depth > 3) {
    return null;
  }
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) continue;
    if (typeof value === "string") {
      output[key] = sanitizeUntrustedText(value, 200);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      output[key] = value;
    } else if (Array.isArray(value)) {
      output[key] = value.slice(0, 10).map((item) => (typeof item === "string" ? sanitizeUntrustedText(item, 120) : item));
    } else if (typeof value === "object") {
      const nested = sanitizeEventMetadata(value, depth + 1);
      if (nested) output[key] = nested;
    }
  }
  return output;
}

export function classifyErrorCategory(error: unknown): string {
  if (error instanceof RateLimitError) return "rate_limit";
  if (error instanceof ValidationError) return "validation";
  if (error instanceof AppError) {
    if (error.code === "AUTH_ERROR") return "auth";
    if (error.code === "RATE_LIMIT") return "rate_limit";
    return error.code.toLowerCase();
  }
  const text = error instanceof Error ? `${error.name} ${error.message}`.toLowerCase() : String(error).toLowerCase();
  if (text.includes("timeout") || text.includes("etimedout")) return "timeout";
  if (text.includes("econnreset") || text.includes("enotfound") || text.includes("imap") || text.includes("network")) {
    return "integration";
  }
  return "unknown";
}

export function emitAutomationEvent(input: EmitEventInput): AutomationEventRecord {
  const payload: Parameters<typeof insertAutomationEvent>[0] = {
    eventType: sanitizeUntrustedText(input.eventType, 80),
    category: input.category,
    title: sanitizeUntrustedText(input.title, 160),
    description: sanitizeUntrustedText(input.description, 400),
    status: input.status,
    sourceModule: sanitizeUntrustedText(input.sourceModule, 80)
  };
  if (input.relatedId) payload.relatedId = input.relatedId;
  if (input.dedupeKey) payload.dedupeKey = sanitizeUntrustedText(input.dedupeKey, 200);
  const metadata = input.metadata ? sanitizeEventMetadata(input.metadata) : null;
  if (metadata) payload.metadata = metadata;
  if (input.executionId) payload.executionId = input.executionId;
  if (input.startedAt) payload.startedAt = input.startedAt;
  if (input.completedAt) payload.completedAt = input.completedAt;
  if (input.durationMs != null) payload.durationMs = input.durationMs;
  if (input.errorCategory) payload.errorCategory = input.errorCategory;
  if (input.retryCount != null) payload.retryCount = input.retryCount;

  const result = insertAutomationEvent(payload);
  if (result.created) {
    for (const listener of listeners) {
      try {
        listener(result.event);
      } catch (error) {
        getLogger().warn({ err: error }, "Activity listener failed");
      }
    }
  }
  return result.event;
}

export function safeEmitAutomationEvent(input: EmitEventInput): AutomationEventRecord | undefined {
  try {
    return emitAutomationEvent(input);
  } catch (error) {
    getLogger().warn({ err: error, eventType: input.eventType }, "Could not record automation event");
    return undefined;
  }
}

export function startWorkflowExecution(workflowType: string, relatedId?: string): AutomationExecutionRecord {
  return insertAutomationExecution(relatedId ? { workflowType, relatedId } : { workflowType });
}

export function finishWorkflowExecution(
  executionId: string,
  status: Exclude<EventStatus, "started">,
  options?: { errorCategory?: string; retryCount?: number }
): AutomationExecutionRecord | undefined {
  return completeAutomationExecution(executionId, status, options);
}

export function safeStartWorkflowExecution(workflowType: string, relatedId?: string): AutomationExecutionRecord | undefined {
  try {
    return startWorkflowExecution(workflowType, relatedId);
  } catch (error) {
    getLogger().warn({ err: error, workflowType }, "Could not start workflow execution record");
    return undefined;
  }
}

export function safeFinishWorkflowExecution(
  executionId: string | undefined,
  status: Exclude<EventStatus, "started">,
  options?: { errorCategory?: string; retryCount?: number }
): AutomationExecutionRecord | undefined {
  if (!executionId) return undefined;
  try {
    return finishWorkflowExecution(executionId, status, options);
  } catch (error) {
    getLogger().warn({ err: error, executionId }, "Could not finish workflow execution record");
    return undefined;
  }
}

export function getActivityEvent(id: string): (AutomationEventRecord & { execution: AutomationExecutionRecord | null }) | undefined {
  const event = getAutomationEvent(id);
  if (!event) return undefined;
  return {
    ...event,
    execution: event.executionId ? (getAutomationExecution(event.executionId) ?? null) : null
  };
}

export function listActivityEvents(query: {
  category?: EventCategory;
  status?: EventStatus;
  eventType?: string;
  limit: number;
  offset: number;
}) {
  return listAutomationEvents(query);
}

export function publicActivityEvent(event: AutomationEventRecord) {
  return {
    id: event.id,
    eventType: event.eventType,
    category: event.category,
    title: event.title,
    description: event.description,
    status: event.status,
    sourceModule: event.sourceModule,
    relatedId: event.relatedId,
    metadata: event.metadata,
    executionId: event.executionId,
    startedAt: event.startedAt,
    completedAt: event.completedAt,
    durationMs: event.durationMs,
    errorCategory: event.errorCategory,
    retryCount: event.retryCount,
    createdAt: event.createdAt
  };
}
