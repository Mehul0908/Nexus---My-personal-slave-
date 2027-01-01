import http from "node:http";
import { randomUUID } from "node:crypto";
import type { AppConfig } from "../config/index.js";
import { getStats, listDrafts, listNotifications, listRecentEmails, listRecentTasks } from "../database/repositories.js";
import {
  approveAction,
  executeApprovedAction,
  getApprovalAuditHistory,
  getApprovalDetails,
  listApprovalsFiltered,
  listPendingApprovals,
  rejectAction,
  requestApprovalNotice
} from "../services/approval-service.js";
import { APPROVAL_CATEGORIES, APPROVAL_STATUSES, RISK_LEVELS } from "../services/approval-catalog.js";
import { runGmailPoll } from "../workflows/gmail-poll.js";
import { getLogger } from "../utils/logger.js";
import { getGroqUsageSnapshot } from "../integrations/groq/rate-limiter.js";
import { isMailboxReady } from "../integrations/gmail/factory.js";
import { DASHBOARD_HTML } from "./dashboard.js";
import {
  LOGIN_HTML,
  createLoginGuard,
  isLoopbackAddress,
  isPrivateLanAddress,
  pinsMatch
} from "./dashboard-auth.js";
import { readJsonBody } from "./http-body.js";
import { loadProfile, saveProfile, type UserProfile } from "../services/profile.js";
import { generateDailySummary, readTodaySummary } from "../services/daily-summary.js";
import {
  generateBriefing,
  getBriefingDetails,
  getBriefingHistory,
  getTodayBriefing
} from "../services/briefing-service.js";
import { getBriefingSettings, saveBriefingSettings } from "../services/briefing-settings.js";
import {
  dismissFollowup,
  draftFollowup,
  getFollowupDetails,
  listFollowupItems,
  scanFollowups,
  snoozeFollowup,
  updateFollowupDraft
} from "../services/followup-service.js";
import { getFollowupSettings, saveFollowupSettings } from "../services/followup-settings.js";
import {
  addJobNote,
  changeJobStatus,
  confirmJobSuggestion,
  createTrackerJob,
  dismissJobSuggestion,
  draftJobFollowup,
  getJobTrackerAnalytics,
  getJobTrackerDetails,
  listJobTracker,
  recordApplicationPrepared,
  recordJobDocumentActivity,
  removeTrackerJob,
  syncJobTracker,
  updateJobTracker
} from "../services/job-tracker-service.js";
import { isJobStatus, listJobActivity } from "../database/job-tracker-repo.js";
import {
  completeReminder,
  createReminder,
  deleteReminder,
  getJob,
  listJobs,
  listJobDocuments,
  listReminders,
  listUpcomingEvents,
  saveJobDocument,
  upsertCalendarEvent
} from "../database/productivity-repo.js";
import { draftJobDocument } from "../modules/jobs/documents.js";
import { previewAndFillForm } from "../modules/jobs/apply.js";
import { createApproval } from "../database/repositories.js";
import { runProductivityCycle } from "../workflows/productivity-cycle.js";
import { getJobHuntSnapshot, markHuntJobApplied, runJobHunt, saveHuntJobForTracking } from "../services/job-hunter-service.js";
import { completeGrowthTrack, getGrowthSnapshot, saveGrowthNotes, updateGrowthSettings } from "../services/growth-service.js";
import { syncGoogleCalendarIcs } from "../services/calendar.js";
import { getRuntimeStatus, setPaused } from "../services/runtime-status.js";
import { commandErrorResponse, getCommandHistoryList, handleUserCommand } from "../commands/service.js";
import { EVENT_CATEGORIES, EVENT_STATUSES, getActivityEvent, listActivityEvents, publicActivityEvent, safeEmitAutomationEvent } from "../services/event-service.js";
import { attachActivityStream, closeActivityStreams } from "./activity-stream.js";
import { z } from "zod";

const activityQuerySchema = z.object({
  category: z.enum(EVENT_CATEGORIES).optional(),
  status: z.enum(EVENT_STATUSES).optional(),
  type: z.string().min(1).max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0)
});

const trackerFields = {
  title: z.string().min(1).max(200),
  company: z.string().max(200).nullable().optional(),
  url: z.string().max(500).nullable().optional(),
  description: z.string().max(8000).nullable().optional(),
  sourceEmailId: z.string().max(200).nullable().optional(),
  status: z.enum(["SAVED", "PREPARING", "APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN", "GHOSTED"]).optional(),
  deadlineAt: z.string().max(40).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  workMode: z.string().max(40).nullable().optional(),
  salaryRange: z.string().max(80).nullable().optional(),
  source: z.string().max(80).nullable().optional(),
  appliedAt: z.string().max(40).nullable().optional(),
  priority: z.enum(["low", "medium", "high"]).optional(),
  resumeVersion: z.string().max(80).nullable().optional(),
  coverLetter: z.string().max(8000).nullable().optional(),
  recruiterName: z.string().max(120).nullable().optional(),
  recruiterEmail: z.string().max(200).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  nextAction: z.string().max(300).nullable().optional(),
  nextActionAt: z.string().max(40).nullable().optional()
};

