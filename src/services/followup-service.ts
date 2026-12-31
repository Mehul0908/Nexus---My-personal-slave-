import type { AppConfig } from "../config/index.js";
import { GroqClient } from "../integrations/groq/client.js";
import { createMailboxClient, isMailboxReady } from "../integrations/gmail/factory.js";
import type { ParsedEmail } from "../integrations/gmail/parser.js";
import {
  getFollowup,
  getFollowupByDraftId,
  getSentEmail,
  insertFollowup,
  listFollowups,
  publicFollowup,
  updateFollowup,
  upsertSentEmail,
  type FollowupRecord
} from "../database/followup-repo.js";
import { getDatabase } from "../database/db.js";
import { createDraft, getDraft, getEmail, getKv, setKv, updateDraftContent, upsertEmail } from "../database/repositories.js";
import { generateFollowupDraft } from "../ai/followup-drafter.js";
import { requestSendApproval } from "./approval-service.js";
import { detectFollowups, isReliableReply, nextFollowupStageDate, type FollowupMessage } from "./followup-detect.js";
import { getFollowupSettings } from "./followup-settings.js";
import { AppError } from "../utils/errors.js";
import { getLogger } from "../utils/logger.js";
import { safeEmitAutomationEvent } from "./event-service.js";
import { isPaused } from "./runtime-status.js";

const SCAN_LOCK = "followup_scan_lock";
const SCAN_LOCK_MS = 10 * 60 * 1000;

function acquireScanLock(): boolean {
  const raw = getKv(SCAN_LOCK);
  const started = raw == null || raw === "0" || raw === "1" ? (raw === "1" ? Date.now() : 0) : Number(raw);
  if (started && Date.now() - started < SCAN_LOCK_MS) {
    return false;
  }
  setKv(SCAN_LOCK, String(Date.now()));
  return true;
}

function toFollowupMessage(parsed: ParsedEmail, mailbox: "inbox" | "sent"): FollowupMessage {
  return {
    id: parsed.gmailId,
    threadId: parsed.threadId,
    threadReliable: Boolean(parsed.threadReliable),
    messageId: parsed.messageId ?? parsed.headers["Message-ID"] ?? parsed.headers["Message-Id"] ?? null,
    inReplyTo: parsed.inReplyTo ?? parsed.headers["In-Reply-To"] ?? null,
    referencesHeader: parsed.referencesHeader ?? parsed.headers.References ?? null,
    fromAddress: parsed.senderEmail,
    toAddress: parsed.toAddress ?? null,
    subject: parsed.subject,
    sentAt: parsed.receivedAt,
    snippet: parsed.snippet,
    bodyText: parsed.bodyText,
    headers: parsed.headers,
    mailbox
  };
}

function ensureDraftAnchor(sentId: string, sent: { threadId: string | null; subject: string; sentAt: string; snippet: string | null; bodyText: string | null; toAddress: string | null }): void {
  if (getEmail(sentId)) return;
  upsertEmail({
    gmailId: sentId,
    threadId: sent.threadId ?? sentId,
    sender: "me",
    senderEmail: sent.toAddress,
    subject: sent.subject,
    receivedAt: sent.sentAt,
    snippet: sent.snippet,
    bodyText: sent.bodyText,
    category: "work",
    importanceScore: 50,
    summary: sent.snippet,
    requiresResponse: false,
    classifiedBy: "followup"
  });
  getDatabase().prepare("UPDATE emails SET mailbox = 'sent' WHERE gmail_id = ?").run(sentId);
}

export function listFollowupItems(filter?: string) {
  const now = Date.now();
  return listFollowups()
    .filter((item) => {
      if (!filter || filter === "all") return true;
      if (filter === "due") return ["DETECTED", "DRAFTED"].includes(item.status) && new Date(item.suggestedAt).getTime() <= now;
      if (filter === "upcoming") return ["DETECTED", "DRAFTED"].includes(item.status) && new Date(item.suggestedAt).getTime() > now;
      if (filter === "waiting") return ["DETECTED", "DRAFTED", "SENT"].includes(item.status);
      if (filter === "snoozed") return item.status === "SNOOZED";
      if (filter === "drafted") return item.status === "DRAFTED";
      return item.status === filter;
    })
    .map((item) => ({
      ...publicFollowup(item),
      waitingMs: Math.max(item.waitingMs, now - new Date(item.sentAt).getTime())
    }));
}

