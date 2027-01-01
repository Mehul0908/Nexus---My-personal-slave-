import type { AppConfig } from "../config/index.js";
import { getKv, hasNotificationRelatedId, listEmailsByCategory, setKv } from "../database/repositories.js";
import { getJob, listJobs, upsertJob, type JobRecord } from "../database/productivity-repo.js";
import { insertTrackerJob, listTrackerJobs, updateTrackerJob } from "../database/job-tracker-repo.js";
import { changeJobStatus, getJobTrackerDetails, updateJobTracker } from "./job-tracker-service.js";
import { AppError } from "../utils/errors.js";
import { parseJobAlertEmail } from "../modules/jobs/alert-parser.js";
import { fetchPublicJobFeeds, locationLooksReachable, softwareish, type FeedJob } from "../modules/jobs/feeds.js";
import { scoreAgainstProfile } from "../modules/jobs/matcher.js";
import { loadProfile } from "./profile.js";
import { notifyUser } from "../notifications/notifier.js";
import { jobNotificationCopy } from "../notifications/copy.js";
import { isMailboxReady } from "../integrations/gmail/factory.js";
import { getLogger } from "../utils/logger.js";
import { isPaused, setActivity, setIdle } from "./runtime-status.js";
import {
  classifyErrorCategory,
  safeEmitAutomationEvent,
  safeFinishWorkflowExecution,
  safeStartWorkflowExecution
} from "./event-service.js";

const HUNT_LOCK = "job_hunt_lock";
const HUNT_LOCK_MS = 4 * 60 * 1000;
const LAST_HUNT_KEY = "job_hunt_last_run";

export interface HuntJob extends JobRecord {
  ageMinutes: number | null;
  applyUrl: string | null;
}

export interface JobHuntResult {
  scannedMail: number;
  extracted: number;
  created: number;
  updated: number;
  notified: number;
  jobs: HuntJob[];
}

function huntConfig(config: AppConfig) {
  return config.jobHunt;
}

function isFresh(iso: string | null | undefined, maxAgeHours: number): boolean {
  if (!iso) return true;
  const age = Date.now() - new Date(iso).getTime();
  return Number.isFinite(age) && age <= maxAgeHours * 60 * 60 * 1000;
}

function toHuntJob(job: JobRecord): HuntJob {
  const stamp = job.postedAt ?? job.discoveredAt ?? job.createdAt;
  const ageMinutes = stamp ? Math.max(0, Math.round((Date.now() - new Date(stamp).getTime()) / 60000)) : null;
  return { ...job, ageMinutes, applyUrl: job.url };
}

function saveHuntedJob(input: {
  id: string;
  title: string;
  company: string;
  url: string;
  description: string;
  location: string | null;
  source: string;
  sourceEmailId?: string | null;
  postedAt: string | null;
  workMode?: string | null;
  salaryRange?: string | null;
  score: number;
  scoreReasons: string[];
}): { job: JobRecord; created: boolean } {
  const duplicate = listTrackerJobs(1000).find((job) => job.url && input.url && job.url === input.url);
  const existing = getJob(input.id) ?? duplicate;
  if (existing) {
    updateTrackerJob(existing.id, {
      title: input.title,
      company: input.company,
      url: input.url,
      description: input.description,
      location: input.location,
      source: input.source,
      workMode: input.workMode ?? existing.workMode,
      salaryRange: input.salaryRange ?? existing.salaryRange
    });
    upsertJob({
      id: existing.id,
      title: input.title,
      company: input.company,
      url: input.url,
      description: input.description,
      sourceEmailId: input.sourceEmailId ?? existing.sourceEmailId,
      score: input.score,
      scoreReasons: input.scoreReasons,
      status: existing.status,
      deadlineAt: existing.deadlineAt
    });
    const job = getJob(existing.id);
    if (!job) throw new Error("Updated hunt job missing");
    return { job, created: false };
  }

  insertTrackerJob({
    id: input.id,
    title: input.title,
    company: input.company,
    url: input.url,
    description: input.description,
    sourceEmailId: input.sourceEmailId ?? null,
    location: input.location,
    workMode: input.workMode ?? null,
    salaryRange: input.salaryRange ?? null,
    source: input.source,
    discoveredAt: new Date().toISOString(),
    status: "SAVED",
    priority: input.score >= 70 ? "high" : "medium",
    nextAction: "Apply yourself",
    postedAt: input.postedAt
  });
  upsertJob({
    id: input.id,
    title: input.title,
    company: input.company,
    url: input.url,
    description: input.description,
    sourceEmailId: input.sourceEmailId ?? null,
    score: input.score,
    scoreReasons: input.scoreReasons,
    status: "SAVED"
  });
  const job = getJob(input.id);
  if (!job) throw new Error("Created hunt job missing");
  return { job, created: true };
}

