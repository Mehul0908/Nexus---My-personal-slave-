interface EmailItem {
  subject?: string;
  sender?: string;
  category?: string | null;
  summary?: string | null;
  requiresResponse?: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function emailLine(email: EmailItem, index: number): string {
  const bits = [
    `${index + 1}. ${email.subject || "(no subject)"}`,
    email.sender ? `From: ${email.sender}` : "",
    email.category ? `Type: ${email.category}` : "",
    email.requiresResponse ? "Needs a reply" : "",
    email.summary || ""
  ].filter(Boolean);
  return bits.join("\n   ");
}

export function formatCommandReply(intent: string, fallback: string, result: unknown): string {
  const data = asRecord(result);

  if (intent === "UNKNOWN") {
    return "I could not match that to a supported command. Try one of these:\n- Summarize my unread emails\n- Show tasks due today\n- Prepare follow-ups for unanswered emails\n- Generate today's briefing\n- Find failed automations\n- Show my upcoming interviews\n- HELP";
  }

  if (intent === "HELP") {
    const commands = asList(data.commands).map((item) => `- ${String(item)}`);
    return commands.length ? `You can ask me things like:\n${commands.join("\n")}` : fallback;
  }

  if (intent === "EMAIL_SUMMARY" || intent === "EMAIL_SEARCH") {
    const emails = asList(data.emails) as EmailItem[];
    if (!emails.length) {
      return intent === "EMAIL_SUMMARY" ? "No stored emails to summarize yet. Check mail first." : "No matching emails found.";
    }
    const unreadNote = intent === "EMAIL_SUMMARY"
      ? "NEXUS does not store Gmail unread flags, so this uses recent stored inbox mail. Reply-needed messages are listed first.\n\n"
      : "";
    return `${unreadNote}Here ${emails.length === 1 ? "is" : "are"} ${emails.length} email${emails.length === 1 ? "" : "s"}:\n\n${emails.slice(0, 12).map(emailLine).join("\n\n")}`;
  }

  if (intent === "FOLLOWUP_LIST") {
    const followups = asList(data.followups).map((item) => asRecord(item));
    if (!followups.length) return "No follow-ups are waiting.";
    return `These conversations still need a follow-up:\n\n${followups.slice(0, 12).map((item, index) => {
      const subject = text(item.subject) || text(item.title) || "Follow-up";
      const to = text(item.toAddress) || text(item.recipient) || "";
      const status = text(item.status);
      return `${index + 1}. ${subject}${to ? `\n   To: ${to}` : ""}${status ? `\n   Status: ${status}` : ""}`;
    }).join("\n\n")}\n\nOpen Follow-ups to draft a reply. Sending still needs your approval.`;
  }

  if (intent === "APPROVAL_LIST") {
    const approvals = asList(data.approvals).map((item) => asRecord(item));
    if (!approvals.length) return "No pending approvals.";
    return `These actions are waiting for you:\n\n${approvals.map((item, index) => `${index + 1}. ${text(item.title) || text(item.actionType) || "Approval"}\n   ${text(item.why) || text(item.description) || "NEXUS will not do this until you approve it."}`).join("\n\n")}\n\nOpen Approvals to approve or reject.`;
  }

  if (intent === "JOB_SEARCH") {
    const jobs = asList(data.jobs).map((item) => asRecord(item));
    if (!jobs.length) return "No jobs stored yet. Run Job Hunt first.";
    return `Latest scored jobs:\n\n${jobs.slice(0, 10).map((item, index) => `${index + 1}. ${text(item.title) || "Job"}${text(item.company) ? ` @ ${text(item.company)}` : ""}\n   Score: ${item.score ?? 0}`).join("\n\n")}`;
  }

  if (intent === "CALENDAR_QUERY") {
    const events = asList(data.events).map((item) => asRecord(item));
    if (!events.length) return "No upcoming interviews or events found.";
    return `Upcoming events:\n\n${events.slice(0, 10).map((item, index) => `${index + 1}. ${text(item.title) || "Event"}\n   ${text(item.startsAt)}`).join("\n\n")}`;
  }

  if (intent === "PRODUCTIVITY_SUMMARY") {
    const summary = text(data.summary);
    const reminders = asList(data.reminders).map((item) => asRecord(item));
    const reminderText = reminders.length
      ? `\n\nPending tasks:\n${reminders.slice(0, 8).map((item, index) => `${index + 1}. ${text(item.title) || "Task"} · due ${formatWhen(text(item.dueAt))}`).join("\n")}`
      : "";
    return `${summary || fallback}${reminderText}`;
  }

  if (intent === "DAILY_BRIEFING") {
    const morning = asRecord(data.morning);
    const content = text(morning.content) || text(data.content);
    return content || "No briefing is stored yet. Generate today's briefing first.";
  }

  if (intent === "TOP_PRIORITIES") {
    const priorities = asList(data.priorities);
    if (!priorities.length) return "No linked priorities are stored yet.";
    return `Today's priorities:\n${priorities.map((item, index) => `${index + 1}. ${typeof item === "string" ? item : text(asRecord(item).title) || JSON.stringify(item)}`).join("\n")}`;
  }

  if (intent === "MISSED_TODAY") {
    const overdue = asList(data.overdueTasks).map((item) => asRecord(item));
    const unreplied = asList(data.unrepliedEmails).map((item) => asRecord(item));
    const approvals = asList(data.pendingApprovals);
    const lines = [
      overdue.length ? `Overdue tasks:\n${overdue.map((item, index) => `${index + 1}. ${text(item.title) || text(item.label) || "Task"}`).join("\n")}` : "No overdue tasks.",
      unreplied.length ? `Emails that still need a reply:\n${unreplied.map((item, index) => `${index + 1}. ${text(item.title) || text(item.label) || "Email"}`).join("\n")}` : "No unreplied emails.",
      approvals.length ? `${approvals.length} approval${approvals.length === 1 ? "" : "s"} still pending.` : "No pending approvals."
    ];
    return lines.join("\n\n");
  }

  if (intent === "EVENING_RECAP") {
    const briefing = asRecord(data.briefing);
    return text(briefing.content) || fallback;
  }

  if (intent === "APPROACHING_DEADLINES") {
    const approaching = asList(data.approachingTasks).map((item) => asRecord(item));
    const overdue = asList(data.overdue).map((item) => asRecord(item));
    const interviews = asList(data.interviews).map((item) => asRecord(item));
    const deadlines = asList(data.calendarDeadlines).map((item) => asRecord(item));
    const block = (title: string, items: Record<string, unknown>[]) =>
      items.length ? `${title}:\n${items.slice(0, 8).map((item, index) => `${index + 1}. ${text(item.title) || text(item.label) || "Item"}`).join("\n")}` : `${title}: none`;
    return [block("Overdue", overdue), block("Approaching tasks", approaching), block("Deadlines", deadlines), block("Interviews", interviews)].join("\n\n");
  }

  if (intent === "SYSTEM_STATUS") {
    const runtime = asRecord(data.runtime);
    const stats = asRecord(data.stats);
    return [
      `Service: ${runtime.paused ? "paused" : "running"}`,
      `Gmail: ${data.gmailReady ? "connected" : "not connected"}`,
      `Processed emails: ${stats.processedEmails ?? 0}`,
      `Pending approvals: ${stats.pendingApprovals ?? 0}`,
      `Pending reminders: ${stats.reminders ?? 0}`,
      runtime.lastError ? `Last error: ${runtime.lastError}` : "No recent service error."
    ].join("\n");
  }

  if (intent === "CREATE_REMINDER") {
    return fallback;
  }

  if (intent === "APPROVAL_APPROVE" || intent === "APPROVAL_REJECT") {
    return fallback;
  }

  return fallback;
}