export function getFollowupDetails(id: string) {
  const followup = getFollowup(id);
  if (!followup) {
    throw new AppError("Follow-up not found.", { code: "NOT_FOUND" });
  }
  const sent = getSentEmail(followup.sentEmailId);
  const draft = followup.draftId ? getDraft(followup.draftId) : undefined;
  return {
    followup: publicFollowup(followup),
    original: sent
      ? {
          id: sent.id,
          subject: sent.subject,
          toAddress: sent.toAddress,
          sentAt: sent.sentAt,
          snippet: sent.snippet,
          threadId: sent.threadId
        }
      : null,
    draft: draft
      ? {
          id: String(draft.id),
          subject: String(draft.subject),
          body: String(draft.body),
          toAddress: String(draft.to_address),
          status: String(draft.status)
        }
      : null
  };
}

export async function scanFollowups(config: AppConfig): Promise<{ scannedSent: number; created: number; replied: number; skipped: boolean }> {
  if (!acquireScanLock()) {
    return { scannedSent: 0, created: 0, replied: 0, skipped: true };
  }
  if (!isMailboxReady(config)) {
    setKv(SCAN_LOCK, "0");
    throw new AppError("Gmail is not connected, so follow-up scan cannot run.", { code: "GMAIL_DISCONNECTED" });
  }

  safeEmitAutomationEvent({
    eventType: "gmail.followup.scan.started",
    category: "gmail",
    title: "Follow-up scan started",
    description: "Checking sent mail for unanswered conversations.",
    status: "started",
    sourceModule: "followup-service"
  });

  try {
    const settings = getFollowupSettings();
    const mailbox = createMailboxClient(config);
    const lookbackHours = settings.lookbackDays * 24;
    const sent: FollowupMessage[] = [];
    const inbox: FollowupMessage[] = [];

    if (mailbox.readFollowupMailboxes) {
      let timeout: NodeJS.Timeout | undefined;
      const bundle = await Promise.race([
        mailbox.readFollowupMailboxes(40, 150, lookbackHours),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new AppError("Follow-up scan timed out while reading Gmail.", { code: "GMAIL_TIMEOUT" })), 90000);
        })
      ]).finally(() => {
        if (timeout) clearTimeout(timeout);
      });
      const cutoff = Date.now() - lookbackHours * 60 * 60 * 1000;
      for (const parsed of bundle.sent) {
        if (parsed.mailbox === "draft") continue;
        if (new Date(parsed.receivedAt).getTime() < cutoff) continue;
        const message = toFollowupMessage(parsed, "sent");
        upsertSentEmail(message);
        sent.push(message);
      }
      for (const parsed of bundle.inbox) {
        inbox.push(toFollowupMessage(parsed, "inbox"));
      }
    } else {
      if (!mailbox.listSentMessageIds || !mailbox.getSentMessage) {
        throw new AppError("This mailbox client cannot read sent mail.", { code: "UNSUPPORTED_MAILBOX" });
      }
      const sentIds = await mailbox.listSentMessageIds(40, lookbackHours);
      const inboxIds = await mailbox.listRecentMessageIds(150, lookbackHours);
      const cutoff = Date.now() - lookbackHours * 60 * 60 * 1000;
      for (const id of sentIds) {
        const parsed = await mailbox.getSentMessage(id);
        if (parsed.mailbox === "draft") continue;
        if (new Date(parsed.receivedAt).getTime() < cutoff) continue;
        const message = toFollowupMessage(parsed, "sent");
        upsertSentEmail(message);
        sent.push(message);
      }
      for (const id of inboxIds) {
        const parsed = await mailbox.getMessage(id);
        inbox.push(toFollowupMessage(parsed, "inbox"));
      }
    }

    getLogger().info({ sentCount: sent.length, inboxCount: inbox.length }, "Follow-up scan loaded mailbox messages");

    return persistDetection(config, sent, inbox);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Follow-up scan failed.";
    safeEmitAutomationEvent({
      eventType: "gmail.followup.scan.failed",
      category: "gmail",
      title: "Follow-up scan failed",
      description: message.slice(0, 240),
      status: "failed",
      sourceModule: "followup-service"
    });
    if (/rate|too many|429|quota|limit exceeded/i.test(message)) {
      throw new AppError("Gmail rate limit reached. Follow-up scan will retry later.", { code: "GMAIL_RATE_LIMIT" });
    }
    throw error;
  } finally {
    setKv(SCAN_LOCK, "0");
  }
}

