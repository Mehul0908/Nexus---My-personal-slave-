import type { AppConfig } from "../config/index.js";
import { listRecentEmails } from "../database/repositories.js";
import {
  createReminder,
  dueReminders,
  getJob,
  listJobs,
  listReminders,
  markReminderNotified,
  upsertCalendarEvent,
  upsertJob
} from "../database/productivity-repo.js";
import { extractDeadline, looksLikeInterviewOrDeadline } from "../services/dates.js";
import { loadProfile } from "../services/profile.js";
import { scoreAgainstProfile } from "../modules/jobs/matcher.js";
import { importDiscoveredJobs } from "../services/job-tracker-service.js";
import { generateDailySummary } from "../services/daily-summary.js";
import { syncGoogleCalendarIcs, upcomingInterviewEvents } from "../services/calendar.js";
import { notifyUser } from "../notifications/notifier.js";
import { getLogger } from "../utils/logger.js";
import { recordProductivityCycle, setActivity, setIdle } from "../services/runtime-status.js";
import {
  classifyErrorCategory,
  safeEmitAutomationEvent,
  safeFinishWorkflowExecution,
  safeStartWorkflowExecution
} from "../services/event-service.js";

export async function ingestJobsAndAlertsFromMail(): Promise<{ jobs: number; alerts: number }> {
  const emails = listRecentEmails(40);
  let jobs = 0;
  let alerts = 0;

  for (const email of emails) {
    const text = `${email.subject}\n${email.summary ?? ""}\n${email.bodyText ?? email.snippet ?? ""}`;
    if (email.category === "job_opportunities") {
      const jobId = `email:${email.gmailId}`;
      const existing = getJob(jobId);
      upsertJob({
        title: email.subject,
        company: email.sender,
        url: null,
        description: text.slice(0, 4000),
        sourceEmailId: email.gmailId,
        status: existing?.status ?? "SAVED",
        deadlineAt: existing?.deadlineAt ?? null
      });
      if (!existing) {
        safeEmitAutomationEvent({
          eventType: "jobs.opportunity.detected",
          category: "jobs",
          title: "Job opportunity detected",
          description: email.subject.slice(0, 160),
          status: "succeeded",
          sourceModule: "productivity-cycle",
          relatedId: jobId,
          dedupeKey: `jobs.opportunity.detected:${jobId}`,
          metadata: { company: email.sender, sourceEmailId: email.gmailId }
        });
      }
      jobs += 1;
    }

    if (looksLikeInterviewOrDeadline(text)) {
      const deadline = extractDeadline(text);
      if (deadline) {
        const eventId = `mail:${email.gmailId}`;
        upsertCalendarEvent({
          id: eventId,
          title: email.subject,
          startsAt: deadline,
          endsAt: null,
          source: "email",
          location: null,
          notes: email.summary,
          relatedId: email.gmailId
        });
        safeEmitAutomationEvent({
          eventType: "productivity.calendar.extracted",
          category: "productivity",
          title: "Calendar event extracted",
          description: email.subject.slice(0, 160),
          status: "succeeded",
          sourceModule: "productivity-cycle",
          relatedId: eventId,
          dedupeKey: `productivity.calendar.extracted:${eventId}`,
          metadata: { startsAt: deadline, source: "email" }
        });
        const already = listReminders().some((reminder) => reminder.relatedId === email.gmailId);
        if (!already) {
          createReminder({
            title: `Follow up: ${email.subject}`,
            notes: email.summary ?? email.snippet ?? "",
            dueAt: deadline,
            relatedId: email.gmailId
          });
        }
        alerts += 1;
      }
    }
  }

  importDiscoveredJobs();
  return { jobs, alerts };
}

export function rescoreJobs(config: AppConfig): number {
  const profile = loadProfile(config);
  const jobs = listJobs(100);
  for (const job of jobs) {
    const scored = scoreAgainstProfile(
      {
        id: job.id,
        title: job.title,
        company: job.company ?? "",
        url: job.url ?? "",
        description: job.description ?? ""
      },
      profile
    );
    upsertJob({
      id: job.id,
      title: job.title,
      company: job.company,
      url: job.url,
      description: job.description,
      sourceEmailId: job.sourceEmailId,
      score: scored.score,
      scoreReasons: scored.reasons,
      status: job.status,
      deadlineAt: job.deadlineAt
    });
    safeEmitAutomationEvent({
      eventType: "jobs.match.scored",
      category: "jobs",
      title: "Job match scored",
      description: `${job.title} scored ${scored.score}.`,
      status: "succeeded",
      sourceModule: "productivity-cycle",
      relatedId: job.id,
      dedupeKey: `jobs.match.scored:${job.id}:${scored.score}`,
      metadata: { score: scored.score, title: job.title }
    });
  }
  return jobs.length;
}

export async function runProductivityCycle(config: AppConfig): Promise<Record<string, unknown>> {
  const execution = safeStartWorkflowExecution("productivity_cycle");
  try {
    setActivity("updating_jobs", "Job scores, reminders aur calendar check ho rahe hain");
    const ingested = await ingestJobsAndAlertsFromMail();
    const scored = rescoreJobs(config);
    let calendarSynced = 0;
    try {
      calendarSynced = await syncGoogleCalendarIcs(config);
    } catch (error) {
      getLogger().warn({ err: error }, "Calendar ICS sync failed");
    }

    const due = dueReminders();
    for (const reminder of due) {
      await notifyUser(config, "Reminder", `${reminder.title}\nDue ${reminder.dueAt}`, reminder.id);
      markReminderNotified(reminder.id);
    }

    const soon = upcomingInterviewEvents().filter((event) => {
      const starts = new Date(event.startsAt).getTime();
      return starts - Date.now() <= 24 * 60 * 60 * 1000;
    });
    for (const event of soon) {
      safeEmitAutomationEvent({
        eventType: "productivity.deadline.detected",
        category: "productivity",
        title: "Upcoming deadline detected",
        description: event.title.slice(0, 160),
        status: "succeeded",
        sourceModule: "productivity-cycle",
        relatedId: event.id,
        dedupeKey: `productivity.deadline.detected:${event.id}:${event.startsAt.slice(0, 10)}`,
        metadata: { startsAt: event.startsAt }
      });
      await notifyUser(config, "Upcoming interview/deadline", `${event.title}\n${event.startsAt}`, event.id);
    }

    const hour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: config.timezone, hour: "2-digit", hour12: false }).format(new Date())
    );
    let summary: string | undefined;
    if (hour >= 20) {
      summary = await generateDailySummary(config, true);
    }

    recordProductivityCycle();
    safeFinishWorkflowExecution(execution?.id, "succeeded");
    setIdle();
    return { ingested, scored, calendarSynced, dueReminders: due.length, upcomingAlerts: soon.length, summaryGenerated: Boolean(summary) };
  } catch (error) {
    safeFinishWorkflowExecution(execution?.id, "failed", { errorCategory: classifyErrorCategory(error) });
    throw error;
  }
}
