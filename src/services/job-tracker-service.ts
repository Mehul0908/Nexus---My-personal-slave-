import type { AppConfig } from "../config/index.js";
import { GroqClient } from "../integrations/groq/client.js";
import { createMailboxClient, isMailboxReady } from "../integrations/gmail/factory.js";
import { generateFollowupDraft } from "../ai/followup-drafter.js";
import { createDraft, getEmail, getKv, hasNotificationRelatedId, listRecentEmails, setKv, upsertEmail } from "../database/repositories.js";
import { createReminder, getJob, listReminders, listUpcomingEvents, upsertCalendarEvent, type JobRecord } from "../database/productivity-repo.js";
import {
  addJobActivity,
  deleteTrackerJob,
  findDuplicateJob,
  getSuggestion,
  hasJobActivity,
  insertSuggestion,
  insertTrackerJob,
  isJobStatus,
  isTrackedJob,
  JOB_STATUSES,
  listJobActivity,
  listRecentJobActivity,
  listSuggestions,
  listTrackerJobs,
  updateSuggestionStatus,
  updateTrackerJob,
  type JobStatus
} from "../database/job-tracker-repo.js";
import { classifyRecruitmentEmail, isHighConfidenceMatch, matchEmailToJobs } from "./job-tracker-detect.js";
import { requestSendApproval } from "./approval-service.js";
import { notifyUser } from "../notifications/notifier.js";
import { formatLocalTime } from "../notifications/copy.js";
import { runGmailPoll } from "../workflows/gmail-poll.js";
import { AppError } from "../utils/errors.js";
import { getLogger } from "../utils/logger.js";
import { safeEmitAutomationEvent } from "./event-service.js";
import { isPaused } from "./runtime-status.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";

const SYNC_LOCK = "job_tracker_sync_lock";
const SYNC_LOCK_MS = 10 * 60 * 1000;
const HIGH_CONFIDENCE = 0.85;

export interface TrackerJobInput {
  title: string;
  company?: string | null | undefined;
  url?: string | null | undefined;
  description?: string | null | undefined;
  sourceEmailId?: string | null | undefined;
  status?: JobStatus | undefined;
  deadlineAt?: string | null | undefined;
  location?: string | null | undefined;
  workMode?: string | null | undefined;
  salaryRange?: string | null | undefined;
  source?: string | null | undefined;
  appliedAt?: string | null | undefined;
  priority?: string | undefined;
  resumeVersion?: string | null | undefined;
  coverLetter?: string | null | undefined;
  recruiterName?: string | null | undefined;
  recruiterEmail?: string | null | undefined;
  notes?: string | null | undefined;
  nextAction?: string | null | undefined;
  nextActionAt?: string | null | undefined;
}

export type TrackerJobPatch = {
  [K in keyof TrackerJobInput]?: TrackerJobInput[K] | undefined;
};

function acquireSyncLock(): boolean {
  const raw = getKv(SYNC_LOCK);
  const started = raw == null || raw === "0" ? 0 : Number(raw);
  if (started && Date.now() - started < SYNC_LOCK_MS) {
    return false;
  }
  setKv(SYNC_LOCK, String(Date.now()));
  return true;
}

export function importDiscoveredJobs(): number {
  let imported = 0;
  for (const job of listTrackerJobs(1000)) {
    if (!hasJobActivity(job.id, "discovered")) {
      addJobActivity({
        jobId: job.id,
        activityType: "discovered",
        title: "Job discovered",
        details: job.title,
        sourceType: job.sourceEmailId ? "email" : "manual",
        sourceId: job.sourceEmailId
      });
      imported += 1;
    }
    if (!hasJobActivity(job.id, "saved")) {
      addJobActivity({
        jobId: job.id,
        activityType: "saved",
        title: "Job saved",
        details: job.title,
        sourceType: "system",
        sourceId: job.id
      });
    }
    if (job.status === "new") {
      updateTrackerJob(job.id, { status: "SAVED" });
    }
  }
  return imported;
}