export function persistDetection(
  config: AppConfig,
  sent: FollowupMessage[],
  inbox: FollowupMessage[],
  now = new Date()
): { scannedSent: number; created: number; replied: number; skipped: boolean } {
  const settings = getFollowupSettings();
  let created = 0;
  let replied = 0;

  for (const message of sent) {
    upsertSentEmail(message);
    const existing = listFollowups().find((item) => item.sentEmailId === message.id);
    const hasReply = inbox.some((incoming) => isReliableReply(message, incoming));
    if (hasReply && existing && existing.status !== "REPLIED" && existing.status !== "DISMISSED") {
      updateFollowup(existing.id, { status: "REPLIED", detectionReason: "A reply arrived in the same conversation." });
      replied += 1;
      continue;
    }
    if (hasReply) continue;
    if (!existing && message.threadReliable && message.threadId) {
      const threadMatch = listFollowups().find(
        (item) => item.threadId === message.threadId && !["DISMISSED", "REPLIED"].includes(item.status)
      );
      if (threadMatch) continue;
    }
    if (existing) {
      if (existing.status === "SNOOZED" && existing.snoozedUntil && existing.snoozedUntil > now.toISOString()) {
        continue;
      }
      if (existing.status === "SNOOZED" && existing.snoozedUntil && existing.snoozedUntil <= now.toISOString()) {
        updateFollowup(existing.id, { status: "DETECTED", snoozedUntil: null });
      }
      if (existing.status === "SENT" && existing.followupStage < 3) {
        const nextStage = existing.followupStage + 1;
        const suggestedAt = nextFollowupStageDate(existing.sentAt, existing.updatedAt, nextStage, settings, config.timezone);
        if (suggestedAt <= now.toISOString()) {
          updateFollowup(existing.id, {
            status: "DETECTED",
            followupStage: nextStage,
            suggestedAt,
            waitingMs: now.getTime() - new Date(existing.sentAt).getTime()
          });
        }
      }
      continue;
    }
  }

  const detected = detectFollowups({ sent, inbox, settings, timeZone: config.timezone, now });
  for (const item of detected) {
    const before = listFollowups().find((row) => row.sentEmailId === item.sentEmailId);
    if (before) continue;
    if (item.threadId) {
      const threadMatch = listFollowups().find(
        (row) => row.threadId === item.threadId && !["DISMISSED", "REPLIED"].includes(row.status)
      );
      if (threadMatch) continue;
    }
    insertFollowup({
      sentEmailId: item.sentEmailId,
      threadId: item.threadId,
      subject: item.subject,
      sentAt: item.sentAt,
      waitingMs: item.waitingMs,
      suggestedAt: item.suggestedAt,
      confidence: item.confidence,
      detectionReason: item.detectionReason,
      dayMode: settings.dayMode
    });
    created += 1;
    safeEmitAutomationEvent({
      eventType: "gmail.followup.detected",
      category: "gmail",
      title: "Follow-up detected",
      description: item.subject.slice(0, 160),
      status: "succeeded",
      sourceModule: "followup-service",
      relatedId: item.sentEmailId,
      dedupeKey: `gmail.followup.detected:${item.sentEmailId}`
    });
  }

  safeEmitAutomationEvent({
    eventType: "gmail.followup.scan.completed",
    category: "gmail",
    title: "Follow-up scan completed",
    description: `${created} new follow-ups, ${replied} conversations marked replied.`,
    status: "succeeded",
    sourceModule: "followup-service",
    metadata: { created, replied, scannedSent: sent.length }
  });

  return { scannedSent: sent.length, created, replied, skipped: false };
}

export async function draftFollowup(config: AppConfig, followupId: string) {
  const followup = requireOpenFollowup(followupId);
  let sent = getSentEmail(followup.sentEmailId);
  if (!sent) {
    throw new AppError("Original sent email is missing.", { code: "NOT_FOUND" });
  }
  if (!sent.bodyText) {
    try {
      const mailbox = createMailboxClient(config);
      if (mailbox.getSentMessage) {
        const parsed = await mailbox.getSentMessage(sent.id);
        upsertSentEmail(toFollowupMessage(parsed, "sent"));
        sent = getSentEmail(followup.sentEmailId) ?? sent;
      }
    } catch (error) {
      getLogger().warn({ err: error, followupId }, "Could not reload original sent email body; using stored snippet");
    }
  }
  const groq = new GroqClient(config);
  let draft;
  try {
    draft = await generateFollowupDraft(groq, {
      toAddress: sent.toAddress ?? "",
      subject: sent.subject,
      sentAt: sent.sentAt,
      body: sent.bodyText ?? sent.snippet ?? "",
      stage: followup.followupStage
    });
  } catch (error) {
    getLogger().warn({ err: error, followupId }, "Follow-up draft AI failed; using fallback text");
    draft = {
      subject: sent.subject.toLowerCase().startsWith("re:") ? sent.subject : `Re: ${sent.subject}`,
      body: `Hello,\n\nI am following up on my earlier email about "${sent.subject}". Please let me know if you have an update.\n\nThank you`
    };
  }

  ensureDraftAnchor(sent.id, sent);
  let gmailDraftId: string | null = null;
  try {
    gmailDraftId = await createMailboxClient(config).createDraft({
      to: sent.toAddress ?? "",
      subject: draft.subject,
      body: draft.body,
      threadId: sent.threadId ?? undefined
    });
  } catch (error) {
    getLogger().warn({ err: error, followupId }, "Could not create Gmail follow-up draft; local draft saved");
  }

  const draftId = createDraft({
    gmailId: sent.id,
    threadId: sent.threadId ?? sent.id,
    toAddress: sent.toAddress ?? "",
    subject: draft.subject,
    body: draft.body,
    gmailDraftId
  });
  const approvalId = requestSendApproval(draftId, {
    to: sent.toAddress,
    subject: draft.subject,
    gmailDraftId,
    draftId
  });
  const updated = updateFollowup(followup.id, { status: "DRAFTED", draftId });
  safeEmitAutomationEvent({
    eventType: "gmail.followup.drafted",
    category: "gmail",
    title: "Follow-up draft created",
    description: sent.subject.slice(0, 160),
    status: "succeeded",
    sourceModule: "followup-service",
    relatedId: followup.id,
    metadata: { draftId, approvalId }
  });
  return { followup: publicFollowup(updated), draftId, approvalId, draft };
}

