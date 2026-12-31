import type { AppConfig } from "../config/index.js";
import { getDraft, updateDraftStatus } from "../database/repositories.js";
import type { ApprovalRecord } from "../database/approval-repo.js";
import { createMailboxClient } from "../integrations/gmail/factory.js";
import { upsertCalendarEvent } from "../database/productivity-repo.js";
import { AppError } from "../utils/errors.js";
import {
  calendarPayloadSchema,
  sendEmailPayloadSchema,
  submitPayloadSchema,
  validateApprovalPayload
} from "./approval-payload.js";

export interface ApprovalExecutionResult {
  summary: string;
  result: Record<string, unknown>;
}

type ApprovalHandler = (config: AppConfig, approval: ApprovalRecord) => Promise<ApprovalExecutionResult>;

async function executeSendEmail(config: AppConfig, approval: ApprovalRecord): Promise<ApprovalExecutionResult> {
  validateApprovalPayload("send_email", approval.payload ?? {});
  sendEmailPayloadSchema.parse(approval.payload ?? {});
  if (!config.security.allowGmailSend) {
    return {
      summary: "Send stayed blocked by ALLOW_GMAIL_SEND=false.",
      result: {
        sent: false,
        reason: "ALLOW_GMAIL_SEND is false. Draft remains unsent. Set ALLOW_GMAIL_SEND=true only after you are ready to send approved mail."
      }
    };
  }

  const draft = getDraft(approval.resourceId);
  if (!draft) {
    throw new AppError("Draft not found for approval", { code: "NOT_FOUND" });
  }
  const gmailDraftId = draft.gmail_draft_id == null ? `local:${approval.resourceId}` : String(draft.gmail_draft_id);
  const gmail = createMailboxClient(config);
  const messageId = await gmail.sendDraft(gmailDraftId, {
    to: String(draft.to_address),
    subject: String(draft.subject),
    body: String(draft.body)
  });
  updateDraftStatus(approval.resourceId, "sent", gmailDraftId);
  const { markFollowupSentAfterConfirmedSend } = await import("./followup-service.js");
  markFollowupSentAfterConfirmedSend(approval.resourceId, true);
  return {
    summary: "Approved email send finished.",
    result: { sent: true, messageId }
  };
}

async function executeSubmitApplication(config: AppConfig, approval: ApprovalRecord): Promise<ApprovalExecutionResult> {
  validateApprovalPayload("submit_application", approval.payload ?? {});
  const payload = submitPayloadSchema.parse(approval.payload ?? {});
  if (!config.security.allowJobSubmit) {
    return {
      summary: "Application submit stayed blocked by ALLOW_JOB_SUBMIT=false.",
      result: {
        submitted: false,
        reason: "ALLOW_JOB_SUBMIT is false. The form was not submitted. Enable it only when you want approved applications to go out."
      }
    };
  }
  const { submitApprovedForm } = await import("../modules/jobs/apply.js");
  const result = await submitApprovedForm(payload.url);
  if (result.submitted) {
    const { markJobAppliedAfterConfirmedSubmit } = await import("./job-tracker-service.js");
    markJobAppliedAfterConfirmedSubmit(approval.resourceId, true);
  }
  return {
    summary: "Approved application submit finished.",
    result: { submitted: result.submitted, url: result.url }
  };
}

async function executeCalendarCreate(_config: AppConfig, approval: ApprovalRecord): Promise<ApprovalExecutionResult> {
  validateApprovalPayload("calendar_create", approval.payload ?? {});
  const payload = calendarPayloadSchema.parse(approval.payload ?? {});
  const startsAt = new Date(payload.startsAt);
  if (Number.isNaN(startsAt.getTime())) {
    throw new AppError("Calendar approval has an invalid start time.", { code: "INVALID_PAYLOAD" });
  }
  const id = upsertCalendarEvent({
    title: payload.title,
    startsAt: startsAt.toISOString(),
    endsAt: null,
    source: "local",
    location: null,
    notes: payload.notes ?? null,
    relatedId: approval.id
  });
  return {
    summary: `Calendar event created: ${payload.title}`,
    result: { id, title: payload.title }
  };
}

const HANDLERS: Record<string, ApprovalHandler> = {
  send_email: executeSendEmail,
  submit_application: executeSubmitApplication,
  calendar_create: executeCalendarCreate
};

export function listRegisteredApprovalActions(): string[] {
  return Object.keys(HANDLERS);
}

export function getApprovalHandler(actionType: string): ApprovalHandler {
  const handler = HANDLERS[actionType];
  if (!handler) {
    throw new AppError(`Unsupported approval action: ${actionType}`, { code: "UNSUPPORTED_ACTION" });
  }
  return handler;
}
