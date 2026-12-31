import type { AppConfig } from "../config/index.js";
import { GroqClient } from "../integrations/groq/client.js";
import { BRIEFING_AI_JSON_SCHEMA, briefingAiSchema, type BriefingAiResult, type BriefingLink } from "../ai/briefing-schemas.js";
import {
  getBriefingAnalytics,
  getBriefingByDateType,
  getBriefingById,
  listBriefings,
  markBriefingNotified,
  recordBriefingRun,
  saveBriefing,
  type BriefingType,
  type DailyBriefingRecord
} from "../database/briefing-repo.js";
import { listReminders } from "../database/productivity-repo.js";
import { hasNotificationRelatedId } from "../database/repositories.js";
import { notifyUser } from "../notifications/notifier.js";
import { AppError, RateLimitError } from "../utils/errors.js";
import { getLogger } from "../utils/logger.js";
import {
  classifyErrorCategory,
  safeEmitAutomationEvent,
  safeFinishWorkflowExecution,
  safeStartWorkflowExecution
} from "./event-service.js";
import { collectBriefingSnapshot, compactSnapshotForAi, type BriefingSnapshot } from "./briefing-snapshot.js";
import { getBriefingSettings } from "./briefing-settings.js";
import { clockReached, parseClock, zonedDateKey, zonedHourMinute } from "./briefing-time.js";
import { isPaused } from "./runtime-status.js";

const BRIEFING_SYSTEM_PROMPT = `You write a concise daily briefing from real personal productivity records.
Rules:
- Use only the provided snapshot. Never invent emails, tasks, jobs, events, approvals, or deadlines.
- Every recommendation must copy recordType and recordId from the snapshot.
- If a section is empty, return an empty array for related recommendations.
- Keep overview under 80 words.
- Return only JSON matching the schema.`;

function linkKey(item: { recordType: string; recordId: string }): string {
  return `${item.recordType}:${item.recordId}`;
}

function keepRealLinks(items: BriefingLink[], snapshot: BriefingSnapshot): BriefingLink[] {
  return items.filter((item) => Boolean(snapshot.recordIndex[linkKey(item)]));
}

function fallbackRecommendations(snapshot: BriefingSnapshot, type: BriefingType): BriefingAiResult {
  const candidates: BriefingLink[] = [];
  const push = (item: { recordType: BriefingLink["recordType"]; recordId: string; title: string }, reason: string) => {
    if (candidates.length >= 12) return;
    candidates.push({ title: item.title, reason, recordType: item.recordType, recordId: item.recordId });
  };

  for (const item of snapshot.tasks.overdue) push(item, "This reminder is overdue.");
  for (const item of snapshot.email.urgent) push(item, "This email looks urgent.");
  for (const item of snapshot.email.needsReply) push(item, "This email still needs a reply.");
  for (const item of snapshot.email.dueFollowups) push(item, "This sent email is still waiting for a reply.");
  for (const item of snapshot.system.pendingApprovals) push(item, "This approval is waiting for your decision.");
  for (const item of snapshot.calendar.today) push(item, "This event is on today's calendar.");
  for (const item of snapshot.jobs.topMatches.slice(0, 2)) push(item, "This is one of the top resume-matched jobs.");
  for (const item of snapshot.tasks.approaching) push(item, "This reminder is approaching its due time.");

  const topPriorities = candidates.slice(0, 3);
  const overviewParts = [
    `${snapshot.email.needsReply.length} emails need replies`,
    `${snapshot.tasks.overdue.length} overdue reminders`,
    `${snapshot.system.pendingApprovals.length} pending approvals`,
    `${snapshot.calendar.today.length} events today`
  ];

  return {
    overview:
      type === "evening"
        ? `Evening recap for ${snapshot.date}: ${snapshot.email.processedToday} emails processed, ${snapshot.tasks.completedToday.length} reminders completed, ${snapshot.jobs.discoveredToday} jobs discovered.`
        : `Morning briefing for ${snapshot.date}: ${overviewParts.join(", ")}.`,
    topPriorities,
    attention: candidates.slice(0, 6),
    nextActions: candidates.slice(0, 5),
    deadlineRisks: [...snapshot.tasks.overdue, ...snapshot.tasks.approaching, ...snapshot.calendar.deadlines]
      .slice(0, 5)
      .map((item) => ({
        title: item.title,
        reason: "This deadline or due item is coming up or already late.",
        recordType: item.recordType,
        recordId: item.recordId
      })),
    followUps: [...snapshot.email.dueFollowups, ...snapshot.email.needsReply].slice(0, 4).map((item) => ({
      title: item.title,
      reason:
        item.recordType === "followup"
          ? "This sent email is still waiting for a reply."
          : "Follow up because this email still needs a reply.",
      recordType: item.recordType,
      recordId: item.recordId
    }))
  };
}

