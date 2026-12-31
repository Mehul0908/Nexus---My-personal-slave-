import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createReminder, upsertCalendarEvent, upsertJob } from "../src/database/productivity-repo.js";
import { createApproval, hasNotificationRelatedId, upsertEmail } from "../src/database/repositories.js";
import { getBriefingByDateType } from "../src/database/briefing-repo.js";
import { listActivityEvents } from "../src/services/event-service.js";
import {
  generateBriefing,
  getTodayBriefing,
  maybeRunScheduledBriefings,
  setBriefingAiImplForTests
} from "../src/services/briefing-service.js";
import { saveBriefingSettings } from "../src/services/briefing-settings.js";
import { collectBriefingSnapshot } from "../src/services/briefing-snapshot.js";
import { startOfZonedDayIso, zonedDateKey } from "../src/services/briefing-time.js";
import { handleUserCommand } from "../src/commands/service.js";
import { classifyCommandHeuristic } from "../src/ai/command-intent.js";
import { startLocalApi } from "../src/server/local-api.js";
import { RateLimitError } from "../src/utils/errors.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

function testConfig() {
  process.env.NODE_ENV = "test";
  process.env.TZ = "Asia/Kolkata";
  process.env.ENABLE_WINDOWS_TOAST = "false";
  process.env.ALLOW_GMAIL_SEND = "false";
  process.env.ALLOW_JOB_SUBMIT = "false";
  return loadConfig({ reload: true });
}

