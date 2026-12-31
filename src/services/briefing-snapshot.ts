import type { AppConfig } from "../config/index.js";
import { listApprovalsFiltered } from "./approval-service.js";
import { listApprovalsHandledSince, listJobsForBriefing } from "../database/briefing-repo.js";
import { listEventsBetween, listReminders, type CalendarEventRecord, type ReminderRecord } from "../database/productivity-repo.js";
import { listDrafts, listRecentEmails, getKv } from "../database/repositories.js";
import { listFollowups } from "../database/followup-repo.js";
import { listAutomationEvents } from "../database/event-repo.js";
import { isMailboxReady } from "../integrations/gmail/factory.js";
import { getRuntimeStatus } from "./runtime-status.js";
import { addDays, startOfZonedDayIso, zonedDateKey, zonedLocalToUtcIso } from "./briefing-time.js";

export interface BriefingRecordRef {
  recordType: "email" | "draft" | "reminder" | "job" | "event" | "approval" | "system" | "followup";
  recordId: string;
  title: string;
}

export interface BriefingSnapshot {
  date: string;
  timezone: string;
  email: {
    important: BriefingRecordRef[];
    needsReply: BriefingRecordRef[];
    urgent: BriefingRecordRef[];
    pendingDrafts: BriefingRecordRef[];
    overnight: BriefingRecordRef[];
    dueFollowups: BriefingRecordRef[];
    processedToday: number;
  };
  tasks: {
    today: BriefingRecordRef[];
    overdue: BriefingRecordRef[];
    highPriority: BriefingRecordRef[];
    approaching: BriefingRecordRef[];
    suggestedOrder: BriefingRecordRef[];
    completedToday: BriefingRecordRef[];
    outstanding: BriefingRecordRef[];
  };
  jobs: {
    newlyDiscovered: BriefingRecordRef[];
    topMatches: Array<BriefingRecordRef & { score: number | null }>;
    pendingApprovals: BriefingRecordRef[];
    interviews: BriefingRecordRef[];
    statusChanges: BriefingRecordRef[];
    discoveredToday: number;
  };
  calendar: {
    today: BriefingRecordRef[];
    interviews: BriefingRecordRef[];
    deadlines: BriefingRecordRef[];
    conflicts: Array<{ left: BriefingRecordRef; right: BriefingRecordRef }>;
    reliable: boolean;
  };
  system: {
    failures: BriefingRecordRef[];
    disconnected: BriefingRecordRef[];
    pendingApprovals: BriefingRecordRef[];
    warnings: BriefingRecordRef[];
  };
  evening: {
    approvalsHandled: BriefingRecordRef[];
    estimatedTimeSavedMinutes: number;
  };
  recordIndex: Record<string, BriefingRecordRef>;
}

function ref(
  recordType: BriefingRecordRef["recordType"],
  recordId: string,
  title: string
): BriefingRecordRef {
  return { recordType, recordId, title: title.slice(0, 160) };
}

function indexKey(item: BriefingRecordRef): string {
  return `${item.recordType}:${item.recordId}`;
}

function isImportantEmail(email: ReturnType<typeof listRecentEmails>[number]): boolean {
  return email.category === "important" || email.category === "work" || (email.importanceScore ?? 0) >= 70;
}

function isUrgentEmail(email: ReturnType<typeof listRecentEmails>[number]): boolean {
  return (email.importanceScore ?? 0) >= 85 || /urgent|asap|immediately|deadline/i.test(`${email.subject} ${email.summary ?? ""}`);
}

function looksLikeInterview(event: CalendarEventRecord): boolean {
  return /interview|deadline|assessment/i.test(`${event.title} ${event.notes ?? ""}`);
}

function overlaps(left: CalendarEventRecord, right: CalendarEventRecord): boolean {
  if (!left.endsAt || !right.endsAt) return false;
  return left.startsAt < right.endsAt && right.startsAt < left.endsAt;
}