const trackerCreateSchema = z.object(trackerFields).strict();
const trackerPatchSchema = z.object({ ...trackerFields, title: trackerFields.title.optional() }).strict();

const SESSION_COOKIE = "pa_session";

function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (!rawKey) continue;
    cookies[rawKey] = decodeURIComponent(rest.join("="));
  }
  return cookies;
}

function clientAddress(req: http.IncomingMessage): string {
  return req.socket.remoteAddress ?? "";
}

function isLoopback(req: http.IncomingMessage): boolean {
  return isLoopbackAddress(clientAddress(req));
}

function sessionCookie(sessionId: string): string {
  return `${SESSION_COOKIE}=${sessionId}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`;
}

function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

function requestAllowed(config: AppConfig, req: http.IncomingMessage): boolean {
  if (isLoopback(req)) {
    return true;
  }
  return config.localApi.lanAccess && isPrivateLanAddress(clientAddress(req));
}

export function startLocalApi(
  config: AppConfig,
  token: string,
  options?: { onStop?: () => void }
): http.Server {
  const sessions = new Set<string>();
  const loginGuard = createLoginGuard();
  const pinRequired = Boolean(config.localApi.pin);

  const server = http.createServer(async (req, res) => {
    const sendJson = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };

    try {
      if (!requestAllowed(config, req)) {
        sendJson(403, { error: "localhost_only" });
        return;
      }

      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const cookies = parseCookies(req.headers.cookie);
      const headerToken = req.headers["x-automation-token"];
      const sessionId = cookies[SESSION_COOKIE];
      const sessionOk = Boolean(sessionId && sessions.has(sessionId));
      const headerTokenOk = isLoopback(req) && headerToken === token;
      const authorized = headerTokenOk || sessionOk;
      const ip = clientAddress(req);

      if (req.method === "POST" && url.pathname === "/login") {
        if (!pinRequired) {
          sendJson(404, { error: "not_found" });
          return;
        }
        const gate = loginGuard.check(ip);
        if (!gate.ok) {
          sendJson(429, { error: `Too many tries. Wait ${gate.retryAfterSec} seconds.` });
          return;
        }
        const body = await readJsonBody<{ pin?: string }>(req);
        const provided = String(body.pin ?? "").trim();
        if (!pinsMatch(provided, config.localApi.pin)) {
          loginGuard.fail(ip);
          await new Promise((resolve) => setTimeout(resolve, 400));
          sendJson(401, { error: "Wrong PIN" });
          return;
        }
        loginGuard.succeed(ip);
        const nextSession = randomUUID();
        sessions.add(nextSession);
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Set-Cookie": sessionCookie(nextSession),
          "Cache-Control": "no-store"
        });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.method === "POST" && url.pathname === "/logout") {
        if (sessionId) {
          sessions.delete(sessionId);
        }
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Set-Cookie": clearSessionCookie(),
          "Cache-Control": "no-store"
        });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/ui")) {
        if (pinRequired && !sessionOk) {
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store"
          });
          res.end(LOGIN_HTML);
          return;
        }
        const nextSession = sessionOk && sessionId ? sessionId : randomUUID();
        sessions.add(nextSession);
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Set-Cookie": sessionCookie(nextSession),
          "Cache-Control": "no-store"
        });
        res.end(DASHBOARD_HTML);
        return;
      }

      if (!authorized) {
        sendJson(401, { error: "unauthorized" });
        return;
      }

      if (req.method === "GET" && url.pathname === "/health") {
        sendJson(200, {
          ok: true,
          gmailReady: isMailboxReady(config),
          allowSend: config.security.allowGmailSend,
          stats: getStats(),
          groq: getGroqUsageSnapshot(),
          runtime: getRuntimeStatus()
        });
        return;
      }
      if (req.method === "GET" && url.pathname === "/status") {
        sendJson(200, {
          ...getRuntimeStatus(),
          gmailReady: isMailboxReady(config),
          allowSend: config.security.allowGmailSend,
          allowJobSubmit: config.security.allowJobSubmit,
          stats: getStats(),
          groq: getGroqUsageSnapshot(),
          recentTasks: listRecentTasks(8),
          dashboard: `http://127.0.0.1:${config.localApi.port}`,
          control: `http://127.0.0.1:${config.controlPort}`
        });
        return;
      }
      if (req.method === "POST" && url.pathname === "/pause") {
        setPaused(true);
        sendJson(200, getRuntimeStatus());
        return;
      }
      if (req.method === "POST" && url.pathname === "/resume") {
        setPaused(false);
        sendJson(200, getRuntimeStatus());
        return;
      }
      if (req.method === "POST" && url.pathname === "/stop") {
        sendJson(200, { ok: true, stopping: true });
        setTimeout(() => options?.onStop?.(), 150);
        return;
      }
      if (req.method === "GET" && url.pathname === "/emails") {
        sendJson(200, {
          emails: listRecentEmails(30).map((email) => ({
            gmailId: email.gmailId,
            sender: email.sender,
            subject: email.subject,
            receivedAt: email.receivedAt,
            category: email.category,
            summary: email.summary,
            snippet: email.snippet,
            requiresResponse: email.requiresResponse
          }))
        });
        return;
      }
      if (req.method === "GET" && url.pathname === "/drafts") {
        sendJson(200, { drafts: listDrafts(30) });
        return;
      }
      if (req.method === "GET" && url.pathname === "/notifications") {
        sendJson(200, { notifications: listNotifications(40) });
        return;
      }
      const sendTrackerError = (error: unknown) => {
        const code = error instanceof Error && "code" in error ? (error as { code?: string }).code : undefined;
        sendJson(code === "NOT_FOUND" ? 404 : code === "DUPLICATE" ? 409 : 400, {
          error: error instanceof Error ? error.message : "Job tracker request failed.",
          ...(code === "DUPLICATE" && error instanceof Error && "details" in error ? { details: (error as { details?: unknown }).details } : {})
        });
      };
      const sendApprovalError = (error: unknown) => {
        if (error instanceof Error && "code" in error && (error as { code?: string }).code === "NOT_FOUND") {
          sendJson(404, { error: error.message });
          return;
        }
        sendJson(400, { error: error instanceof Error ? error.message : "Approval request failed." });
      };

      if (req.method === "GET" && url.pathname === "/approvals") {
        const hasFilters = ["status", "category", "risk", "from", "to"].some((key) => url.searchParams.has(key));
        if (!hasFilters) {
          sendJson(200, { approvals: listPendingApprovals() });
          return;
        }
        const parsed = z
          .object({
            status: z.union([z.enum(APPROVAL_STATUSES), z.literal("all")]).optional(),
            category: z.enum(APPROVAL_CATEGORIES).optional(),
            risk: z.enum(RISK_LEVELS).optional(),
            from: z.string().min(1).max(40).optional(),
            to: z.string().min(1).max(40).optional()
          })
          .safeParse({
            ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") } : {}),
            ...(url.searchParams.get("category") ? { category: url.searchParams.get("category") } : {}),
            ...(url.searchParams.get("risk") ? { risk: url.searchParams.get("risk") } : {}),
            ...(url.searchParams.get("from") ? { from: url.searchParams.get("from") } : {}),
            ...(url.searchParams.get("to") ? { to: url.searchParams.get("to") } : {})
          });
        if (!parsed.success) {
          sendJson(400, { error: "Invalid approval filters. Use status, category, risk, from, or to." });
          return;
        }
        sendJson(200, {
          approvals: listApprovalsFiltered({
            status: parsed.data.status ?? "all",
            ...(parsed.data.category ? { category: parsed.data.category } : {}),
            ...(parsed.data.risk ? { risk: parsed.data.risk } : {}),
            ...(parsed.data.from ? { from: parsed.data.from } : {}),
            ...(parsed.data.to ? { to: parsed.data.to } : {})
          })
        });
        return;
      }
      if (req.method === "POST" && url.pathname === "/jobs/gmail-poll") {
        const result = await runGmailPoll(config);
        sendJson(200, result);
        return;
      }

      const approveMatch = url.pathname.match(/^\/approvals\/([^/]+)\/approve$/);
      if (req.method === "POST" && approveMatch?.[1]) {
        try {
          const result = await approveAction(config, approveMatch[1]);
          sendJson(200, { ok: true, result });
        } catch (error) {
          sendApprovalError(error);
        }
        return;
      }
      const rejectMatch = url.pathname.match(/^\/approvals\/([^/]+)\/reject$/);
      if (req.method === "POST" && rejectMatch?.[1]) {
        try {
          rejectAction(rejectMatch[1]);
          sendJson(200, { ok: true, rejected: rejectMatch[1] });
        } catch (error) {
          sendApprovalError(error);
        }
        return;
      }
      const executeMatch = url.pathname.match(/^\/approvals\/([^/]+)\/execute$/);
      if (req.method === "POST" && executeMatch?.[1]) {
        try {
          const result = await executeApprovedAction(config, executeMatch[1]);
          sendJson(200, { ok: true, result });
        } catch (error) {
          sendApprovalError(error);
        }
        return;
      }
      const historyMatch = url.pathname.match(/^\/approvals\/([^/]+)\/history$/);
      if (req.method === "GET" && historyMatch?.[1]) {
        try {
          sendJson(200, { history: getApprovalAuditHistory(historyMatch[1]) });
        } catch (error) {
          sendApprovalError(error);
        }
        return;
      }
      const approvalMatch = url.pathname.match(/^\/approvals\/([^/]+)$/);
      if (req.method === "GET" && approvalMatch?.[1]) {
        try {
          sendJson(200, { approval: getApprovalDetails(approvalMatch[1]) });
        } catch (error) {
          sendApprovalError(error);
        }
        return;
      }

      if (req.method === "GET" && url.pathname === "/summary") {
        sendJson(200, { summary: readTodaySummary(config) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/summary") {
        const summary = await generateDailySummary(config, true);
        sendJson(200, { summary });
        return;
      }
      if (req.method === "GET" && url.pathname === "/briefing/today") {
        sendJson(200, await getTodayBriefing(config));
        return;
      }
      if (req.method === "GET" && url.pathname === "/briefing/history") {
        const limit = Number(url.searchParams.get("limit") ?? "30");
        if (!Number.isFinite(limit) || limit < 1 || limit > 100) {
          sendJson(400, { error: "limit must be between 1 and 100." });
          return;
        }
        sendJson(200, { briefings: getBriefingHistory(limit), settings: getBriefingSettings(config.timezone) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/briefing/generate") {
        const raw = await readJsonBody<unknown>(req);
        const parsed = z
          .object({
            type: z.enum(["morning", "evening"]).optional(),
            force: z.boolean().optional()
          })
          .strict()
          .safeParse(raw ?? {});
        if (!parsed.success) {
          sendJson(400, { error: "Invalid briefing generate request. Use type morning|evening and optional force." });
          return;
        }
        const briefing = await generateBriefing(config, {
          type: parsed.data.type ?? "morning",
          force: parsed.data.force ?? false,
          notify: (parsed.data.type ?? "morning") === "morning"
        });
        sendJson(200, { briefing });
        return;
      }
      if (req.method === "POST" && url.pathname === "/briefing/settings") {
        const raw = await readJsonBody<unknown>(req);
        const parsed = z
          .object({
            morningTime: z.string().max(5).optional(),
            eveningTime: z.string().max(5).optional(),
            eveningEnabled: z.boolean().optional(),
            notifyMorning: z.boolean().optional()
          })
          .strict()
          .safeParse(raw ?? {});
        if (!parsed.success) {
          sendJson(400, { error: "Invalid briefing settings. Use morningTime, eveningTime, eveningEnabled, notifyMorning." });
          return;
        }
        try {
          sendJson(200, {
            settings: saveBriefingSettings(config.timezone, {
              ...(parsed.data.morningTime ? { morningTime: parsed.data.morningTime } : {}),
              ...(parsed.data.eveningTime ? { eveningTime: parsed.data.eveningTime } : {}),
              ...(parsed.data.eveningEnabled !== undefined ? { eveningEnabled: parsed.data.eveningEnabled } : {}),
              ...(parsed.data.notifyMorning !== undefined ? { notifyMorning: parsed.data.notifyMorning } : {})
            })
          });
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Invalid briefing settings." });
        }
        return;
      }
      const briefingMatch = url.pathname.match(/^\/briefing\/([^/]+)$/);
      if (req.method === "GET" && briefingMatch?.[1] && briefingMatch[1] !== "today" && briefingMatch[1] !== "history") {
        try {
          sendJson(200, { briefing: getBriefingDetails(briefingMatch[1]) });
        } catch (error) {
          sendJson(error instanceof Error && "code" in error && (error as { code?: string }).code === "NOT_FOUND" ? 404 : 400, {
            error: error instanceof Error ? error.message : "Briefing lookup failed."
          });
        }
        return;
      }
      if (req.method === "GET" && url.pathname === "/followups") {
        const filter = url.searchParams.get("filter") ?? "all";
        sendJson(200, { followups: listFollowupItems(filter), settings: getFollowupSettings() });
        return;
      }
      if (req.method === "GET" && url.pathname === "/followups/settings") {
        sendJson(200, { settings: getFollowupSettings() });
        return;
      }
      if (req.method === "PATCH" && url.pathname === "/followups/settings") {
        const raw = await readJsonBody<unknown>(req);
        const parsed = z
          .object({
            firstDays: z.number().int().min(1).max(60).optional(),
            secondDays: z.number().int().min(1).max(60).optional(),
            finalDays: z.number().int().min(1).max(60).optional(),
            dayMode: z.enum(["calendar", "business"]).optional(),
            lookbackDays: z.number().int().min(1).max(180).optional()
          })
          .strict()
          .safeParse(raw ?? {});
        if (!parsed.success) {
          sendJson(400, { error: "Invalid follow-up settings." });
          return;
        }
        try {
          sendJson(200, {
            settings: saveFollowupSettings({
              ...(parsed.data.firstDays !== undefined ? { firstDays: parsed.data.firstDays } : {}),
              ...(parsed.data.secondDays !== undefined ? { secondDays: parsed.data.secondDays } : {}),
              ...(parsed.data.finalDays !== undefined ? { finalDays: parsed.data.finalDays } : {}),
              ...(parsed.data.dayMode ? { dayMode: parsed.data.dayMode } : {}),
              ...(parsed.data.lookbackDays !== undefined ? { lookbackDays: parsed.data.lookbackDays } : {})
            })
          });
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Invalid follow-up settings." });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/followups/scan") {
        try {
          sendJson(200, await scanFollowups(config));
        } catch (error) {
          const code = error instanceof Error && "code" in error ? (error as { code?: string }).code : undefined;
          sendJson(code === "GMAIL_DISCONNECTED" ? 409 : code === "GMAIL_RATE_LIMIT" ? 429 : 400, {
            error: error instanceof Error ? error.message : "Follow-up scan failed."
          });
        }
        return;
      }
      const followupMatch = url.pathname.match(/^\/followups\/([^/]+)$/);
      if (req.method === "GET" && followupMatch?.[1] && followupMatch[1] !== "settings") {
        try {
          sendJson(200, getFollowupDetails(followupMatch[1]));
        } catch (error) {
          sendJson(error instanceof Error && "code" in error && (error as { code?: string }).code === "NOT_FOUND" ? 404 : 400, {
            error: error instanceof Error ? error.message : "Follow-up lookup failed."
          });
        }
        return;
      }
      const followupDraft = url.pathname.match(/^\/followups\/([^/]+)\/draft$/);
      if (req.method === "POST" && followupDraft?.[1]) {
        try {
          sendJson(200, await draftFollowup(config, followupDraft[1]));
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Follow-up draft failed." });
        }
        return;
      }
      if (req.method === "PATCH" && followupDraft?.[1]) {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z
            .object({
              subject: z.string().min(1).max(300).optional(),
              body: z.string().min(1).max(8000).optional()
            })
            .strict()
            .safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Invalid follow-up draft." });
            return;
          }
          sendJson(200, await updateFollowupDraft(config, followupDraft[1], parsed.data));
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Follow-up draft update failed." });
        }
        return;
      }
      const followupSnooze = url.pathname.match(/^\/followups\/([^/]+)\/snooze$/);
      if (req.method === "POST" && followupSnooze?.[1]) {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z.object({ until: z.string().min(1) }).strict().safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Snooze requires an until timestamp." });
            return;
          }
          sendJson(200, { followup: snoozeFollowup(followupSnooze[1], parsed.data.until) });
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Follow-up snooze failed." });
        }
        return;
      }
      const followupDismiss = url.pathname.match(/^\/followups\/([^/]+)\/dismiss$/);
      if (req.method === "POST" && followupDismiss?.[1]) {
        try {
          sendJson(200, { followup: dismissFollowup(followupDismiss[1]) });
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Follow-up dismiss failed." });
        }
        return;
      }
      if (req.method === "GET" && url.pathname === "/reminders") {
        sendJson(200, { reminders: listReminders() });
        return;
      }
      if (req.method === "POST" && url.pathname === "/reminders") {
        const body = await readJsonBody<{ title?: string; dueAt?: string; notes?: string }>(req);
        const title = String(body.title || "").trim();
        const due = new Date(String(body.dueAt || ""));
        if (!title) {
          sendJson(400, { error: "Write the task first." });
          return;
        }
        if (Number.isNaN(due.getTime())) {
          sendJson(400, { error: "Pick when this task is due." });
          return;
        }
        const id = createReminder(body.notes ? { title, dueAt: due.toISOString(), notes: body.notes } : { title, dueAt: due.toISOString() });
        sendJson(200, { id });
        return;
      }
      const reminderDone = url.pathname.match(/^\/reminders\/([^/]+)\/done$/);
      if (req.method === "POST" && reminderDone?.[1]) {
        completeReminder(reminderDone[1]);
        sendJson(200, { ok: true });
        return;
      }
      const reminderDelete = url.pathname.match(/^\/reminders\/([^/]+)$/);
      if (req.method === "DELETE" && reminderDelete?.[1]) {
        const deleted = deleteReminder(reminderDelete[1]);
        sendJson(deleted ? 200 : 404, deleted ? { ok: true } : { error: "Task not found." });
        return;
      }
      if (req.method === "GET" && url.pathname === "/calendar") {
        sendJson(200, { events: listUpcomingEvents(30), icsConfigured: Boolean(config.calendar.icsUrl) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/calendar") {
        const body = await readJsonBody<{ title: string; startsAt: string; notes?: string }>(req);
        const id = upsertCalendarEvent({
          title: body.title,
          startsAt: new Date(body.startsAt).toISOString(),
          endsAt: null,
          source: "local",
          location: null,
          notes: body.notes ?? null,
          relatedId: null
        });
        sendJson(200, { id });
        return;
      }
      if (req.method === "POST" && url.pathname === "/calendar/sync") {
        const count = await syncGoogleCalendarIcs(config);
        sendJson(200, { count });
        return;
      }
      if (req.method === "GET" && url.pathname === "/job-tracker") {
        sendJson(200, listJobTracker({
          ...(url.searchParams.get("q") ? { q: url.searchParams.get("q") ?? "" } : {}),
          ...(url.searchParams.get("status") ? { status: url.searchParams.get("status") ?? "" } : {}),
          ...(url.searchParams.get("priority") ? { priority: url.searchParams.get("priority") ?? "" } : {})
        }));
        return;
      }
      if (req.method === "GET" && url.pathname === "/job-tracker/analytics") {
        sendJson(200, { analytics: getJobTrackerAnalytics() });
        return;
      }
      if (req.method === "POST" && url.pathname === "/job-tracker/sync") {
        try {
          sendJson(200, await syncJobTracker(config, { pollGmail: isMailboxReady(config) }));
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Job tracker sync failed." });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/job-tracker") {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = trackerCreateSchema.safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Invalid job tracker payload." });
            return;
          }
          sendJson(200, { job: createTrackerJob(parsed.data) });
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const suggestionConfirm = url.pathname.match(/^\/job-tracker\/suggestions\/([^/]+)\/confirm$/);
      if (req.method === "POST" && suggestionConfirm?.[1]) {
        try {
          sendJson(200, { job: confirmJobSuggestion(suggestionConfirm[1]) });
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const suggestionDismiss = url.pathname.match(/^\/job-tracker\/suggestions\/([^/]+)\/dismiss$/);
      if (req.method === "POST" && suggestionDismiss?.[1]) {
        try {
          sendJson(200, { suggestion: dismissJobSuggestion(suggestionDismiss[1]) });
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const trackerActivity = url.pathname.match(/^\/job-tracker\/([^/]+)\/activity$/);
      if (req.method === "GET" && trackerActivity?.[1]) {
        try {
          getJobTrackerDetails(trackerActivity[1]);
          sendJson(200, { activity: listJobActivity(trackerActivity[1]) });
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const trackerNotes = url.pathname.match(/^\/job-tracker\/([^/]+)\/notes$/);
      if (req.method === "POST" && trackerNotes?.[1]) {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z.object({ note: z.string().min(1).max(2000) }).strict().safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Note is required." });
            return;
          }
          sendJson(200, { job: addJobNote(trackerNotes[1], parsed.data.note) });
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const trackerStatus = url.pathname.match(/^\/job-tracker\/([^/]+)\/status$/);
      if (req.method === "PATCH" && trackerStatus?.[1]) {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z.object({ status: z.string().min(1) }).strict().safeParse(raw ?? {});
          if (!parsed.success || !isJobStatus(parsed.data.status)) {
            sendJson(400, { error: "Invalid job status." });
            return;
          }
          sendJson(200, { job: changeJobStatus(trackerStatus[1], parsed.data.status, "manual") });
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const trackerFollowup = url.pathname.match(/^\/job-tracker\/([^/]+)\/followup-draft$/);
      if (req.method === "POST" && trackerFollowup?.[1]) {
        try {
          sendJson(200, await draftJobFollowup(config, trackerFollowup[1]));
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const trackerMatch = url.pathname.match(/^\/job-tracker\/([^/]+)$/);
      if (trackerMatch?.[1] && !["analytics", "sync", "suggestions"].includes(trackerMatch[1])) {
        try {
          if (req.method === "GET") {
            sendJson(200, getJobTrackerDetails(trackerMatch[1]));
            return;
          }
          if (req.method === "PATCH") {
            const raw = await readJsonBody<unknown>(req);
            const parsed = trackerPatchSchema.safeParse(raw ?? {});
            if (!parsed.success) {
              sendJson(400, { error: "Invalid job tracker update." });
              return;
            }
            const { status, ...fields } = parsed.data;
            let job = updateJobTracker(trackerMatch[1], fields);
            if (status) {
              job = changeJobStatus(trackerMatch[1], status, "manual");
            }
            sendJson(200, { job });
            return;
          }
          if (req.method === "DELETE") {
            removeTrackerJob(trackerMatch[1]);
            sendJson(200, { ok: true });
            return;
          }
        } catch (error) {
          sendTrackerError(error);
          return;
        }
      }
      if (req.method === "GET" && url.pathname === "/jobs") {
        sendJson(200, { jobs: listJobs(30) });
        return;
      }
      if (req.method === "GET" && url.pathname === "/job-hunter") {
        sendJson(200, getJobHuntSnapshot(config));
        return;
      }
      if (req.method === "POST" && url.pathname === "/job-hunter/scan") {
        const result = await runJobHunt(config, { pollMail: true, fetchFeeds: true, notify: true });
        sendJson(200, result);
        return;
      }
      const huntApplied = url.pathname.match(/^\/job-hunter\/([^/]+)\/applied$/);
      if (req.method === "POST" && huntApplied?.[1]) {
        try {
          sendJson(200, markHuntJobApplied(decodeURIComponent(huntApplied[1])));
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      const huntTrack = url.pathname.match(/^\/job-hunter\/([^/]+)\/track$/);
      if (req.method === "POST" && huntTrack?.[1]) {
        try {
          sendJson(200, saveHuntJobForTracking(decodeURIComponent(huntTrack[1])));
        } catch (error) {
          sendTrackerError(error);
        }
        return;
      }
      if (req.method === "GET" && url.pathname === "/profile") {
        sendJson(200, { profile: loadProfile(config) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/profile") {
        const body = await readJsonBody<UserProfile>(req);
        sendJson(200, { profile: saveProfile(config, body) });
        return;
      }
      const jobDoc = url.pathname.match(/^\/jobs\/([^/]+)\/(cover-letter|resume)$/);
      if (req.method === "POST" && jobDoc?.[1] && jobDoc[2]) {
        const job = getJob(decodeURIComponent(jobDoc[1]));
        if (!job) {
          sendJson(404, { error: "job_not_found" });
          return;
        }
        const docType = jobDoc[2] === "cover-letter" ? "cover_letter" : "resume";
        const content = await draftJobDocument(config, job, loadProfile(config), docType);
        const id = saveJobDocument(job.id, docType, content);
        recordJobDocumentActivity(job.id, docType);
        sendJson(200, { id, content, documents: listJobDocuments(job.id) });
        return;
      }
      if (req.method === "POST" && url.pathname === "/jobs/apply") {
        const body = await readJsonBody<{ url: string; jobId?: string }>(req);
        const preview = await previewAndFillForm(config, body.url, loadProfile(config));
        if (body.jobId) {
          recordApplicationPrepared(body.jobId);
        }
        const approvalId = createApproval("submit_application", body.jobId ?? preview.url, {
          url: preview.url,
          filled: preview.filled,
          screenshotPath: preview.screenshotPath
        });
        await requestApprovalNotice(approvalId);
        safeEmitAutomationEvent({
          eventType: "jobs.application.approval_requested",
          category: "jobs",
          title: "Application approval requested",
          description: "Form preview is waiting for your approval. Submit is still blocked.",
          status: "succeeded",
          sourceModule: "local-api",
          relatedId: approvalId,
          dedupeKey: `jobs.application.approval_requested:${approvalId}`,
          metadata: { jobId: body.jobId ?? null, filled: preview.filled }
        });
        sendJson(200, { preview, approvalId });
        return;
      }
      if (req.method === "POST" && url.pathname === "/productivity/run") {
        sendJson(200, await runProductivityCycle(config));
        return;
      }
      if (req.method === "POST" && url.pathname === "/command") {
        try {
          const body = await readJsonBody<unknown>(req);
          sendJson(200, await handleUserCommand(config, body));
        } catch (error) {
          const mapped = commandErrorResponse(error);
          sendJson(mapped.status, mapped.body);
        }
        return;
      }
      if (req.method === "GET" && url.pathname === "/commands/history") {
        try {
          const limit = Number(url.searchParams.get("limit") ?? "30");
          sendJson(200, { commands: getCommandHistoryList(Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 30) });
        } catch (error) {
          const mapped = commandErrorResponse(error);
          sendJson(mapped.status, mapped.body);
        }
        return;
      }
      if (req.method === "GET" && url.pathname === "/activity/stream") {
        attachActivityStream(req, res);
        return;
      }
      if (req.method === "GET" && url.pathname === "/activity") {
        const query: Record<string, string> = {};
        for (const key of ["category", "status", "type", "limit", "offset"] as const) {
          const value = url.searchParams.get(key);
          if (value) query[key] = value;
        }
        const parsed = activityQuerySchema.safeParse(query);
        if (!parsed.success) {
          sendJson(400, { error: "Invalid activity query. Use category, status, type, limit 1-100, and offset >= 0." });
          return;
        }
        const listed = listActivityEvents({
          ...(parsed.data.category ? { category: parsed.data.category } : {}),
          ...(parsed.data.status ? { status: parsed.data.status } : {}),
          ...(parsed.data.type ? { eventType: parsed.data.type } : {}),
          limit: parsed.data.limit,
          offset: parsed.data.offset
        });
        sendJson(200, {
          events: listed.events.map(publicActivityEvent),
          total: listed.total,
          limit: parsed.data.limit,
          offset: parsed.data.offset
        });
        return;
      }
      const activityMatch = url.pathname.match(/^\/activity\/([^/]+)$/);
      if (req.method === "GET" && activityMatch?.[1]) {
        const id = decodeURIComponent(activityMatch[1]);
        if (!/^[0-9a-f-]{36}$/i.test(id)) {
          sendJson(400, { error: "Activity id must be a UUID." });
          return;
        }
        const event = getActivityEvent(id);
        if (!event) {
          sendJson(404, { error: "Activity event not found." });
          return;
        }
        sendJson(200, { event: { ...publicActivityEvent(event), execution: event.execution } });
        return;
      }

      if (req.method === "GET" && url.pathname === "/growth") {
        sendJson(200, getGrowthSnapshot(config));
        return;
      }
      if (req.method === "PATCH" && url.pathname === "/growth/settings") {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z
            .object({
              dsaDifficulty: z.enum(["easy", "medium", "hard"]).optional(),
              systemDesignDifficulty: z.enum(["easy", "medium", "hard"]).optional()
            })
            .strict()
            .safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Invalid Growth settings." });
            return;
          }
          sendJson(
            200,
            updateGrowthSettings(config, {
              ...(parsed.data.dsaDifficulty ? { dsaDifficulty: parsed.data.dsaDifficulty } : {}),
              ...(parsed.data.systemDesignDifficulty ? { systemDesignDifficulty: parsed.data.systemDesignDifficulty } : {})
            })
          );
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Could not save Growth settings." });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/growth/complete") {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z
            .object({
              track: z.enum(["dsa", "system_design"]),
              notes: z.string().max(4000).optional()
            })
            .strict()
            .safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Invalid Growth completion." });
            return;
          }
          sendJson(
            200,
            parsed.data.notes === undefined
              ? completeGrowthTrack(config, parsed.data.track)
              : completeGrowthTrack(config, parsed.data.track, parsed.data.notes)
          );
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Could not complete Growth item." });
        }
        return;
      }
      if (req.method === "POST" && url.pathname === "/growth/notes") {
        try {
          const raw = await readJsonBody<unknown>(req);
          const parsed = z
            .object({
              track: z.enum(["dsa", "system_design"]),
              notes: z.string().max(4000)
            })
            .strict()
            .safeParse(raw ?? {});
          if (!parsed.success) {
            sendJson(400, { error: "Invalid Growth notes." });
            return;
          }
          sendJson(200, saveGrowthNotes(config, parsed.data.track, parsed.data.notes));
        } catch (error) {
          sendJson(400, { error: error instanceof Error ? error.message : "Could not save Growth notes." });
        }
        return;
      }

      sendJson(404, { error: "not_found" });
    } catch (error) {
      getLogger().error({ err: error }, "Local API error");
      sendJson(500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  server.on("close", () => {
    closeActivityStreams();
  });
  server.listen(config.localApi.port, config.localApi.bindHost, () => {
    getLogger().info(`Dashboard: http://127.0.0.1:${config.localApi.port}`);
    getLogger().info(`Local API listening on http://${config.localApi.bindHost}:${config.localApi.port}`);
    if (config.localApi.lanAccess) {
      getLogger().info("Dashboard PIN is required. Phone access uses the HTTPS tunnel.");
    }
  });
  return server;
}
