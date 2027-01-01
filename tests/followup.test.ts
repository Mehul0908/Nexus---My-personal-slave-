import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createDraft, upsertEmail } from "../src/database/repositories.js";
import { getFollowupBySentId, listFollowups } from "../src/database/followup-repo.js";
import {
  addFollowupDays,
  detectFollowups,
  isAutomatedOrBulk,
  isReliableReply,
  type FollowupMessage
} from "../src/services/followup-detect.js";
import { persistDetection, draftFollowup, dismissFollowup, scanFollowups, snoozeFollowup, updateFollowupDraft } from "../src/services/followup-service.js";
import { generateFollowupDraft } from "../src/ai/followup-drafter.js";
import { GroqClient } from "../src/integrations/groq/client.js";
import { maybeScanFollowups } from "../src/services/followup-service.js";
import { saveFollowupSettings } from "../src/services/followup-settings.js";
import { approveAction } from "../src/services/approval-service.js";
import { handleUserCommand } from "../src/commands/service.js";
import { startLocalApi } from "../src/server/local-api.js";
import { DASHBOARD_HTML } from "../src/server/dashboard.js";
import { classifyCommandHeuristic } from "../src/ai/command-intent.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

function testConfig() {
  process.env.NODE_ENV = "test";
  process.env.TZ = "Asia/Kolkata";
  process.env.ENABLE_WINDOWS_TOAST = "false";
  process.env.ALLOW_GMAIL_SEND = "false";
  process.env.GMAIL_ADDRESS = "";
  process.env.GMAIL_APP_PASSWORD = "";
  process.env.GROQ_API_KEY = "";
  return loadConfig({ reload: true });
}

function message(overrides: Partial<FollowupMessage> & Pick<FollowupMessage, "id" | "mailbox" | "subject" | "sentAt">): FollowupMessage {
  return {
    threadId: overrides.threadId ?? null,
    threadReliable: overrides.threadReliable ?? false,
    messageId: overrides.messageId ?? null,
    inReplyTo: overrides.inReplyTo ?? null,
    referencesHeader: overrides.referencesHeader ?? null,
    fromAddress: overrides.fromAddress ?? "me@example.com",
    toAddress: overrides.toAddress ?? "pat@example.com",
    snippet: overrides.snippet ?? "Hello",
    bodyText: overrides.bodyText ?? "Hello there",
    headers: overrides.headers ?? {},
    ...overrides
  };
}