export function listJobTracker(query: { q?: string; status?: string; priority?: string } = {}) {
  importDiscoveredJobs();
  const needle = query.q?.trim().toLowerCase() ?? "";
  const tracked = listTrackerJobs(500).filter((job) => isTrackedJob(job));
  const jobs = tracked.filter((job) => {
    if (query.status && query.status !== "all" && job.status !== query.status) return false;
    if (query.priority && query.priority !== "all" && job.priority !== query.priority) return false;
    if (!needle) return true;
    return [job.title, job.company, job.location, job.source, job.notes, job.recruiterName]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });
  return {
    jobs,
    stats: trackerStats(tracked),
    suggestions: listSuggestions("pending")
      .filter((item) => {
        const job = getJob(item.jobId);
        return Boolean(job && isTrackedJob(job));
      })
      .map((item) => {
        const job = getJob(item.jobId);
        return {
          ...item,
          jobTitle: job?.title ?? "Job",
          company: job?.company ?? null
        };
      }),
    recentActivity: listRecentJobActivity(20),
    statuses: JOB_STATUSES
  };
}

export function getJobTrackerDetails(id: string) {
  const job = requireJob(id);
  return {
    job,
    activity: listJobActivity(id),
    suggestions: listSuggestions("pending").filter((item) => item.jobId === id)
  };
}

export function createTrackerJob(input: TrackerJobInput): JobRecord {
  const duplicate = findDuplicateJob({
    title: input.title,
    company: input.company ?? null,
    url: input.url ?? null,
    sourceEmailId: input.sourceEmailId ?? null
  });
  if (duplicate) {
    throw new AppError("A matching job already exists.", { code: "DUPLICATE", details: { id: duplicate.id } });
  }
  const job = insertTrackerJob({
    title: sanitizeUntrustedText(input.title, 200),
    company: input.company ? sanitizeUntrustedText(input.company, 200) : null,
    url: input.url ?? null,
    description: input.description ? sanitizeUntrustedText(input.description, 8000) : null,
    sourceEmailId: input.sourceEmailId ?? null,
    status: input.status ?? "SAVED",
    deadlineAt: input.deadlineAt ?? null,
    location: input.location ?? null,
    workMode: input.workMode ?? null,
    salaryRange: input.salaryRange ?? null,
    source: input.source ?? "manual",
    appliedAt: input.appliedAt ?? null,
    priority: input.priority ?? "medium",
    resumeVersion: input.resumeVersion ?? null,
    coverLetter: input.coverLetter ?? null,
    recruiterName: input.recruiterName ?? null,
    recruiterEmail: input.recruiterEmail ?? null,
    notes: input.notes ?? null,
    nextAction: input.nextAction ?? null,
    nextActionAt: input.nextActionAt ?? null
  });
  addJobActivity({ jobId: job.id, activityType: "saved", title: "Job saved", details: job.title, sourceType: "manual" });
  safeEmitAutomationEvent({
    eventType: "jobs.tracker.saved",
    category: "jobs",
    title: "Job saved to tracker",
    description: job.title.slice(0, 160),
    status: "succeeded",
    sourceModule: "job-tracker",
    relatedId: job.id
  });
  if (job.deadlineAt) {
    ensureDeadlineReminder(job);
  }
  return job;
}