describe("daily AI intelligence briefing", () => {
  let server: Server | undefined;

  afterEach(async () => {
    setBriefingAiImplForTests(undefined);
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

  it("generates a briefing from real stored records and keeps empty databases honest", async () => {
    const config = testConfig();
    openTempDb("pa-br-empty-");
    const empty = await generateBriefing(config, { type: "morning", notify: false });
    expect(empty.generationSource).toBe("fallback");
    expect(empty.content).toMatch(/Morning briefing/);
    expect(Array.isArray(empty.priorities)).toBe(true);

    upsertEmail({
      gmailId: "msg-brief",
      threadId: "thr-brief",
      sender: "Lead <lead@example.com>",
      senderEmail: "lead@example.com",
      subject: "Urgent reply needed",
      receivedAt: new Date().toISOString(),
      snippet: "Please reply",
      bodyText: "Please reply with the timeline",
      category: "important",
      importanceScore: 90,
      summary: "Asks for a timeline",
      requiresResponse: true,
      classifiedBy: "test"
    });
    createReminder({ title: "Send proposal", dueAt: new Date(Date.now() - 3600_000).toISOString() });
    upsertJob({ title: "Node Engineer", company: "Acme", score: 88, status: "new" });
    upsertCalendarEvent({
      title: "Interview with Acme",
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 3600_000).toISOString(),
      source: "local",
      location: null,
      notes: null,
      relatedId: null
    });
    createApproval("submit_application", "https://example.com/apply", { url: "https://example.com/apply" });

    const filled = await generateBriefing(config, { type: "morning", force: true, notify: false });
    const snapshot = filled.structured as { email: { needsReply: unknown[] }; tasks: { overdue: unknown[] } };
    expect(snapshot.email.needsReply.length).toBeGreaterThan(0);
    expect(snapshot.tasks.overdue.length).toBeGreaterThan(0);
    const priorities = filled.priorities as Array<{ recordId: string }>;
    expect(priorities.length).toBeGreaterThan(0);
    expect(priorities.every((item) => Boolean(item.recordId))).toBe(true);
  });

  it("falls back when Groq fails and does not invent records", async () => {
    const config = testConfig();
    openTempDb("pa-br-groq-");
    createReminder({ title: "Call recruiter", dueAt: new Date().toISOString() });
    setBriefingAiImplForTests(async () => {
      throw new RateLimitError("Groq rate limit exceeded", 1000);
    });
    const briefing = await generateBriefing(config, { type: "morning", notify: false, force: true });
    expect(briefing.generationSource).toBe("fallback");
    const snapshot = collectBriefingSnapshot(config);
    const allowed = new Set(Object.keys(snapshot.recordIndex));
    for (const item of briefing.priorities as Array<{ recordType: string; recordId: string }>) {
      expect(allowed.has(`${item.recordType}:${item.recordId}`)).toBe(true);
    }
  });

  it("prevents duplicate scheduled briefings and uses Asia/Kolkata dates", async () => {
    const config = testConfig();
    openTempDb("pa-br-dup-");
    saveBriefingSettings(config.timezone, { morningTime: "00:00", eveningEnabled: false });
    await maybeRunScheduledBriefings(config, new Date());
    const first = getBriefingByDateType(zonedDateKey("Asia/Kolkata"), "morning");
    expect(first).toBeTruthy();
    await maybeRunScheduledBriefings(config, new Date());
    const second = getBriefingByDateType(zonedDateKey("Asia/Kolkata"), "morning");
    expect(second?.id).toBe(first?.id);

    const kolkata = zonedDateKey("Asia/Kolkata", new Date("2026-12-31T20:00:00.000Z"));
    expect(kolkata).toBe("2027-01-01");
    expect(startOfZonedDayIso("Asia/Kolkata", new Date("2026-12-31T20:00:00.000Z"))).toBe("2026-12-31T18:30:00.000Z");
  });

  it("notifies only once for the same morning briefing", async () => {
    const config = testConfig();
    openTempDb("pa-br-note-");
    const first = await generateBriefing(config, { type: "morning", notify: true, force: true });
    expect(hasNotificationRelatedId(`briefing:morning:${first.briefingDate}`)).toBe(true);
    await generateBriefing(config, { type: "morning", notify: true, force: true });
    const events = listActivityEvents({ eventType: "productivity.notification.triggered", limit: 20, offset: 0 }).events;
    const briefingNotes = events.filter((event) => String(event.metadata?.relatedId ?? "") === `briefing:morning:${first.briefingDate}`);
    expect(briefingNotes.length).toBe(1);
  });

  it("records missing integrations and supports command-center briefing questions", async () => {
    const config = testConfig();
    openTempDb("pa-br-cmd-");
    const snapshot = collectBriefingSnapshot(config);
    expect(Array.isArray(snapshot.system.disconnected)).toBe(true);
    expect(classifyCommandHeuristic("Give me today's briefing.", "Asia/Kolkata").intent).toBe("DAILY_BRIEFING");
    expect(classifyCommandHeuristic("What are my top priorities?", "Asia/Kolkata").intent).toBe("TOP_PRIORITIES");
    expect(classifyCommandHeuristic("What did I miss today?", "Asia/Kolkata").intent).toBe("MISSED_TODAY");
    expect(classifyCommandHeuristic("Show my evening recap.", "Asia/Kolkata").intent).toBe("EVENING_RECAP");
    expect(classifyCommandHeuristic("What deadlines are approaching?", "Asia/Kolkata").intent).toBe("APPROACHING_DEADLINES");
    expect(classifyCommandHeuristic("Show today's productivity summary.", "Asia/Kolkata").intent).toBe("PRODUCTIVITY_SUMMARY");

    const today = await handleUserCommand(config, { input: "Give me today's briefing." });
    expect(today.status).toBe("executed");
    const recap = await handleUserCommand(config, { input: "Show my evening recap." });
    expect(recap.status).toBe("executed");
  });

  it("exposes briefing APIs, history, settings validation, and keeps existing summary working", async () => {
    process.env.LOCAL_API_PORT = "18791";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = testConfig();
    openTempDb("pa-br-api-");
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const unauthorized = await fetch("http://127.0.0.1:18791/briefing/today");
    expect(unauthorized.status).toBe(401);

    const headers = { "x-automation-token": "test-token", "content-type": "application/json" };
    const generated = await fetch("http://127.0.0.1:18791/briefing/generate", {
      method: "POST",
      headers,
      body: JSON.stringify({ type: "morning" })
    });
    expect(generated.status).toBe(200);
    const generatedBody = (await generated.json()) as { briefing: { id: string } };

    const today = await fetch("http://127.0.0.1:18791/briefing/today", { headers });
    expect(today.status).toBe(200);
    const todayBody = (await today.json()) as { morning: { id: string } | null };
    expect(todayBody.morning?.id).toBe(generatedBody.briefing.id);

    const one = await fetch(`http://127.0.0.1:18791/briefing/${generatedBody.briefing.id}`, { headers });
    expect(one.status).toBe(200);
    const history = await fetch("http://127.0.0.1:18791/briefing/history", { headers });
    const historyBody = (await history.json()) as { briefings: unknown[] };
    expect(historyBody.briefings.length).toBeGreaterThan(0);

    const badSettings = await fetch("http://127.0.0.1:18791/briefing/settings", {
      method: "POST",
      headers,
      body: JSON.stringify({ morningTime: "25:99" })
    });
    expect(badSettings.status).toBe(400);
    const goodSettings = await fetch("http://127.0.0.1:18791/briefing/settings", {
      method: "POST",
      headers,
      body: JSON.stringify({ morningTime: "07:30", eveningTime: "21:00" })
    });
    expect(goodSettings.status).toBe(200);

    const summary = await fetch("http://127.0.0.1:18791/summary", { headers });
    expect(summary.status).toBe(200);
    await getTodayBriefing(config);
  });
});
