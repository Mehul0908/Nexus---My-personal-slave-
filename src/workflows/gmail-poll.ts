import type { AppConfig } from "../config/index.js";
import {
  createDraft,
  finishTask,
  getKv,
  isEmailProcessed,
  markEmailProcessed,
  setKv,
  startTask,
  upsertEmail,
  type EmailCategory
} from "../database/repositories.js";
import { classifyEmails } from "../ai/classifier.js";
import { generateReplyDraft } from "../ai/reply-drafter.js";
import { GroqClient } from "../integrations/groq/client.js";
import { createMailboxClient } from "../integrations/gmail/factory.js";
import { notifyUser } from "../notifications/notifier.js";
import { mailNotificationCopy } from "../notifications/copy.js";
import { requestSendApproval } from "../services/approval-service.js";
import { getLogger } from "../utils/logger.js";
import { runProductivityCycle } from "./productivity-cycle.js";
import { recordMailCheck, recordRuntimeError, setActivity, setIdle } from "../services/runtime-status.js";
import {
  classifyErrorCategory,
  safeEmitAutomationEvent,
  safeFinishWorkflowExecution,
  safeStartWorkflowExecution
} from "../services/event-service.js";

export interface GmailPollResult {
  scanned: number;
  processed: number;
  skippedDuplicates: number;
  draftsCreated: number;
  notified: number;
}

const GMAIL_CONNECTION_KEY = "gmail_connection_state";

function noteGmailConnected(): void {
  const previous = getKv(GMAIL_CONNECTION_KEY);
  if (previous === "disconnected") {
    safeEmitAutomationEvent({
      eventType: "system.integration.reconnected",
      category: "system",
      title: "Gmail reconnected",
      description: "Mailbox access recovered after a previous disconnect.",
      status: "succeeded",
      sourceModule: "gmail-poll",
      metadata: { integration: "gmail" }
    });
  }
  setKv(GMAIL_CONNECTION_KEY, "connected");
}

function noteGmailDisconnected(message: string): void {
  const previous = getKv(GMAIL_CONNECTION_KEY);
  if (previous !== "disconnected") {
    safeEmitAutomationEvent({
      eventType: "system.integration.disconnected",
      category: "system",
      title: "Gmail disconnected",
      description: message.slice(0, 240),
      status: "failed",
      sourceModule: "gmail-poll",
      errorCategory: "integration",
      metadata: { integration: "gmail" }
    });
  }
  setKv(GMAIL_CONNECTION_KEY, "disconnected");
}