function sanitizeAiResult(result: BriefingAiResult, snapshot: BriefingSnapshot, type: BriefingType): BriefingAiResult {
  const cleaned: BriefingAiResult = {
    overview: result.overview,
    topPriorities: keepRealLinks(result.topPriorities, snapshot).slice(0, 3),
    attention: keepRealLinks(result.attention, snapshot),
    nextActions: keepRealLinks(result.nextActions, snapshot),
    deadlineRisks: keepRealLinks(result.deadlineRisks, snapshot),
    followUps: keepRealLinks(result.followUps, snapshot)
  };
  if (cleaned.topPriorities.length === 0) {
    return fallbackRecommendations(snapshot, type);
  }
  return cleaned;
}

function renderContent(snapshot: BriefingSnapshot, recommendations: BriefingAiResult, type: BriefingType): string {
  const lines = [
    `${type === "evening" ? "Evening recap" : "Morning briefing"} for ${snapshot.date} (${snapshot.timezone})`,
    recommendations.overview,
    "",
    "Top priorities:",
    ...(recommendations.topPriorities.length
      ? recommendations.topPriorities.map((item, index) => `${index + 1}. ${item.title} — ${item.reason}`)
      : ["- None from stored records"]),
    "",
    "Needs attention:",
    ...(recommendations.attention.length ? recommendations.attention.map((item) => `- ${item.title}`) : ["- None"])
  ];
  return lines.join("\n");
}

type BriefingAiFn = (
  config: AppConfig,
  snapshot: BriefingSnapshot,
  type: BriefingType
) => Promise<{ result: BriefingAiResult; source: "ai" | "fallback" }>;

let briefingAiImpl: BriefingAiFn | undefined;

export function setBriefingAiImplForTests(impl: BriefingAiFn | undefined): void {
  briefingAiImpl = impl;
}

async function generateWithAi(
  config: AppConfig,
  snapshot: BriefingSnapshot,
  type: BriefingType
): Promise<{ result: BriefingAiResult; source: "ai" | "fallback" }> {
  if (briefingAiImpl) {
    try {
      return await briefingAiImpl(config, snapshot, type);
    } catch (error) {
      getLogger().warn({ err: error }, "Briefing AI generation failed; using database fallback");
      return { result: fallbackRecommendations(snapshot, type), source: "fallback" };
    }
  }
  if (config.nodeEnv === "test" || !config.groq.apiKey) {
    return { result: fallbackRecommendations(snapshot, type), source: "fallback" };
  }
  try {
    const groq = new GroqClient(config);
    const ai = await groq.completeStructured({
      schemaName: "daily_briefing",
      jsonSchema: BRIEFING_AI_JSON_SCHEMA as unknown as Record<string, unknown>,
      zodSchema: briefingAiSchema,
      system: BRIEFING_SYSTEM_PROMPT,
      user: `BRIEFING_TYPE=${type}\nSNAPSHOT_BEGIN\n${JSON.stringify(compactSnapshotForAi(snapshot))}\nSNAPSHOT_END`,
      estimatedTokens: 1800
    });
    return { result: sanitizeAiResult(ai, snapshot, type), source: "ai" };
  } catch (error) {
    getLogger().warn({ err: error }, "Briefing AI generation failed; using database fallback");
    if (error instanceof RateLimitError) {
      getLogger().warn("Groq rate limit reached during briefing generation");
    }
    return { result: fallbackRecommendations(snapshot, type), source: "fallback" };
  }
}