export async function updateFollowupDraft(
  config: AppConfig,
  followupId: string,
  input: { subject?: string | undefined; body?: string | undefined }
) {
  const followup = getFollowup(followupId);
  if (!followup) {
    throw new AppError("Follow-up not found.", { code: "NOT_FOUND" });
  }
  if (followup.status !== "DRAFTED" || !followup.draftId) {
    throw new AppError("Generate a follow-up draft before editing.", { code: "INVALID_STATE" });
  }
  const current = getDraft(followup.draftId);
  if (!current) {
    throw new AppError("Follow-up draft is missing.", { code: "NOT_FOUND" });
  }
  const subject = (input.subject ?? String(current.subject)).trim();
  const body = (input.body ?? String(current.body)).trim();
  if (!subject || !body) {
    throw new AppError("Draft subject and body are required.", { code: "VALIDATION_ERROR" });
  }
  const sent = getSentEmail(followup.sentEmailId);
  let gmailDraftId = current.gmail_draft_id == null ? null : String(current.gmail_draft_id);
  const mailbox = createMailboxClient(config);
  if (gmailDraftId && mailbox.updateDraft) {
    try {
      gmailDraftId = await mailbox.updateDraft(gmailDraftId, {
        to: String(current.to_address),
        subject,
        body,
        threadId: sent?.threadId ?? undefined
      });
    } catch (error) {
      getLogger().warn({ err: error, followupId }, "Could not update remote follow-up draft; local draft saved");
    }
  }
  updateDraftContent(followup.draftId, { subject, body, gmailDraftId });
  return getFollowupDetails(followupId);
}

export function snoozeFollowup(id: string, untilIso: string): FollowupRecord {
  const followup = requireOpenFollowup(id);
  const until = new Date(untilIso);
  if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now()) {
    throw new AppError("Snooze time must be a future ISO timestamp.", { code: "VALIDATION_ERROR" });
  }
  return updateFollowup(followup.id, { status: "SNOOZED", snoozedUntil: until.toISOString() });
}

export function dismissFollowup(id: string): FollowupRecord {
  const followup = getFollowup(id);
  if (!followup) {
    throw new AppError("Follow-up not found.", { code: "NOT_FOUND" });
  }
  if (followup.status === "SENT") {
    throw new AppError("A sent follow-up cannot be dismissed.", { code: "INVALID_STATE" });
  }
  return updateFollowup(followup.id, { status: "DISMISSED" });
}

export function markFollowupSentAfterConfirmedSend(draftId: string, sent: boolean): void {
  if (!sent) return;
  const followup = getFollowupByDraftId(draftId);
  if (!followup) return;
  updateFollowup(followup.id, { status: "SENT" });
}

export async function maybeScanFollowups(config: AppConfig): Promise<void> {
  if (isPaused() || !isMailboxReady(config)) return;
  try {
    await scanFollowups(config);
  } catch (error) {
    getLogger().warn({ err: error }, "Scheduled follow-up scan failed");
  }
}

function requireOpenFollowup(id: string): FollowupRecord {
  const followup = getFollowup(id);
  if (!followup) {
    throw new AppError("Follow-up not found.", { code: "NOT_FOUND" });
  }
  if (["DISMISSED", "REPLIED", "SENT"].includes(followup.status)) {
    throw new AppError(`Follow-up is ${followup.status} and cannot be changed.`, { code: "INVALID_STATE" });
  }
  return followup;
}
