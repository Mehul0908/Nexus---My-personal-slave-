import type { AppConfig } from "../config/index.js";
import { hasNotificationRelatedId, listRecentEmails } from "../database/repositories.js";
import { dailySummaryNotificationCopy } from "../notifications/copy.js";
import { getDailySummary, listJobs, listUpcomingEvents, saveDailySummary } from "../database/productivity-repo.js";
import { notifyUser } from "../notifications/notifier.js";
import { safeEmitAutomationEvent } from "./event-service.js";

function todayKey(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function buildDailySummaryText(config: AppConfig): string {
  const today = todayKey(config.timezone);
  const recent = listRecentEmails(40);
  const todays = recent.filter((email) => email.receivedAt.slice(0, 10) === today);
  const emails = todays.length > 0 ? todays : recent;
  const important = emails.filter((email) => email.category === "important" || email.category === "work");
  const jobs = listJobs(10);
  const events = listUpcomingEvents(8);

  const lines = [
    `Daily summary for ${today}`,
    "",
    "Important / work mail:",
    ...(important.length
      ? important.slice(0, 8).map((email) => `- ${email.subject} (${email.sender})`)
      : ["- None"]),
    "",
    "Top job matches:",
    ...(jobs.length
      ? jobs.slice(0, 5).map((job) => `- ${job.score ?? 0}% ${job.title}${job.company ? ` @ ${job.company}` : ""}`)
      : ["- None"]),
    "",
    "Upcoming events:",
    ...(events.length
      ? events.map((event) => `- ${new Date(event.startsAt).toLocaleString("en-IN", { timeZone: config.timezone })}: ${event.title}`)
      : ["- None"])
  ];
  return lines.join("\n");
}

export async function generateDailySummary(config: AppConfig, notify = true): Promise<string> {
  const dayKey = todayKey(config.timezone);
  const content = buildDailySummaryText(config);
  saveDailySummary(dayKey, content);
  safeEmitAutomationEvent({
    eventType: "productivity.summary.generated",
    category: "productivity",
    title: "Daily summary generated",
    description: `Summary stored for ${dayKey}.`,
    status: "succeeded",
    sourceModule: "daily-summary",
    relatedId: dayKey,
    metadata: { dayKey }
  });
  if (notify && !hasNotificationRelatedId(dayKey)) {
    const today = todayKey(config.timezone);
    const recent = listRecentEmails(40);
    const todays = recent.filter((email) => email.receivedAt.slice(0, 10) === today);
    const emails = todays.length > 0 ? todays : recent;
    const importantCount = emails.filter((email) => email.category === "important" || email.category === "work").length;
    const copy = dailySummaryNotificationCopy({
      importantCount,
      jobCount: Math.min(listJobs(10).length, 5),
      eventCount: listUpcomingEvents(8).length
    });
    await notifyUser(config, copy.title, copy.body, dayKey);
  }
  return content;
}

export function readTodaySummary(config: AppConfig): string {
  return getDailySummary(todayKey(config.timezone)) ?? buildDailySummaryText(config);
}