export function extractAlertJobsFromMail(config: AppConfig): { scanned: number; stored: JobRecord[]; created: number } {
  const profile = loadProfile(config);
  const emails = listEmailsByCategory("job_opportunities", 80);
  const stored: JobRecord[] = [];
  let created = 0;
  for (const email of emails) {
    const parsed = parseJobAlertEmail({
      sender: email.sender,
      senderEmail: email.senderEmail,
      subject: email.subject,
      body: email.bodyText ?? email.snippet ?? ""
    });
    for (const item of parsed) {
      if (!locationLooksReachable(item.location)) continue;
      if (!softwareish(item.title)) continue;
      const scored = scoreAgainstProfile(
        {
          id: item.id,
          title: item.title,
          company: item.company,
          url: item.url,
          description: `${item.title} ${item.company} ${item.location ?? ""} ${email.subject}`
        },
        profile
      );
      const saved = saveHuntedJob({
        id: item.id,
        title: item.title,
        company: item.company,
        url: item.url,
        description: `${email.subject}\n${item.location ?? ""}\n${email.snippet ?? ""}`.slice(0, 4000),
        location: item.location,
        source: item.source,
        sourceEmailId: email.gmailId,
        postedAt: email.receivedAt,
        score: scored.score,
        scoreReasons: scored.reasons
      });
      stored.push(saved.job);
      if (saved.created) created += 1;
    }
  }
  return { scanned: emails.length, stored, created };
}

async function storeFeedJobs(config: AppConfig, feeds: FeedJob[]): Promise<{ stored: JobRecord[]; created: number }> {
  const profile = loadProfile(config);
  const stored: JobRecord[] = [];
  let created = 0;
  for (const item of feeds) {
    if (!isFresh(item.postedAt, config.jobHunt.maxAgeHours)) continue;
    const scored = scoreAgainstProfile(
      {
        id: item.id,
        title: item.title,
        company: item.company,
        url: item.url,
        description: item.description
      },
      profile
    );
    if (scored.score < config.jobHunt.minScore) continue;
    const saved = saveHuntedJob({
      id: item.id,
      title: item.title,
      company: item.company,
      url: item.url,
      description: item.description,
      location: item.location,
      source: item.source,
      postedAt: item.postedAt,
      workMode: item.workMode,
      salaryRange: item.salaryRange,
      score: scored.score,
      scoreReasons: scored.reasons
    });
    stored.push(saved.job);
    if (saved.created) created += 1;
  }
  return { stored, created };
}

export function listHuntJobs(config: AppConfig, limit = 40): HuntJob[] {
  return listJobs(200)
    .filter((job) => Boolean(job.url) && job.source !== "gmail" && job.source !== "job-alert")
    .filter((job) => job.status === "SAVED")
    .filter((job) => locationLooksReachable(job.location) && softwareish(job.title ?? ""))
    .filter((job) => isFresh(job.postedAt ?? job.discoveredAt, config.jobHunt.maxAgeHours))
    .sort((a, b) => {
      const aTime = new Date(a.postedAt ?? a.discoveredAt ?? 0).getTime();
      const bTime = new Date(b.postedAt ?? b.discoveredAt ?? 0).getTime();
      return bTime - aTime || (b.score ?? 0) - (a.score ?? 0);
    })
    .slice(0, limit)
    .map(toHuntJob);
}