function publicBriefing(record: DailyBriefingRecord) {
  const priorities = Array.isArray(record.priorities) ? record.priorities : [];
  const reminders = listReminders();
  const completed = priorities.filter((item) => {
    if (!item || typeof item !== "object") return false;
    const link = item as { recordType?: string; recordId?: string };
    if (link.recordType !== "reminder" || !link.recordId) return false;
    return reminders.some((reminder) => reminder.id === link.recordId && reminder.status === "done");
  }).length;

  return {
    id: record.id,
    briefingDate: record.briefingDate,
    briefingType: record.briefingType,
    structured: record.structured,
    priorities: record.priorities,
    recommendations: record.recommendations,
    content: record.content,
    generationSource: record.generationSource,
    durationMs: record.durationMs,
    generatedAt: record.generatedAt,
    notifiedAt: record.notifiedAt,
    prioritiesCompleted: completed
  };
}

export async function generateBriefing(
  config: AppConfig,
  options: { type?: BriefingType; force?: boolean; notify?: boolean; scheduled?: boolean } = {}
): Promise<ReturnType<typeof publicBriefing>> {
  const type = options.type ?? "morning";
  const date = zonedDateKey(config.timezone);
  const existing = getBriefingByDateType(date, type);
  if (existing && !options.force) {
    return publicBriefing(existing);
  }

  const started = Date.now();
  const execution = safeStartWorkflowExecution(type === "evening" ? "briefing.evening" : "briefing.morning", date);
  safeEmitAutomationEvent({
    eventType: type === "evening" ? "briefing.evening.started" : "briefing.morning.started",
    category: "productivity",
    title: type === "evening" ? "Evening recap started" : "Morning briefing started",
    description: `Generating ${type} briefing for ${date}.`,
    status: "started",
    sourceModule: "briefing-service",
    relatedId: date,
    ...(execution?.id ? { executionId: execution.id } : {})
  });

  try {
    const snapshot = collectBriefingSnapshot(config);
    const generated = await generateWithAi(config, snapshot, type);
    const durationMs = Date.now() - started;
    const stored = saveBriefing({
      briefingDate: date,
      briefingType: type,
      structured: snapshot,
      priorities: generated.result.topPriorities,
      recommendations: generated.result,
      content: renderContent(snapshot, generated.result, type),
      generationSource: generated.source,
      durationMs,
      replaceExisting: Boolean(options.force)
    });
    recordBriefingRun({ briefingDate: date, briefingType: type, status: "succeeded", durationMs });
    const workflow = safeFinishWorkflowExecution(execution?.id, "succeeded");
    safeEmitAutomationEvent({
      eventType: type === "evening" ? "briefing.evening.generated" : "briefing.generated",
      category: "productivity",
      title: type === "evening" ? "Evening recap generated" : "Briefing generated",
      description: `${type} briefing stored for ${date}.`,
      status: "succeeded",
      sourceModule: "briefing-service",
      relatedId: stored.id,
      metadata: { briefingType: type, source: generated.source, durationMs },
      ...(options.scheduled ? { dedupeKey: `briefing.generated:${type}:${date}` } : {}),
      ...(execution?.id ? { executionId: execution.id } : {}),
      ...(workflow?.durationMs != null ? { durationMs: workflow.durationMs } : {})
    });

    const settings = getBriefingSettings(config.timezone);
    const shouldNotify = options.notify ?? (type === "morning" && settings.notifyMorning);
    if (shouldNotify && type === "morning") {
      await notifyMorningBriefing(config, stored);
    }
    return publicBriefing(stored);
  } catch (error) {
    const durationMs = Date.now() - started;
    recordBriefingRun({
      briefingDate: date,
      briefingType: type,
      status: "failed",
      durationMs,
      errorText: error instanceof Error ? error.message : String(error)
    });
    safeFinishWorkflowExecution(execution?.id, "failed", { errorCategory: classifyErrorCategory(error) });
    safeEmitAutomationEvent({
      eventType: "briefing.failed",
      category: "productivity",
      title: "Briefing failed",
      description: error instanceof Error ? error.message : "Briefing generation failed.",
      status: "failed",
      sourceModule: "briefing-service",
      relatedId: date,
      errorCategory: classifyErrorCategory(error)
    });
    throw error;
  }
}

