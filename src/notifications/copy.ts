const CATEGORY_LABELS: Record<string, string> = {
  important: "Important mail",
  work: "Work mail",
  job_opportunities: "Job mail",
  interview: "Interview mail",
  personal: "Personal mail",
  promotional: "Promo mail",
  other: "New mail"
};

export function formatLocalTime(value: string, timeZone = "Asia/Kolkata"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString("en-IN", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function mailNotificationCopy(input: {
  category: string;
  subject: string;
  sender: string;
  summary?: string | null;
  snippet?: string | null;
  requiresResponse?: boolean;
}): { title: string; body: string } {
  const label = CATEGORY_LABELS[input.category] ?? "New mail";
  const subject = input.subject.trim() || "(no subject)";
  const detail = (input.summary || input.snippet || "").replace(/\s+/g, " ").trim();
  const action = input.requiresResponse ? "Reply may be needed. Open Email Intelligence." : "Open Email Intelligence to read it.";
  return {
    title: `${label}: ${subject}`.slice(0, 80),
    body: [`From ${input.sender}`, detail, action].filter(Boolean).join("\n").slice(0, 240)
  };
}

export function reminderNotificationCopy(title: string, dueAt: string, timeZone?: string): { title: string; body: string } {
  return {
    title: `Reminder: ${title}`.slice(0, 80),
    body: `Due ${formatLocalTime(dueAt, timeZone)}. Open Tasks and mark it done when finished.`
  };
}

export function eventNotificationCopy(title: string, startsAt: string, timeZone?: string): { title: string; body: string } {
  return {
    title: `Coming up: ${title}`.slice(0, 80),
    body: `${formatLocalTime(startsAt, timeZone)}. Open Calendar for details.`
  };
}

export function jobNotificationCopy(input: {
  title: string;
  company?: string | null;
  location?: string | null;
  score?: number | null;
}): { title: string; body: string } {
  return {
    title: `New job: ${input.title}`.slice(0, 80),
    body: `${input.company || "Company not listed"} · ${input.location || "Location not listed"}\nMatch ${input.score ?? 0}. Open Job Hunt to apply yourself.`
  };
}

export function dailySummaryNotificationCopy(input: {
  importantCount: number;
  jobCount: number;
  eventCount: number;
}): { title: string; body: string } {
  return {
    title: "Today's summary is ready",
    body: `${input.importantCount} important/work mails, ${input.jobCount} job matches, ${input.eventCount} upcoming events. Open Daily Briefing for the full list.`
  };
}