export async function runGmailPoll(config: AppConfig): Promise<GmailPollResult> {
  const log = getLogger();
  const taskId = startTask("gmail_poll", {
    maxMessages: config.gmail.maxMessagesPerPoll,
    lookbackHours: config.gmail.lookbackHours
  });
  const execution = safeStartWorkflowExecution("gmail_poll", taskId);
  safeEmitAutomationEvent({
    eventType: "gmail.poll.started",
    category: "gmail",
    title: "Gmail polling started",
    description: "Checking the inbox for new messages.",
    status: "started",
    sourceModule: "gmail-poll",
    relatedId: taskId,
    dedupeKey: `gmail.poll.started:${taskId}`,
    ...(execution?.id ? { executionId: execution.id, startedAt: execution.startedAt } : {})
  });

  const result: GmailPollResult = {
    scanned: 0,
    processed: 0,
    skippedDuplicates: 0,
    draftsCreated: 0,
    notified: 0
  };

  try {
    setActivity("checking_mail", "Inbox se nayi mail padhi ja rahi hai");
    const gmail = createMailboxClient(config);
    const groq = new GroqClient(config);
    const ids = await gmail.listRecentMessageIds(config.gmail.maxMessagesPerPoll, config.gmail.lookbackHours);
    noteGmailConnected();
    result.scanned = ids.length;

    const fresh = [];
    for (const id of ids) {
      if (isEmailProcessed(id)) {
        result.skippedDuplicates += 1;
        continue;
      }
      const message = await gmail.getMessage(id);
      safeEmitAutomationEvent({
        eventType: "gmail.email.detected",
        category: "gmail",
        title: "New email detected",
        description: message.subject.slice(0, 160),
        status: "succeeded",
        sourceModule: "gmail-poll",
        relatedId: message.gmailId,
        dedupeKey: `gmail.email.detected:${message.gmailId}`,
        metadata: { sender: message.sender, subject: message.subject },
        ...(execution?.id ? { executionId: execution.id } : {})
      });
      fresh.push(message);
    }

    if (fresh.length === 0) {
      finishTask(taskId, "succeeded", result);
      const finished = safeFinishWorkflowExecution(execution?.id, "succeeded");
      safeEmitAutomationEvent({
        eventType: "gmail.poll.completed",
        category: "gmail",
        title: "Gmail polling completed",
        description: `No new mail. ${result.skippedDuplicates} already processed.`,
        status: "succeeded",
        sourceModule: "gmail-poll",
        relatedId: taskId,
        dedupeKey: `gmail.poll.completed:${taskId}`,
        metadata: { ...result },
        ...(execution?.id ? { executionId: execution.id } : {}),
        ...(finished?.startedAt ? { startedAt: finished.startedAt } : {}),
        ...(finished?.completedAt ? { completedAt: finished.completedAt } : {}),
        ...(finished?.durationMs != null ? { durationMs: finished.durationMs } : {})
      });
      recordMailCheck(`Nayi mail nahi mili. ${result.skippedDuplicates} pehle se processed thi`);
      setIdle();
      log.info(result, "Gmail poll complete");
      return result;
    }

    const classified = await classifyEmails(
      groq,
      fresh.map((email) => ({
        gmailId: email.gmailId,
        sender: email.sender,
        subject: email.subject,
        receivedAt: email.receivedAt,
        body: email.bodyText,
        headers: email.headers
      }))
    );
    const byId = new Map(classified.map((item) => [item.gmail_id, item]));

    for (const email of fresh) {
      try {
        const classification = byId.get(email.gmailId);
        const category = (classification?.category ?? "personal") as EmailCategory;
        const stored = {
          gmailId: email.gmailId,
          threadId: email.threadId,
          sender: email.sender,
          senderEmail: email.senderEmail,
          subject: email.subject,
          receivedAt: email.receivedAt,
          snippet: email.snippet,
          bodyText: email.bodyText,
          category,
          importanceScore: classification?.importance_score ?? 40,
          summary:
            category === "important" || category === "work" || category === "job_opportunities"
              ? (classification?.summary ?? email.snippet)
              : (classification?.summary ?? null),
          requiresResponse: Boolean(classification?.requires_response),
          classifiedBy: classification?.reason.startsWith("Matched") ? "heuristic" : groq.isConfigured() ? "groq" : "fallback"
        };
        upsertEmail(stored);
        safeEmitAutomationEvent({
          eventType: "gmail.email.classified",
          category: "gmail",
          title: "Email classified",
          description: `${stored.subject} classified as ${category}.`,
          status: "succeeded",
          sourceModule: "gmail-poll",
          relatedId: stored.gmailId,
          dedupeKey: `gmail.email.classified:${stored.gmailId}`,
          metadata: { category, classifiedBy: stored.classifiedBy, importanceScore: stored.importanceScore },
          ...(execution?.id ? { executionId: execution.id } : {})
        });
        if (stored.summary) {
          safeEmitAutomationEvent({
            eventType: "gmail.email.summarized",
            category: "gmail",
            title: "Email summary generated",
            description: stored.summary.slice(0, 200),
            status: "succeeded",
            sourceModule: "gmail-poll",
            relatedId: stored.gmailId,
            dedupeKey: `gmail.email.summarized:${stored.gmailId}`,
            metadata: { subject: stored.subject, category },
            ...(execution?.id ? { executionId: execution.id } : {})
          });
        }

        if (stored.requiresResponse && stored.senderEmail) {
          const draft = await generateReplyDraft(groq, stored);
          let gmailDraftId: string | null = null;
          try {
            gmailDraftId = await gmail.createDraft({
              to: stored.senderEmail,
              subject: draft.subject,
              body: draft.body,
              threadId: stored.threadId
            });
          } catch (error) {
            log.warn({ err: error, gmailId: stored.gmailId }, "Could not create Gmail draft; local draft saved");
          }
          const draftId = createDraft({
            gmailId: stored.gmailId,
            threadId: stored.threadId,
            toAddress: stored.senderEmail,
            subject: draft.subject,
            body: draft.body,
            gmailDraftId
          });
          safeEmitAutomationEvent({
            eventType: "gmail.draft.created",
            category: "gmail",
            title: "Reply draft created",
            description: `Draft ready for ${stored.subject}.`,
            status: "succeeded",
            sourceModule: "gmail-poll",
            relatedId: draftId,
            dedupeKey: `gmail.draft.created:${draftId}`,
            metadata: { gmailId: stored.gmailId, subject: draft.subject },
            ...(execution?.id ? { executionId: execution.id } : {})
          });
          requestSendApproval(draftId, {
            to: stored.senderEmail,
            subject: draft.subject,
            gmailDraftId
          });
          result.draftsCreated += 1;
        }

        if (config.notifications.notifyOnCategories.includes(category) || stored.requiresResponse) {
          const copy = mailNotificationCopy({
            category,
            subject: stored.subject,
            sender: stored.sender,
            summary: stored.summary,
            snippet: stored.snippet,
            requiresResponse: stored.requiresResponse
          });
          await notifyUser(config, copy.title, copy.body, stored.gmailId);
          result.notified += 1;
        }

        markEmailProcessed(stored.gmailId, stored.threadId, category, "processed");
        result.processed += 1;
      } catch (error) {
        safeEmitAutomationEvent({
          eventType: "gmail.email.failed",
          category: "gmail",
          title: "Email processing failed",
          description: error instanceof Error ? error.message : "Email processing failed.",
          status: "failed",
          sourceModule: "gmail-poll",
          relatedId: email.gmailId,
          errorCategory: classifyErrorCategory(error),
          metadata: { subject: email.subject },
          ...(execution?.id ? { executionId: execution.id } : {})
        });
        throw error;
      }
    }

    await runProductivityCycle(config);
    finishTask(taskId, "succeeded", result);
    const finished = safeFinishWorkflowExecution(execution?.id, "succeeded");
    safeEmitAutomationEvent({
      eventType: "gmail.poll.completed",
      category: "gmail",
      title: "Gmail polling completed",
      description: `${result.processed} new messages processed.`,
      status: "succeeded",
      sourceModule: "gmail-poll",
      relatedId: taskId,
      dedupeKey: `gmail.poll.completed:${taskId}`,
      metadata: { ...result },
      ...(execution?.id ? { executionId: execution.id } : {}),
      ...(finished?.startedAt ? { startedAt: finished.startedAt } : {}),
      ...(finished?.completedAt ? { completedAt: finished.completedAt } : {}),
      ...(finished?.durationMs != null ? { durationMs: finished.durationMs } : {})
    });
    recordMailCheck(`${result.processed} nayi mail process hui, ${result.skippedDuplicates} skip`);
    setIdle();
    log.info(result, "Gmail poll complete");
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    finishTask(taskId, "failed", result, message);
    const finished = safeFinishWorkflowExecution(execution?.id, "failed", { errorCategory: classifyErrorCategory(error) });
    safeEmitAutomationEvent({
      eventType: "gmail.email.failed",
      category: "gmail",
      title: "Email processing failed",
      description: message.slice(0, 240),
      status: "failed",
      sourceModule: "gmail-poll",
      relatedId: taskId,
      errorCategory: classifyErrorCategory(error),
      ...(execution?.id ? { executionId: execution.id } : {}),
      ...(finished?.durationMs != null ? { durationMs: finished.durationMs } : {})
    });
    if (/auth|imap|econn|enotfound|credentials|connect/i.test(message)) {
      noteGmailDisconnected(message);
    }
    recordMailCheck("Mail check fail hui", message);
    recordRuntimeError(message);
    setIdle();
    throw error;
  }
}
