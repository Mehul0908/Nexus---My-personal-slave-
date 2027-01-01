import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createApproval, createDraft, listNotifications, upsertEmail } from "../src/database/repositories.js";
import { createReminder, dueReminders, markReminderNotified } from "../src/database/productivity-repo.js";
import { generateDailySummary } from "../src/services/daily-summary.js";
import { listPendingApprovals, requestApprovalNotice } from "../src/services/approval-service.js";
import { describeApproval } from "../src/services/approval-copy.js";
import { mailNotificationCopy, reminderNotificationCopy } from "../src/notifications/copy.js";
import { runProductivityCycle } from "../src/workflows/productivity-cycle.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

describe("notification and approval clarity", () => {
  afterEach(() => {
    closeDatabase();
    resetConfigCache();
  });

  it("writes readable mail and reminder copy", () => {
    expect(mailNotificationCopy({
      category: "important",
      subject: "Interview tomorrow",
      sender: "Recruiter <hr@example.com>",
      summary: "Please confirm 11 AM",
      requiresResponse: true
    }).title).toContain("Important mail");
    expect(reminderNotificationCopy("Call recruiter", "2026-12-31T15:30:00.000Z").title).toBe("Reminder: Call recruiter");
    expect(describeApproval("send_email", { to: "pat@example.com", subject: "Re: Question" }).why).toMatch(/never sends/i);
  });

  it("notifies a due reminder only once", async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_WINDOWS_TOAST = "false";
    process.env.GROQ_API_KEY = "";
    process.env.GOOGLE_CALENDAR_ICS_URL = "";
    const config = loadConfig({ reload: true });
    openTempDb("pa-note-");
    const reminderId = createReminder({
      title: "Follow up on LinkedIn job alerts",
      dueAt: new Date(Date.now() - 60_000).toISOString()
    });
    expect(dueReminders()).toHaveLength(1);
    await runProductivityCycle(config);
    expect(dueReminders()).toHaveLength(0);
    await runProductivityCycle(config);
    const notes = listNotifications(20).filter((item) => item.relatedId === reminderId);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.title).toContain("Follow up on LinkedIn job alerts");
    markReminderNotified(reminderId);
  });

  it("sends the daily summary notification only once per day", async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_WINDOWS_TOAST = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-sum-");
    await generateDailySummary(config, true);
    await generateDailySummary(config, true);
    const notes = listNotifications(10).filter((item) => item.title === "Today's summary is ready");
    expect(notes).toHaveLength(1);
    expect(notes[0]?.body).toContain("Open Daily Briefing");
  });

  it("explains who the email approval is for and why it is waiting", async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_WINDOWS_TOAST = "false";
    loadConfig({ reload: true });
    openTempDb("pa-appr-copy-");
    upsertEmail({
      gmailId: "msg-copy",
      threadId: "thr-copy",
      sender: "Pat <pat@example.com>",
      senderEmail: "pat@example.com",
      subject: "Question",
      receivedAt: new Date().toISOString(),
      snippet: "Can you reply?",
      bodyText: "Can you reply?",
      category: "work",
      importanceScore: 80,
      summary: "Asks for a reply",
      requiresResponse: true,
      classifiedBy: "test"
    });
    const draftId = createDraft({
      gmailId: "msg-copy",
      threadId: "thr-copy",
      toAddress: "pat@example.com",
      subject: "Re: Question",
      body: "Yes"
    });
    const approvalId = createApproval("send_email", draftId, { draftId });
    await requestApprovalNotice(approvalId);
    const pending = listPendingApprovals();
    expect(pending[0]?.title).toContain("pat@example.com");
    expect(pending[0]?.description).toContain("Re: Question");
    expect(pending[0]?.why).toMatch(/never sends/i);
    expect(pending[0]?.ifApproved).toMatch(/sending is still blocked/i);
    const notes = listNotifications(5);
    expect(notes[0]?.title).toContain("pat@example.com");
  });
});