async function notifyMorningBriefing(config: AppConfig, briefing: DailyBriefingRecord): Promise<void> {
  const relatedId = `briefing:morning:${briefing.briefingDate}`;
  if (briefing.notifiedAt || hasNotificationRelatedId(relatedId)) {
    return;
  }
  await notifyUser(config, "Morning briefing ready", "Open Daily Briefing to read today's plan.", relatedId);
  markBriefingNotified(briefing.id);
}

export function readTodayBriefings(config: AppConfig) {
  const date = zonedDateKey(config.timezone);
  const morning = getBriefingByDateType(date, "morning");
  const evening = getBriefingByDateType(date, "evening");
  return {
    date,
    timezone: config.timezone,
    morning: morning ? publicBriefing(morning) : null,
    evening: evening ? publicBriefing(evening) : null,
    settings: getBriefingSettings(config.timezone),
    analytics: readBriefingAnalytics()
  };
}

export async function getTodayBriefing(config: AppConfig) {
  const current = readTodayBriefings(config);
  if (!current.morning) {
    await generateBriefing(config, { type: "morning", notify: false });
  }
  return readTodayBriefings(config);
}

export function getBriefingDetails(id: string) {
  const briefing = getBriefingById(id);
  if (!briefing) {
    throw new AppError("Briefing not found.", { code: "NOT_FOUND" });
  }
  return publicBriefing(briefing);
}

export function getBriefingHistory(limit = 30) {
  return listBriefings(limit).map(publicBriefing);
}

export function readBriefingAnalytics() {
  const base = getBriefingAnalytics();
  const latest = listBriefings(10);
  const prioritiesCompleted = latest.reduce((sum, item) => sum + publicBriefing(item).prioritiesCompleted, 0);
  return { ...base, prioritiesCompleted };
}

export async function maybeRunScheduledBriefings(config: AppConfig, now = new Date()): Promise<void> {
  if (isPaused()) return;
  const settings = getBriefingSettings(config.timezone);
  const clock = zonedHourMinute(config.timezone, now);
  const date = zonedDateKey(config.timezone, now);
  const morningAt = parseClock(settings.morningTime);
  const eveningAt = parseClock(settings.eveningTime);

  if (morningAt && clockReached(clock, morningAt) && !getBriefingByDateType(date, "morning")) {
    await generateBriefing(config, { type: "morning", scheduled: true, notify: settings.notifyMorning });
  }
  if (settings.eveningEnabled && eveningAt && clockReached(clock, eveningAt) && !getBriefingByDateType(date, "evening")) {
    await generateBriefing(config, { type: "evening", scheduled: true, notify: false });
  }
}

export function getMissedToday(config: AppConfig) {
  const snapshot = collectBriefingSnapshot(config);
  return {
    date: snapshot.date,
    overdueTasks: snapshot.tasks.overdue,
    unrepliedEmails: snapshot.email.needsReply,
    pendingApprovals: snapshot.system.pendingApprovals,
    missedEvents: snapshot.calendar.today.filter((event) => {
      const structured = snapshot.recordIndex[`event:${event.recordId}`];
      return Boolean(structured);
    })
  };
}

export function getApproachingDeadlines(config: AppConfig) {
  const snapshot = collectBriefingSnapshot(config);
  return {
    date: snapshot.date,
    overdue: snapshot.tasks.overdue,
    approachingTasks: snapshot.tasks.approaching,
    calendarDeadlines: snapshot.calendar.deadlines,
    interviews: snapshot.calendar.interviews
  };
}
