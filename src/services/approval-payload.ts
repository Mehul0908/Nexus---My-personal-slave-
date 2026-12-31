import { z } from "zod";
import { AppError } from "../utils/errors.js";

export const sendEmailPayloadSchema = z
  .object({
    to: z.string().max(320).optional(),
    subject: z.string().max(300).optional(),
    gmailDraftId: z.string().max(200).nullable().optional(),
    draftId: z.string().max(80).optional()
  })
  .passthrough();

export const submitPayloadSchema = z
  .object({
    url: z.string().url(),
    filled: z.array(z.string()).optional(),
    screenshotPath: z.string().optional()
  })
  .passthrough();

export const calendarPayloadSchema = z.object({
  title: z.string().min(1).max(200),
  startsAt: z.string().min(1),
  notes: z.string().max(1000).optional()
});

const SENSITIVE_KEY = /password|secret|token|authorization|app[_-]?password|credential|cookie|body/i;

export function validateApprovalPayload(actionType: string, payload: unknown): void {
  try {
    if (actionType === "send_email") {
      sendEmailPayloadSchema.parse(payload ?? {});
      return;
    }
    if (actionType === "submit_application") {
      submitPayloadSchema.parse(payload ?? {});
      return;
    }
    if (actionType === "calendar_create") {
      calendarPayloadSchema.parse(payload ?? {});
    }
  } catch (error) {
    throw new AppError("Approval payload failed validation.", {
      code: "INVALID_PAYLOAD",
      cause: error instanceof Error ? error.message : String(error)
    });
  }
}

export function sanitizeApprovalValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeApprovalValue(item));
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  const clone: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) {
      continue;
    }
    clone[key] = sanitizeApprovalValue(nested);
  }
  return clone;
}