describe("email follow-up intelligence", () => {
  let server: Server | undefined;

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      if (!server) {
        resolve();
        return;
      }
      server.close(() => resolve());
      server = undefined;
    });
    closeDatabase();
    resetConfigCache();
  });

  it("detects replies only with reliable thread evidence", () => {
    const sent = message({
      id: "sent-1",
      mailbox: "sent",
      subject: "Proposal",
      sentAt: "2026-12-01T10:00:00.000Z",
      messageId: "<abc@mail>",
      threadId: "thread-9",
      threadReliable: true
    });
    const sameThread = message({
      id: "in-1",
      mailbox: "inbox",
      subject: "Re: Proposal",
      sentAt: "2026-12-03T10:00:00.000Z",
      threadId: "thread-9",
      threadReliable: true,
      fromAddress: "pat@example.com"
    });
    const subjectOnly = message({
      id: "in-2",
      mailbox: "inbox",
      subject: "Re: Proposal",
      sentAt: "2026-12-03T10:00:00.000Z",
      threadId: "other",
      threadReliable: false,
      fromAddress: "pat@example.com"
    });
    const headerReply = message({
      id: "in-3",
      mailbox: "inbox",
      subject: "Following up",
      sentAt: "2026-12-03T11:00:00.000Z",
      inReplyTo: "<abc@mail>",
      fromAddress: "pat@example.com"
    });
    expect(isReliableReply(sent, sameThread)).toBe(true);
    expect(isReliableReply(sent, headerReply)).toBe(true);
    expect(isReliableReply(sent, subjectOnly)).toBe(false);
  });

  it("ignores drafts, automated mail, and already-replied threads", () => {
    const draft = message({
      id: "draft-1",
      mailbox: "draft",
      subject: "Draft note",
      sentAt: "2026-12-01T10:00:00.000Z"
    });
    const newsletter = message({
      id: "sent-news",
      mailbox: "sent",
      subject: "Weekly newsletter",
      sentAt: "2026-12-01T10:00:00.000Z",
      headers: { "List-Unsubscribe": "<mailto:leave@example.com>" }
    });
    const sent = message({
      id: "sent-2",
      mailbox: "sent",
      subject: "Checking in",
      sentAt: "2026-12-01T10:00:00.000Z",
      messageId: "<sent-2@mail>"
    });
    const reply = message({
      id: "in-reply",
      mailbox: "inbox",
      subject: "Re: Checking in",
      sentAt: "2026-12-02T10:00:00.000Z",
      inReplyTo: "<sent-2@mail>"
    });
    expect(isAutomatedOrBulk(newsletter)).toBe(true);
    const detected = detectFollowups({
      sent: [draft, newsletter, sent],
      inbox: [reply],
      settings: { firstDays: 2, secondDays: 4, finalDays: 7, dayMode: "calendar", lookbackDays: 21 },
      timeZone: "Asia/Kolkata",
      now: new Date("2026-12-10T10:00:00.000Z")
    });
    expect(detected).toHaveLength(0);
  });

  it("keeps one follow-up per reliable thread and tracks upcoming waits", () => {
    const config = testConfig();
    openTempDb("pa-fu-thread-");
    const first = message({
      id: "sent-thread-1",
      mailbox: "sent",
      subject: "Thread start",
      sentAt: "2026-12-20T10:00:00.000Z",
      threadId: "gm-thread-1",
      threadReliable: true,
      messageId: "<thread-1@mail>"
    });
    const later = message({
      id: "sent-thread-2",
      mailbox: "sent",
      subject: "Re: Thread start",
      sentAt: "2026-12-21T10:00:00.000Z",
      threadId: "gm-thread-1",
      threadReliable: true,
      messageId: "<thread-2@mail>",
      inReplyTo: "<thread-1@mail>"
    });
    persistDetection(config, [first, later], [], new Date("2026-12-21T12:00:00.000Z"));
    expect(listFollowups()).toHaveLength(1);
    expect(getFollowupBySentId("sent-thread-2")?.status).toBe("DETECTED");
    expect(new Date(getFollowupBySentId("sent-thread-2")!.suggestedAt).getTime()).toBeGreaterThan(
      new Date("2026-12-21T12:00:00.000Z").getTime()
    );
  });

  it("generates a local follow-up draft without inventing send success", async () => {
    const config = testConfig();
    openTempDb("pa-fu-ai-");
    const groq = new GroqClient(config);
    const draft = await generateFollowupDraft(groq, {
      toAddress: "pat@example.com",
      subject: "Invoice question",
      sentAt: "2026-12-01T10:00:00.000Z",
      body: "Could you confirm the invoice total?",
      stage: 1
    });
    expect(draft.subject.toLowerCase()).toContain("invoice");
    expect(draft.body.length).toBeGreaterThan(20);
  });

  it("calculates calendar and business follow-up dates", () => {
    expect(addFollowupDays("2026-12-31T10:00:00.000Z", 2, "calendar", "Asia/Kolkata")).toBe("2027-01-02T10:00:00.000Z");
    const business = addFollowupDays("2026-12-31T10:00:00.000Z", 2, "business", "Asia/Kolkata");
    expect(new Date(business).getTime()).toBeGreaterThan(new Date("2027-01-02T10:00:00.000Z").getTime());
  });

  it("prevents duplicate follow-up records and supports snooze or dismiss", () => {
    const config = testConfig();
    openTempDb("pa-fu-dup-");
    const sent = message({
      id: "sent-dup",
      mailbox: "sent",
      subject: "Need update",
      sentAt: "2026-12-01T10:00:00.000Z",
      messageId: "<dup@mail>"
    });
    persistDetection(config, [sent], [], new Date("2026-12-10T10:00:00.000Z"));
    persistDetection(config, [sent], [], new Date("2026-12-10T10:00:00.000Z"));
    expect(listFollowups()).toHaveLength(1);
    const followup = getFollowupBySentId("sent-dup");
    expect(followup?.status).toBe("DETECTED");
    snoozeFollowup(followup!.id, new Date(Date.now() + 86400000).toISOString());
    expect(getFollowupBySentId("sent-dup")?.status).toBe("SNOOZED");
    dismissFollowup(followup!.id);
    expect(getFollowupBySentId("sent-dup")?.status).toBe("DISMISSED");
  });

  it("creates an approval-gated follow-up draft and does not mark SENT when send is blocked", async () => {
    const config = testConfig();
    openTempDb("pa-fu-draft-");
    const sent = message({
      id: "sent-draft",
      mailbox: "sent",
      subject: "Invoice question",
      sentAt: "2026-12-01T10:00:00.000Z",
      messageId: "<draft@mail>",
      toAddress: "pat@example.com"
    });
    persistDetection(config, [sent], [], new Date("2026-12-10T10:00:00.000Z"));
    const followup = getFollowupBySentId("sent-draft")!;
    const drafted = await draftFollowup(config, followup.id);
    expect(drafted.draftId).toBeTruthy();
    expect(drafted.approvalId).toBeTruthy();
    expect(getFollowupBySentId("sent-draft")?.status).toBe("DRAFTED");
    const result = (await approveAction(config, drafted.approvalId)) as { sent: boolean };
    expect(result.sent).toBe(false);
    expect(getFollowupBySentId("sent-draft")?.status).toBe("DRAFTED");
    const edited = await updateFollowupDraft(config, followup.id, {
      subject: "Re: Invoice question",
      body: "Just checking whether you had a chance to review the invoice."
    });
    expect(edited.draft?.body).toContain("invoice");
  });

  it("does not throw from the scheduler when Gmail is disconnected", async () => {
    const config = testConfig();
    openTempDb("pa-fu-sched-");
    await expect(maybeScanFollowups(config)).resolves.toBeUndefined();
  });

  it("fails scan when Gmail is disconnected and lists follow-ups through API and commands", async () => {
    process.env.LOCAL_API_PORT = "18792";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = testConfig();
    openTempDb("pa-fu-api-");
    await expect(scanFollowups(config)).rejects.toThrow(/not connected/i);

    persistDetection(
      config,
      [
        message({
          id: "sent-api",
          mailbox: "sent",
          subject: "API follow-up",
          sentAt: "2026-12-01T10:00:00.000Z",
          messageId: "<api@mail>"
        })
      ],
      [],
      new Date("2026-12-10T10:00:00.000Z")
    );

    expect(classifyCommandHeuristic("Show follow-ups waiting for a reply.", "Asia/Kolkata").intent).toBe("FOLLOWUP_LIST");
    const command = await handleUserCommand(config, { input: "Show follow-ups waiting for a reply." });
    expect(command.status).toBe("executed");

    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));
    const unauthorized = await fetch("http://127.0.0.1:18792/followups");
    expect(unauthorized.status).toBe(401);
    const headers = { "x-automation-token": "test-token", "content-type": "application/json" };
    const listed = await fetch("http://127.0.0.1:18792/followups", { headers });
    const body = (await listed.json()) as { followups: Array<{ id: string; subject: string }> };
    expect(body.followups[0]?.subject).toBe("API follow-up");
    const settings = await fetch("http://127.0.0.1:18792/followups/settings", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ firstDays: 3, dayMode: "business" })
    });
    expect(settings.status).toBe(200);
    const dashboard = await fetch("http://127.0.0.1:18792/");
    const html = await dashboard.text();
    expect(html).toContain("Follow-ups");
    const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? "";
    expect(() => new vm.Script(script)).not.toThrow();
    expect(DASHBOARD_HTML).toContain("Mail waiting for a reply");
    saveFollowupSettings({ firstDays: 2, dayMode: "calendar" });
    upsertEmail({
      gmailId: "inbox-keep",
      threadId: "t",
      sender: "Pat",
      senderEmail: "pat@example.com",
      subject: "Inbox still works",
      receivedAt: new Date().toISOString(),
      snippet: "Hi",
      bodyText: "Hi",
      category: "work",
      importanceScore: 70,
      summary: "Hi",
      requiresResponse: false,
      classifiedBy: "test"
    });
    createDraft({
      gmailId: "inbox-keep",
      threadId: "t",
      toAddress: "pat@example.com",
      subject: "Re: Inbox still works",
      body: "Thanks"
    });
  });
});
