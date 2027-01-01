import type { AppConfig } from "../config/index.js";
import { getStats, listRecentEmails, searchStoredEmails } from "../database/repositories.js";
import { createReminder, listJobs, listReminders, listUpcomingEvents } from "../database/productivity-repo.js";
import { approveAction, listApprovalsFiltered, listPendingApprovals, rejectAction } from "../services/approval-service.js";
import { readTodaySummary } from "../services/daily-summary.js";
import {
  generateBriefing,
  getApproachingDeadlines,
  getMissedToday,
  getTodayBriefing
} from "../services/briefing-service.js";
import { listFollowupItems } from "../services/followup-service.js";
import { getRuntimeStatus } from "../services/runtime-status.js";
import { isMailboxReady } from "../integrations/gmail/factory.js";
import { getGroqUsageSnapshot } from "../integrations/groq/rate-limiter.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";
import { AppError } from "../utils/errors.js";
import type { CommandAction, CommandParameters } from "../ai/command-schemas.js";
import { COMMAND_ACTIONS } from "../ai/command-schemas.js";

export interface ActionResult {
  summary: string;
  data: unknown;
}

function todayKey(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function publicEmail(email: ReturnType<typeof listRecentEmails>[number]) {
  return {
    gmailId: email.gmailId,
    sender: sanitizeUntrustedText(email.sender, 200),
    subject: sanitizeUntrustedText(email.subject, 200),
    receivedAt: email.receivedAt,
    category: email.category,
    summary: email.summary ? sanitizeUntrustedText(email.summary, 300) : null,
    requiresResponse: email.requiresResponse
  };
}

export function assertRegisteredAction(action: string): asserts action is CommandAction {
  if (!(COMMAND_ACTIONS as readonly string[]).includes(action)) {
    throw new AppError(`Action is not registered: ${action}`, { code: "FORBIDDEN_ACTION" });
  }
}

export async function executeRegisteredAction(
  config: AppConfig,
  action: CommandAction,
  args: CommandParameters = {}
): Promise<ActionResult> {
  assertRegisteredAction(action);

  if (action === "search_emails") {
    const search: {
      limit: number;
      category?: NonNullable<CommandParameters["category"]>;
      requiresResponse?: boolean;
      importantOnly?: boolean;
      query?: string;
    } = { limit: 50 };
    if (args.category === "important") {
      search.importantOnly = true;
    } else if (args.category) {
      search.category = args.category;
    }
    if (args.requiresResponse) {
      search.requiresResponse = true;
    }
    if (args.query && !args.category && !args.requiresResponse) {
      search.query = args.query;
    }
    const emails = searchStoredEmails(search).map(publicEmail);
    return {
      summary: emails.length ? `Found ${emails.length} matching emails.` : "No matching emails found.",
      data: { emails }
    };
  }

  if (action === "list_followups") {
    const followups = listFollowupItems("all").filter((item) => !["DISMISSED", "REPLIED"].includes(item.status));
    return {
      summary: followups.length ? `Found ${followups.length} follow-ups.` : "No follow-ups are waiting.",
      data: { followups }
    };
  }

  if (action === "summarize_emails") {
    const today = todayKey(config.timezone);
    const recent = listRecentEmails(40);
    const scoped = args.filter === "today" ? recent.filter((email) => email.receivedAt.slice(0, 10) === today) : recent;
    const ordered = args.filter === "unread"
      ? [...scoped.filter((email) => email.requiresResponse), ...scoped.filter((email) => !email.requiresResponse)]
      : scoped;
    const emails = ordered.map(publicEmail);
    const lines = emails.slice(0, 12).map((email) => `- [${email.category ?? "unclassified"}] ${email.subject} — ${email.sender}${email.summary ? `: ${email.summary}` : ""}`);
    return {
      summary: emails.length ? `Here is a summary of ${emails.length} stored emails.` : "No stored emails to summarize.",
      data: { summary: lines.length ? lines.join("\n") : "No stored emails.", emails, filter: args.filter ?? "recent" }
    };
  }

  if (action === "list_pending_approvals") {
    const approvals = listPendingApprovals().map((item) => ({
      id: item.id,
      actionType: item.actionType,
      requestedAt: item.requestedAt,
      riskLevel: item.riskLevel,
      title: item.title
    }));
    return {
      summary: approvals.length ? `Found ${approvals.length} pending approvals.` : "No pending approvals.",
      data: { approvals }
    };
  }

  if (action === "list_high_risk_approvals") {
    const approvals = listApprovalsFiltered({ status: "pending", risk: args.risk ?? "CRITICAL" });
    return {
      summary: approvals.length ? `Found ${approvals.length} high-risk approvals.` : "No high-risk approvals.",
      data: { approvals }
    };
  }

  if (action === "approve_approval") {
    if (!args.approvalId) {
      throw new AppError("Name one approval ID. Approving multiple actions at once is not allowed.", { code: "VALIDATION_ERROR" });
    }
    const result = await approveAction(config, args.approvalId);
    return {
      summary: `Approval ${args.approvalId} was approved and executed through the existing safety gates.`,
      data: { approvalId: args.approvalId, result }
    };
  }

  if (action === "reject_approval") {
    if (!args.approvalId) {
      throw new AppError("Name one approval ID. Rejecting multiple actions at once is not allowed.", { code: "VALIDATION_ERROR" });
    }
    rejectAction(args.approvalId);
    return {
      summary: `Approval ${args.approvalId} was rejected.`,
      data: { approvalId: args.approvalId, rejected: true }
    };
  }

  if (action === "search_jobs") {
    const minScore = args.minScore ?? 0;
    const jobs = listJobs(30)
      .filter((job) => (job.score ?? 0) >= minScore)
      .map((job) => ({
        id: job.id,
        title: job.title,
        company: job.company,
        score: job.score,
        reasons: job.scoreReasons
      }));
    return {
      summary: jobs.length ? `Found ${jobs.length} scored jobs.` : "No jobs stored yet.",
      data: { jobs }
    };
  }

  if (action === "query_calendar") {
    let events = listUpcomingEvents(30);
    if (args.filter === "interview") {
      events = events.filter((event) => /interviews?|deadlines?/i.test(`${event.title} ${event.notes ?? ""}`));
    }
    return {
      summary: events.length ? `Found ${events.length} upcoming events.` : "No upcoming interviews or events found.",
      data: {
        events: events.map((event) => ({
          id: event.id,
          title: event.title,
          startsAt: event.startsAt,
          source: event.source
        }))
      }
    };
  }

  if (action === "create_reminder") {
    const title = args.title?.trim();
    const dueAt = args.dueAt ? new Date(args.dueAt) : undefined;
    if (!title) {
      throw new AppError("Reminder title is missing.", { code: "VALIDATION_ERROR" });
    }
    if (!dueAt || Number.isNaN(dueAt.getTime())) {
      throw new AppError("Could not understand the reminder time. Try: Remind me to call tomorrow at 5 PM.", {
        code: "VALIDATION_ERROR"
      });
    }
    const id = createReminder({ title, dueAt: dueAt.toISOString(), notes: "Created from command center" });
    return {
      summary: `Reminder created: ${title}`,
      data: { id, title, dueAt: dueAt.toISOString() }
    };
  }

  if (action === "productivity_summary") {
    const summary = readTodaySummary(config);
    const reminders = listReminders("pending").map((item) => ({
      id: item.id,
      title: item.title,
      dueAt: item.dueAt,
      status: item.status
    }));
    return { summary: "Loaded today's productivity summary.", data: { summary, reminders } };
  }

  if (action === "get_today_briefing") {
    const briefing = await getTodayBriefing(config);
    return {
      summary: briefing.morning ? "Loaded today's briefing." : "No briefing is stored yet.",
      data: briefing
    };
  }

  if (action === "get_top_priorities") {
    const briefing = await getTodayBriefing(config);
    const priorities = briefing.morning?.priorities ?? [];
    return {
      summary: Array.isArray(priorities) && priorities.length ? `Found ${priorities.length} priorities for today.` : "No linked priorities are stored yet.",
      data: { priorities, briefingId: briefing.morning?.id ?? null }
    };
  }

  if (action === "get_missed_today") {
    const missed = getMissedToday(config);
    return { summary: "Loaded items that still need attention today.", data: missed };
  }

  if (action === "get_evening_recap") {
    const briefing = await generateBriefing(config, { type: "evening", notify: false });
    return { summary: "Loaded today's evening recap.", data: { briefing } };
  }

  if (action === "get_approaching_deadlines") {
    const deadlines = getApproachingDeadlines(config);
    return { summary: "Loaded approaching deadlines from stored records.", data: deadlines };
  }

  if (action === "system_status") {
    return {
      summary: "Loaded current system status.",
      data: {
        runtime: getRuntimeStatus(),
        gmailReady: isMailboxReady(config),
        stats: getStats(),
        groq: getGroqUsageSnapshot(),
        allowSend: config.security.allowGmailSend,
        allowJobSubmit: config.security.allowJobSubmit
      }
    };
  }

  return {
    summary: "Supported commands are ready.",
    data: {
      commands: [
        "Show my important emails.",
        "Summarize today's emails.",
        "Find my pending approvals.",
        "Show high-risk approvals.",
        "Approve approval <id>.",
        "Reject approval <id>.",
        "Show upcoming interviews.",
        "Find jobs matching my resume.",
        "Remind me to call tomorrow at 5 PM.",
        "Show today's productivity summary.",
        "Give me today's briefing.",
        "What are my top priorities?",
        "What did I miss today?",
        "Show my evening recap.",
        "What deadlines are approaching?",
        "Find emails that need replies.",
        "Show follow-ups waiting for a reply.",
        "Show system status."
      ]
    }
  };
}