export async function runJobHunt(
  config: AppConfig,
  options?: { pollMail?: boolean; fetchFeeds?: boolean; notify?: boolean }
): Promise<JobHuntResult> {
  const log = getLogger();
  const execution = safeStartWorkflowExecution("job_hunt");
  setActivity("updating_jobs", "Nayi latest jobs dhoondhi ja rahi hain");
  safeEmitAutomationEvent({
    eventType: "jobs.hunt.started",
    category: "jobs",
    title: "Job hunt started",
    description: "Checking job alerts and public boards for newly posted roles.",
    status: "started",
    sourceModule: "job-hunter",
    ...(execution?.id ? { executionId: execution.id, startedAt: execution.startedAt } : {})
  });

  try {
    if (options?.pollMail !== false && isMailboxReady(config)) {
      const { runGmailPoll } = await import("../workflows/gmail-poll.js");
      await runGmailPoll(config);
    }
    const alerts = extractAlertJobsFromMail(config);
    let feedCreated = 0;
    if (options?.fetchFeeds !== false) {
      const feeds = await fetchPublicJobFeeds();
      const storedFeeds = await storeFeedJobs(config, feeds);
      feedCreated = storedFeeds.created;
    }

    const jobs = listHuntJobs(config);
    let notified = 0;
    if (options?.notify !== false) {
      const fresh = jobs.filter((job) => !hasNotificationRelatedId(`hunt:${job.id}`)).slice(0, 5);
      for (const job of fresh) {
        const copy = jobNotificationCopy(job);
        await notifyUser(config, copy.title, copy.body, `hunt:${job.id}`);
        notified += 1;
      }
    }

    setKv(LAST_HUNT_KEY, new Date().toISOString());
    const result: JobHuntResult = {
      scannedMail: alerts.scanned,
      extracted: alerts.stored.length,
      created: alerts.created + feedCreated,
      updated: Math.max(0, alerts.stored.length - alerts.created),
      notified,
      jobs
    };
    safeFinishWorkflowExecution(execution?.id, "succeeded");
    safeEmitAutomationEvent({
      eventType: "jobs.hunt.completed",
      category: "jobs",
      title: "Job hunt completed",
      description: `${result.created} new jobs ready to review.`,
      status: "succeeded",
      sourceModule: "job-hunter",
      metadata: { created: result.created, notified: result.notified, listed: jobs.length }
    });
    setIdle();
    log.info({ created: result.created, notified, listed: jobs.length }, "Job hunt complete");
    return result;
  } catch (error) {
    safeFinishWorkflowExecution(execution?.id, "failed", { errorCategory: classifyErrorCategory(error) });
    setIdle();
    throw error;
  }
}

export async function maybeRunJobHunt(config: AppConfig): Promise<JobHuntResult | null> {
  if (isPaused()) return null;
  const lockedAt = Number(getKv(HUNT_LOCK) ?? "0");
  if (lockedAt && Date.now() - lockedAt < HUNT_LOCK_MS) {
    return null;
  }
  const last = getKv(LAST_HUNT_KEY);
  if (last && Date.now() - new Date(last).getTime() < huntConfig(config).intervalMinutes * 60 * 1000 - 5000) {
    return null;
  }
  setKv(HUNT_LOCK, String(Date.now()));
  try {
    return await runJobHunt(config, { pollMail: false, fetchFeeds: true, notify: true });
  } finally {
    setKv(HUNT_LOCK, "0");
  }
}

export function getJobHuntSnapshot(config: AppConfig) {
  return {
    lastRunAt: getKv(LAST_HUNT_KEY) ?? null,
    intervalMinutes: config.jobHunt.intervalMinutes,
    maxAgeHours: config.jobHunt.maxAgeHours,
    jobs: listHuntJobs(config)
  };
}

export function markHuntJobApplied(id: string) {
  const job = getJob(id);
  if (!job) {
    throw new AppError("Job not found.", { code: "NOT_FOUND" });
  }
  if (job.status === "SAVED" || job.status === "PREPARING") {
    changeJobStatus(id, "APPLIED", "manual");
    updateJobTracker(id, {
      appliedAt: job.appliedAt ?? new Date().toISOString(),
      nextAction: "Check for a reply"
    });
  }
  return getJobTrackerDetails(id);
}

export function saveHuntJobForTracking(id: string) {
  const job = getJob(id);
  if (!job) {
    throw new AppError("Job not found.", { code: "NOT_FOUND" });
  }
  if (job.status === "SAVED") {
    changeJobStatus(id, "PREPARING", "manual");
    updateJobTracker(id, { nextAction: "Apply yourself" });
  }
  return getJobTrackerDetails(id);
}