export function updateJobTracker(id: string, input: TrackerJobPatch): JobRecord {
  const current = requireJob(id);
  if (input.title || input.company || input.url) {
    const duplicate = findDuplicateJob({
      title: input.title ?? current.title,
      company: input.company !== undefined ? input.company : current.company,
      url: input.url !== undefined ? input.url : current.url,
      excludeId: id
    });
    if (duplicate) {
      throw new AppError("A matching job already exists.", { code: "DUPLICATE", details: { id: duplicate.id } });
    }
  }
  const updated = updateTrackerJob(id, {
    ...(input.title !== undefined ? { title: sanitizeUntrustedText(input.title, 200) } : {}),
    ...(input.company !== undefined ? { company: input.company } : {}),
    ...(input.url !== undefined ? { url: input.url } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.deadlineAt !== undefined ? { deadlineAt: input.deadlineAt } : {}),
    ...(input.location !== undefined ? { location: input.location } : {}),
    ...(input.workMode !== undefined ? { workMode: input.workMode } : {}),
    ...(input.salaryRange !== undefined ? { salaryRange: input.salaryRange } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    ...(input.appliedAt !== undefined ? { appliedAt: input.appliedAt } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
    ...(input.resumeVersion !== undefined ? { resumeVersion: input.resumeVersion } : {}),
    ...(input.coverLetter !== undefined ? { coverLetter: input.coverLetter } : {}),
    ...(input.recruiterName !== undefined ? { recruiterName: input.recruiterName } : {}),
    ...(input.recruiterEmail !== undefined ? { recruiterEmail: input.recruiterEmail } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.nextAction !== undefined ? { nextAction: input.nextAction } : {}),
    ...(input.nextActionAt !== undefined ? { nextActionAt: input.nextActionAt } : {})
  });
  if (updated.deadlineAt && updated.deadlineAt !== current.deadlineAt) {
    ensureDeadlineReminder(updated);
  }
  if (updated.nextAction && updated.nextActionAt) {
    ensureNextActionReminder(updated);
  }
  return updated;
}

export function changeJobStatus(id: string, status: string, source: "manual" | "email" | "system" = "manual"): JobRecord {
  if (!isJobStatus(status)) {
    throw new AppError("Invalid job status.", { code: "VALIDATION_ERROR" });
  }
  const current = requireJob(id);
  if (current.status === status) {
    return current;
  }
  const appliedAt = status === "APPLIED" && !current.appliedAt ? new Date().toISOString() : current.appliedAt;
  const updated = updateTrackerJob(id, { status, appliedAt });
  addJobActivity({
    jobId: id,
    activityType: source === "manual" ? "status_manually_changed" : (eventActivityType(status) ?? "status_manually_changed"),
    title: source === "manual" ? "Status manually changed" : `Status updated to ${status}`,
    details: `${current.status} → ${status}`,
    sourceType: source,
    sourceId: id
  });
  safeEmitAutomationEvent({
    eventType: "jobs.tracker.status_changed",
    category: "jobs",
    title: "Job status changed",
    description: `${updated.title}: ${current.status} → ${status}`.slice(0, 160),
    status: "succeeded",
    sourceModule: "job-tracker",
    relatedId: id,
    metadata: { from: current.status, to: status, source }
  });
  return updated;
}

export function addJobNote(id: string, note: string): JobRecord {
  const job = requireJob(id);
  const cleaned = sanitizeUntrustedText(note, 2000);
  const notes = job.notes ? `${job.notes}\n${cleaned}` : cleaned;
  const updated = updateTrackerJob(id, { notes });
  addJobActivity({
    jobId: id,
    activityType: "note",
    title: "Note added",
    details: cleaned,
    sourceType: "manual"
  });
  return updated;
}

export function removeTrackerJob(id: string): void {
  requireJob(id);
  deleteTrackerJob(id);
}

export function recordJobDocumentActivity(jobId: string, docType: "cover_letter" | "resume"): void {
  const job = getJob(jobId);
  if (!job) return;
  addJobActivity({
    jobId,
    activityType: docType === "cover_letter" ? "cover_letter_generated" : "resume_generated",
    title: docType === "cover_letter" ? "Cover letter generated" : "Resume generated",
    details: job.title,
    sourceType: "jobs-documents",
    sourceId: jobId
  });
  if (job.status === "SAVED") {
    changeJobStatus(jobId, "PREPARING", "system");
  }
}

export function recordApplicationPrepared(jobId: string): void {
  const job = getJob(jobId);
  if (!job) return;
  addJobActivity({
    jobId,
    activityType: "application_prepared",
    title: "Application prepared",
    details: "Form preview created. Submit still requires approval.",
    sourceType: "jobs-apply",
    sourceId: jobId
  });
  if (job.status === "SAVED" || job.status === "PREPARING") {
    if (job.status !== "PREPARING") {
      changeJobStatus(jobId, "PREPARING", "system");
    }
  }
}

export function markJobAppliedAfterConfirmedSubmit(jobId: string, submitted: boolean): void {
  if (!submitted) return;
  const job = getJob(jobId);
  if (!job) return;
  addJobActivity({
    jobId,
    activityType: "application_submitted",
    title: "Application submitted",
    details: "Submit completed after approval.",
    sourceType: "approval",
    sourceId: jobId
  });
  if (!["OFFER", "REJECTED", "WITHDRAWN"].includes(job.status)) {
    changeJobStatus(jobId, "APPLIED", "system");
  }
}

export function getJobTrackerAnalytics() {
  const jobs = listTrackerJobs(1000).filter((job) => isTrackedJob(job));
  const applied = jobs.filter((job) => hasReached(job, ["APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED", "GHOSTED"]));
  const interviewed = jobs.filter((job) => hasReached(job, ["INTERVIEW", "OFFER"]));
  const offered = jobs.filter((job) => job.status === "OFFER" || hasJobActivity(job.id, "offer_received"));
  const responded = applied.filter((job) =>
    listJobActivity(job.id, 50).some((item) =>
      ["assessment_received", "interview_scheduled", "offer_received", "rejection_received", "recruiter_communication"].includes(item.activityType)
    )
  );
  const responseTimes = applied
    .map((job) => firstResponseMs(job))
    .filter((value): value is number => value != null);
  const byMonth: Record<string, number> = {};
  for (const job of applied) {
    const stamp = job.appliedAt ?? job.discoveredAt;
    if (!stamp) continue;
    const month = stamp.slice(0, 7);
    byMonth[month] = (byMonth[month] ?? 0) + 1;
  }
  const bySource: Record<string, number> = {};
  for (const job of jobs) {
    const source = job.source || "unknown";
    bySource[source] = (bySource[source] ?? 0) + 1;
  }
  return {
    total: jobs.length,
    applied: applied.length,
    interviews: interviewed.length,
    offers: offered.length,
    applicationToInterview: ratio(interviewed.length, applied.length),
    interviewToOffer: ratio(offered.length, interviewed.length),
    responseRate: ratio(responded.length, applied.length),
    averageResponseTimeMs: responseTimes.length ? Math.round(responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length) : null,
    applicationsByMonth: byMonth,
    applicationsBySource: bySource,
    missing: {
      applicationToInterview: applied.length === 0,
      interviewToOffer: interviewed.length === 0,
      responseRate: applied.length === 0,
      averageResponseTime: responseTimes.length === 0
    }
  };
}

export async function syncJobTracker(config: AppConfig, options: { pollGmail?: boolean } = {}): Promise<{
  imported: number;
  suggestions: number;
  autoUpdated: number;
  skipped: boolean;
}> {
  if (!acquireSyncLock()) {
    return { imported: 0, suggestions: 0, autoUpdated: 0, skipped: true };
  }
  try {
    if (options.pollGmail && isMailboxReady(config)) {
      try {
        await runGmailPoll(config);
      } catch (error) {
        getLogger().warn({ err: error }, "Job tracker Gmail poll failed; matching stored mail only");
      }
    }
    const imported = importDiscoveredJobs();
    const result = scanStoredRecruitmentEmails();
    await notifyUpcomingTrackerItems(config);
    return { imported, suggestions: result.suggestions, autoUpdated: result.autoUpdated, skipped: false };
  } finally {
    setKv(SYNC_LOCK, "0");
  }
}

export function scanStoredRecruitmentEmails(): { suggestions: number; autoUpdated: number } {
  const jobs = listTrackerJobs(1000);
  const emails = listRecentEmails(200);
  let suggestions = 0;
  let autoUpdated = 0;

  for (const email of emails) {
    const detection = classifyRecruitmentEmail(email);
    if (!detection) continue;
    const matches = matchEmailToJobs(email, jobs);
    if (matches.length === 0) continue;
    const high = isHighConfidenceMatch(matches);
    const target = matches[0];
    if (!target) continue;

    if (hasJobActivity(target.job.id, eventActivityType(detection.suggestedStatus ?? "recruiter"), email.gmailId)) {
      continue;
    }

    if (high && detection.suggestedStatus && target.confidence >= HIGH_CONFIDENCE) {
      applyDetectedEvent(target.job.id, detection.suggestedStatus, detection.eventType, email.gmailId, detection.extractedAt, detection.reason);
      autoUpdated += 1;
      continue;
    }

    const suggestion = insertSuggestion({
      jobId: target.job.id,
      emailId: email.gmailId,
      eventType: detection.eventType,
      suggestedStatus: detection.suggestedStatus ?? target.job.status,
      confidence: Math.min(target.confidence, high ? target.confidence : Math.min(target.confidence, 0.79)),
      reason: `${detection.reason} Match: ${target.reasons.join(", ") || "partial"}.`,
      extractedAt: detection.extractedAt
    });
    if (suggestion?.status === "pending") {
      suggestions += 1;
    }
  }

  for (const job of jobs) {
    if (job.status !== "APPLIED" || !job.appliedAt) continue;
    const age = Date.now() - new Date(job.appliedAt).getTime();
    if (age < 21 * 24 * 60 * 60 * 1000) continue;
    const later = listJobActivity(job.id, 20).some((item) =>
      ["assessment_received", "interview_scheduled", "offer_received", "rejection_received", "recruiter_communication"].includes(item.activityType)
    );
    if (later) continue;
    const suggestion = insertSuggestion({
      jobId: job.id,
      emailId: `ghosted:${job.id}`,
      eventType: "ghosted",
      suggestedStatus: "GHOSTED",
      confidence: 0.55,
      reason: "No recruiter response was recorded for 21 days after applying.",
      extractedAt: null
    });
    if (suggestion?.status === "pending") suggestions += 1;
  }

  return { suggestions, autoUpdated };
}

export function confirmJobSuggestion(id: string): JobRecord {
  const suggestion = getSuggestion(id);
  if (!suggestion || suggestion.status !== "pending") {
    throw new AppError("Suggestion not found.", { code: "NOT_FOUND" });
  }
  const job = requireJob(suggestion.jobId);
  if (isJobStatus(suggestion.suggestedStatus) && suggestion.suggestedStatus !== job.status) {
    changeJobStatus(job.id, suggestion.suggestedStatus, "email");
  }
  applyDetectedEvent(
    job.id,
    isJobStatus(suggestion.suggestedStatus) ? suggestion.suggestedStatus : job.status,
    suggestion.eventType,
    suggestion.emailId,
    suggestion.extractedAt,
    suggestion.reason,
    false
  );
  updateSuggestionStatus(id, "confirmed");
  return requireJob(job.id);
}

export function dismissJobSuggestion(id: string) {
  const suggestion = getSuggestion(id);
  if (!suggestion) {
    throw new AppError("Suggestion not found.", { code: "NOT_FOUND" });
  }
  return updateSuggestionStatus(id, "dismissed");
}

export async function draftJobFollowup(config: AppConfig, jobId: string) {
  const job = requireJob(jobId);
  const toAddress = job.recruiterEmail;
  if (!toAddress) {
    throw new AppError("Add a recruiter email before creating a follow-up draft.", { code: "VALIDATION_ERROR" });
  }
  const groq = new GroqClient(config);
  const draft = await generateFollowupDraft(groq, {
    toAddress,
    subject: `${job.title}${job.company ? ` at ${job.company}` : ""}`,
    sentAt: job.appliedAt ?? job.discoveredAt ?? new Date().toISOString(),
    body: job.notes || job.description || `Following up on the ${job.title} application.`,
    stage: 1
  });
  const anchorId = `job-followup:${job.id}`;
  if (!getEmail(anchorId)) {
    upsertEmail({
      gmailId: anchorId,
      threadId: anchorId,
      sender: "me",
      senderEmail: toAddress,
      subject: draft.subject,
      receivedAt: new Date().toISOString(),
      snippet: draft.body.slice(0, 180),
      bodyText: draft.body,
      category: "work",
      importanceScore: 50,
      summary: draft.body.slice(0, 180),
      requiresResponse: false,
      classifiedBy: "job-tracker"
    });
    const { getDatabase } = await import("../database/db.js");
    getDatabase().prepare("UPDATE emails SET mailbox = 'sent' WHERE gmail_id = ?").run(anchorId);
  }
  let gmailDraftId: string | null = null;
  try {
    gmailDraftId = await createMailboxClient(config).createDraft({
      to: toAddress,
      subject: draft.subject,
      body: draft.body
    });
  } catch (error) {
    getLogger().warn({ err: error, jobId }, "Could not create Gmail job follow-up draft; local draft saved");
  }
  const draftId = createDraft({
    gmailId: anchorId,
    threadId: anchorId,
    toAddress,
    subject: draft.subject,
    body: draft.body,
    gmailDraftId
  });
  const approvalId = requestSendApproval(draftId, { to: toAddress, subject: draft.subject, gmailDraftId, draftId });
  addJobActivity({
    jobId,
    activityType: "followup_drafted",
    title: "Follow-up draft created",
    details: "Draft saved. Sending still requires approval.",
    sourceType: "followup",
    sourceId: draftId
  });
  return { draftId, approvalId, draft, sent: false };
}

export async function maybeSyncJobTracker(config: AppConfig): Promise<void> {
  if (isPaused()) return;
  try {
    await syncJobTracker(config, { pollGmail: false });
  } catch (error) {
    getLogger().warn({ err: error }, "Scheduled job tracker sync failed");
  }
}

function applyDetectedEvent(
  jobId: string,
  status: string,
  eventType: string,
  emailId: string | null,
  extractedAt: string | null,
  reason: string,
  changeStatus = true
): void {
  const job = requireJob(jobId);
  const activityType = eventActivityType(status === job.status && eventType === "recruiter" ? "recruiter" : status);
  if (!hasJobActivity(jobId, activityType, emailId ?? undefined)) {
    addJobActivity({
      jobId,
      activityType: eventType === "recruiter" ? "recruiter_communication" : (activityType ?? "recruiter_communication"),
      title: activityTitle(eventType),
      details: reason,
      sourceType: "email",
      sourceId: emailId
    });
  }
  if (changeStatus && isJobStatus(status) && job.status !== status) {
    changeJobStatus(jobId, status, "email");
  }
  if (extractedAt && (eventType === "interview" || eventType === "assessment")) {
    upsertCalendarEvent({
      id: `job:${jobId}:${eventType}:${extractedAt}`,
      title: `${eventType === "interview" ? "Interview" : "Assessment"}: ${job.title}`,
      startsAt: extractedAt,
      endsAt: null,
      source: "job-tracker",
      location: job.location,
      notes: reason,
      relatedId: jobId
    });
    createReminder({
      title: `${eventType === "interview" ? "Interview" : "Assessment"}: ${job.title}`,
      notes: reason,
      dueAt: extractedAt,
      relatedId: `job:${jobId}:${eventType}`
    });
  }
}

async function notifyUpcomingTrackerItems(config: AppConfig): Promise<void> {
  const soon = Date.now() + 48 * 60 * 60 * 1000;
  for (const job of listTrackerJobs(500)) {
    if (job.nextActionAt && new Date(job.nextActionAt).getTime() <= soon) {
      const relatedId = `job-next:${job.id}:${job.nextActionAt}`;
      if (!hasNotificationRelatedId(relatedId)) {
        await notifyUser(
          config,
          `Job follow-up: ${job.title}`.slice(0, 80),
          `${job.nextAction ?? "Follow up"} · due ${formatLocalTime(job.nextActionAt, config.timezone)}. Open Job Tracker.`,
          relatedId
        );
      }
    }
    if (job.deadlineAt && new Date(job.deadlineAt).getTime() <= soon && !["REJECTED", "WITHDRAWN", "OFFER"].includes(job.status)) {
      const relatedId = `job-deadline:${job.id}:${job.deadlineAt}`;
      if (!hasNotificationRelatedId(relatedId)) {
        await notifyUser(config, `Job deadline: ${job.title}`.slice(0, 80), `Deadline ${formatLocalTime(job.deadlineAt, config.timezone)}. Open Job Tracker.`, relatedId);
      }
    }
  }
  for (const event of listUpcomingEvents(50)) {
    if (event.source !== "job-tracker" || !event.relatedId) continue;
    if (new Date(event.startsAt).getTime() > soon) continue;
    const relatedId = `job-interview:${event.id}`;
    if (hasNotificationRelatedId(relatedId)) continue;
    await notifyUser(
      config,
      `${event.title.startsWith("Assessment") ? "Upcoming assessment" : "Upcoming interview"}: ${event.title}`.slice(0, 80),
      `${formatLocalTime(event.startsAt, config.timezone)}. Open Calendar.`,
      relatedId
    );
  }
}

function ensureDeadlineReminder(job: JobRecord): void {
  if (!job.deadlineAt) return;
  const relatedId = `job-deadline:${job.id}`;
  if (listReminders().some((item) => item.relatedId === relatedId)) return;
  createReminder({
    title: `Deadline: ${job.title}`,
    notes: job.company ?? "",
    dueAt: job.deadlineAt,
    relatedId
  });
}

function ensureNextActionReminder(job: JobRecord): void {
  if (!job.nextActionAt || !job.nextAction) return;
  const relatedId = `job-next:${job.id}:${job.nextActionAt}`;
  if (listReminders().some((item) => item.relatedId === relatedId)) return;
  createReminder({
    title: job.nextAction,
    notes: job.title,
    dueAt: job.nextActionAt,
    relatedId
  });
}

function trackerStats(jobs: JobRecord[]) {
  const now = Date.now();
  return {
    total: jobs.length,
    inProgress: jobs.filter((job) => ["SAVED", "PREPARING", "APPLIED", "ASSESSMENT", "INTERVIEW"].includes(job.status)).length,
    interviews: jobs.filter((job) => job.status === "INTERVIEW").length,
    offers: jobs.filter((job) => job.status === "OFFER").length,
    rejections: jobs.filter((job) => job.status === "REJECTED").length,
    upcomingDeadlines: jobs.filter((job) => job.deadlineAt && new Date(job.deadlineAt).getTime() >= now).length
  };
}

function requireJob(id: string): JobRecord {
  const job = getJob(id);
  if (!job) {
    throw new AppError("Job not found.", { code: "NOT_FOUND" });
  }
  return job;
}

function hasReached(job: JobRecord, statuses: string[]): boolean {
  return statuses.includes(job.status) || statuses.some((status) => {
    const activityType = eventActivityType(status);
    return Boolean(activityType && hasJobActivity(job.id, activityType));
  });
}

function firstResponseMs(job: JobRecord): number | null {
  if (!job.appliedAt) return null;
  const applied = new Date(job.appliedAt).getTime();
  const response = listJobActivity(job.id, 50)
    .filter((item) =>
      ["assessment_received", "interview_scheduled", "offer_received", "rejection_received", "recruiter_communication"].includes(item.activityType)
    )
    .map((item) => new Date(item.createdAt).getTime())
    .filter((value) => value >= applied)
    .sort((a, b) => a - b)[0];
  return response == null ? null : response - applied;
}

function ratio(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Number((numerator / denominator).toFixed(3));
}

function eventActivityType(status: string): string | null {
  switch (status) {
    case "APPLIED":
      return "application_submitted";
    case "ASSESSMENT":
      return "assessment_received";
    case "INTERVIEW":
      return "interview_scheduled";
    case "OFFER":
      return "offer_received";
    case "REJECTED":
      return "rejection_received";
    case "recruiter":
      return "recruiter_communication";
    default:
      return null;
  }
}

function activityTitle(eventType: string): string {
  switch (eventType) {
    case "application_confirmation":
      return "Application submitted";
    case "assessment":
      return "Assessment received";
    case "interview":
      return "Interview scheduled";
    case "offer":
      return "Offer received";
    case "rejection":
      return "Rejection received";
    default:
      return "Recruiter communication";
  }
}