export function collectBriefingSnapshot(config: AppConfig, now = new Date()): BriefingSnapshot {
  const timezone = config.timezone || "Asia/Kolkata";
  const date = zonedDateKey(timezone, now);
  const dayStart = startOfZonedDayIso(timezone, now);
  const nextDay = zonedLocalToUtcIso(addDays(date, 1), "00:00", timezone);
  const yesterday = addDays(date, -1);

  const emails = listRecentEmails(50);
  const drafts = listDrafts(30);
  const pendingDrafts = drafts.filter((draft) => String(draft.status) !== "sent");
  const sentDraftGmailIds = new Set(
    drafts.filter((draft) => String(draft.status) === "sent").map((draft) => String(draft.gmail_id))
  );

  const important = emails.filter(isImportantEmail).slice(0, 8).map((email) => ref("email", email.gmailId, email.subject));
  const needsReply = emails
    .filter((email) => email.requiresResponse && !sentDraftGmailIds.has(email.gmailId))
    .slice(0, 8)
    .map((email) => ref("email", email.gmailId, email.subject));
  const urgent = emails.filter(isUrgentEmail).slice(0, 6).map((email) => ref("email", email.gmailId, email.subject));
  const overnight = emails
    .filter((email) => {
      const receivedDay = zonedDateKey(timezone, new Date(email.receivedAt));
      return receivedDay === date || receivedDay === yesterday;
    })
    .filter(isImportantEmail)
    .slice(0, 8)
    .map((email) => ref("email", email.gmailId, email.subject));
  const processedToday = emails.filter((email) => zonedDateKey(timezone, new Date(email.receivedAt)) === date).length;
  const dueFollowups = listFollowups()
    .filter((item) => ["DETECTED", "DRAFTED"].includes(item.status) && item.suggestedAt <= now.toISOString())
    .slice(0, 8)
    .map((item) => ref("followup", item.id, item.subject));

  const reminders = listReminders();
  const pendingReminders = reminders.filter((item) => item.status === "pending");
  const todayTasks = pendingReminders.filter((item) => zonedDateKey(timezone, new Date(item.dueAt)) === date);
  const overdue = pendingReminders.filter((item) => item.dueAt < now.toISOString());
  const approaching = pendingReminders.filter((item) => {
    const dueDay = zonedDateKey(timezone, new Date(item.dueAt));
    return dueDay > date && dueDay <= addDays(date, 2);
  });
  const highPriority = [...overdue, ...todayTasks].slice(0, 8);
  const suggestedOrder = [...overdue, ...todayTasks, ...approaching].slice(0, 8);
  const completedToday = listAutomationEvents({ eventType: "productivity.reminder.completed", limit: 20, offset: 0 })
    .events.filter((event) => zonedDateKey(timezone, new Date(event.createdAt)) === date)
    .slice(0, 8)
    .map((event) => ref("reminder", event.relatedId ?? event.id, event.description || event.title));

  const jobs = listJobsForBriefing(40);
  const newlyDiscovered = jobs
    .filter((job) => zonedDateKey(timezone, new Date(job.createdAt)) === date)
    .slice(0, 8)
    .map((job) => ref("job", job.id, job.title));
  const topMatches = jobs.slice(0, 5).map((job) => ({ ...ref("job", job.id, job.title), score: job.score }));
  const pendingJobApprovals = listApprovalsFiltered({ status: "pending", category: "JOB_APPLICATION_SUBMIT" }).map((item) =>
    ref("approval", item.id, item.title)
  );
  const eventsToday = listEventsBetween(dayStart, new Date(new Date(nextDay).getTime() - 1).toISOString());
  const upcoming = listEventsBetween(now.toISOString(), new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString());
  const interviews = upcoming.filter(looksLikeInterview).map((event) => ref("event", event.id, event.title));
  const statusChanges = jobs
    .filter((job) => zonedDateKey(timezone, new Date(job.updatedAt)) === date && job.status !== "new" && job.status !== "SAVED")
    .map((job) => ref("job", job.id, `${job.title} (${job.status})`));

  const deadlines = [
    ...jobs.filter((job) => job.deadlineAt && zonedDateKey(timezone, new Date(job.deadlineAt)) <= addDays(date, 3)).map((job) =>
      ref("job", job.id, job.title)
    ),
    ...upcoming.filter((event) => /deadline|due/i.test(event.title)).map((event) => ref("event", event.id, event.title))
  ].slice(0, 8);

  const conflicts: Array<{ left: BriefingRecordRef; right: BriefingRecordRef }> = [];
  const timedEvents = eventsToday.filter((event) => event.endsAt);
  for (let i = 0; i < timedEvents.length; i += 1) {
    for (let j = i + 1; j < timedEvents.length; j += 1) {
      const left = timedEvents[i];
      const right = timedEvents[j];
      if (left && right && overlaps(left, right)) {
        conflicts.push({ left: ref("event", left.id, left.title), right: ref("event", right.id, right.title) });
      }
    }
  }

  const failures = listAutomationEvents({ status: "failed", limit: 20, offset: 0 })
    .events.filter((event) => zonedDateKey(timezone, new Date(event.createdAt)) === date)
    .slice(0, 8)
    .map((event) => ref("system", event.id, event.title));

  const disconnected: BriefingRecordRef[] = [];
  if (!isMailboxReady(config)) {
    disconnected.push(ref("system", "gmail", "Gmail is not connected"));
  } else if (getKv("gmail_connection_state") === "disconnected") {
    disconnected.push(ref("system", "gmail", "Gmail connection failed"));
  }
  if (!config.groq.apiKey) {
    disconnected.push(ref("system", "groq", "Groq API key is not configured"));
  }

  const pendingApprovals = listApprovalsFiltered({ status: "pending" }).map((item) => ref("approval", item.id, item.title));
  const runtime = getRuntimeStatus();
  const warnings: BriefingRecordRef[] = [];
  if (runtime.lastError) warnings.push(ref("system", "runtime", runtime.lastError.slice(0, 160)));
  if (runtime.paused) warnings.push(ref("system", "paused", "Automation is paused"));
  if (!config.security.allowGmailSend) warnings.push(ref("system", "gmail-send-gate", "Email send remains blocked by ALLOW_GMAIL_SEND"));
  if (!config.security.allowJobSubmit) warnings.push(ref("system", "job-submit-gate", "Job submit remains blocked by ALLOW_JOB_SUBMIT"));

  const approvalsHandled = listApprovalsHandledSince(dayStart).map((item) =>
    ref("approval", item.id, `${item.actionType} ${item.status}`)
  );

  const estimatedTimeSavedMinutes = processedToday * 2 + pendingDrafts.length * 3 + newlyDiscovered.length * 4;

  const snapshot: BriefingSnapshot = {
    date,
    timezone,
    email: {
      important,
      needsReply,
      urgent,
      pendingDrafts: pendingDrafts.slice(0, 8).map((draft) => ref("draft", String(draft.id), String(draft.subject))),
      overnight,
      dueFollowups,
      processedToday
    },
    tasks: {
      today: todayTasks.map(reminderRef),
      overdue: overdue.map(reminderRef),
      highPriority: highPriority.map(reminderRef),
      approaching: approaching.map(reminderRef),
      suggestedOrder: suggestedOrder.map(reminderRef),
      completedToday,
      outstanding: pendingReminders.slice(0, 12).map(reminderRef)
    },
    jobs: {
      newlyDiscovered,
      topMatches,
      pendingApprovals: pendingJobApprovals,
      interviews,
      statusChanges,
      discoveredToday: newlyDiscovered.length
    },
    calendar: {
      today: eventsToday.map((event) => ref("event", event.id, event.title)),
      interviews,
      deadlines,
      conflicts,
      reliable: eventsToday.some((event) => Boolean(event.endsAt))
    },
    system: {
      failures,
      disconnected,
      pendingApprovals,
      warnings
    },
    evening: {
      approvalsHandled,
      estimatedTimeSavedMinutes
    },
    recordIndex: {}
  };

  const allRefs: BriefingRecordRef[] = [
    ...important,
    ...needsReply,
    ...urgent,
    ...snapshot.email.pendingDrafts,
    ...overnight,
    ...dueFollowups,
    ...snapshot.tasks.suggestedOrder,
    ...snapshot.tasks.completedToday,
    ...snapshot.tasks.outstanding,
    ...newlyDiscovered,
    ...topMatches,
    ...pendingJobApprovals,
    ...interviews,
    ...statusChanges,
    ...snapshot.calendar.today,
    ...deadlines,
    ...failures,
    ...disconnected,
    ...pendingApprovals,
    ...warnings,
    ...approvalsHandled
  ];
  for (const item of allRefs) {
    snapshot.recordIndex[indexKey(item)] = item;
  }
  return snapshot;
}

function reminderRef(item: ReminderRecord): BriefingRecordRef {
  return ref("reminder", item.id, item.title);
}

export function compactSnapshotForAi(snapshot: BriefingSnapshot): Record<string, unknown> {
  return {
    date: snapshot.date,
    timezone: snapshot.timezone,
    email: snapshot.email,
    tasks: snapshot.tasks,
    jobs: {
      newlyDiscovered: snapshot.jobs.newlyDiscovered,
      topMatches: snapshot.jobs.topMatches,
      pendingApprovals: snapshot.jobs.pendingApprovals,
      interviews: snapshot.jobs.interviews,
      statusChanges: snapshot.jobs.statusChanges
    },
    calendar: snapshot.calendar,
    system: snapshot.system
  };
}
