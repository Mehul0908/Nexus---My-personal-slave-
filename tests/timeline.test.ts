import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createApproval } from "../src/database/repositories.js";
import { createReminder } from "../src/database/productivity-repo.js";
import {
  emitAutomationEvent,
  finishWorkflowExecution,
  listActivityEvents,
  sanitizeEventMetadata,
  startWorkflowExecution
} from "../src/services/event-service.js";
import { getAutomationEventByDedupeKey } from "../src/database/event-repo.js";
import { startLocalApi } from "../src/server/local-api.js";
import { getActivityStreamClientCount } from "../src/server/activity-stream.js";
import { approveAction } from "../src/services/approval-service.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

describe("automation timeline", () => {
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

  it("creates and persists events", () => {
    openTempDb("pa-tl-create-");
    const event = emitAutomationEvent({
      eventType: "gmail.poll.started",
      category: "gmail",
      title: "Gmail polling started",
      description: "Checking inbox",
      status: "started",
      sourceModule: "test",
      relatedId: "task-1"
    });
    expect(event.id).toMatch(/^[0-9a-f-]{36}$/i);
    const listed = listActivityEvents({ limit: 10, offset: 0 });
    expect(listed.total).toBe(1);
    expect(listed.events[0]?.eventType).toBe("gmail.poll.started");
  });

  it("filters by category and status and paginates", () => {
    openTempDb("pa-tl-filter-");
    emitAutomationEvent({
      eventType: "gmail.poll.completed",
      category: "gmail",
      title: "Gmail polling completed",
      description: "done",
      status: "succeeded",
      sourceModule: "test"
    });
    emitAutomationEvent({
      eventType: "jobs.match.scored",
      category: "jobs",
      title: "Job match scored",
      description: "scored",
      status: "succeeded",
      sourceModule: "test"
    });
    emitAutomationEvent({
      eventType: "gmail.email.failed",
      category: "gmail",
      title: "Email processing failed",
      description: "imap timeout",
      status: "failed",
      sourceModule: "test",
      errorCategory: "timeout"
    });

    expect(listActivityEvents({ category: "gmail", limit: 10, offset: 0 }).total).toBe(2);
    expect(listActivityEvents({ status: "failed", limit: 10, offset: 0 }).events[0]?.eventType).toBe("gmail.email.failed");
    const page = listActivityEvents({ limit: 1, offset: 1 });
    expect(page.events).toHaveLength(1);
    expect(page.total).toBe(3);
  });

  it("does not duplicate events for the same retried operation", () => {
    openTempDb("pa-tl-dedupe-");
    const first = emitAutomationEvent({
      eventType: "gmail.email.classified",
      category: "gmail",
      title: "Email classified",
      description: "classified",
      status: "succeeded",
      sourceModule: "test",
      relatedId: "msg-1",
      dedupeKey: "gmail.email.classified:msg-1"
    });
    const second = emitAutomationEvent({
      eventType: "gmail.email.classified",
      category: "gmail",
      title: "Email classified",
      description: "classified again",
      status: "succeeded",
      sourceModule: "test",
      relatedId: "msg-1",
      dedupeKey: "gmail.email.classified:msg-1"
    });
    expect(second.id).toBe(first.id);
    expect(listActivityEvents({ limit: 10, offset: 0 }).total).toBe(1);
    expect(getAutomationEventByDedupeKey("gmail.email.classified:msg-1")?.id).toBe(first.id);
  });

  it("records failed workflow executions without inventing success", () => {
    openTempDb("pa-tl-fail-");
    const execution = startWorkflowExecution("gmail_poll", "task-fail");
    const finished = finishWorkflowExecution(execution.id, "failed", { errorCategory: "integration", retryCount: 2 });
    expect(finished?.status).toBe("failed");
    expect(finished?.errorCategory).toBe("integration");
    expect(finished?.retryCount).toBe(2);
    expect(finished?.durationMs).toBeGreaterThanOrEqual(0);
    emitAutomationEvent({
      eventType: "gmail.email.failed",
      category: "gmail",
      title: "Email processing failed",
      description: "Mailbox disconnected",
      status: "failed",
      sourceModule: "gmail-poll",
      executionId: execution.id,
      errorCategory: "integration",
      retryCount: 2
    });
    const failed = listActivityEvents({ status: "failed", limit: 10, offset: 0 });
    expect(failed.total).toBe(1);
    expect(failed.events[0]?.status).toBe("failed");
    expect(listActivityEvents({ status: "succeeded", limit: 10, offset: 0 }).total).toBe(0);
  });

  it("strips sensitive metadata and email bodies", () => {
    const cleaned = sanitizeEventMetadata({
      subject: "Hello",
      body: "SECRET_BODY",
      bodyText: "SECRET_BODY_TEXT",
      appPassword: "abcd efgh ijkl mnop",
      apiKey: "gsk_secret",
      nested: { token: "abc", category: "work" }
    });
    expect(cleaned).toEqual({
      subject: "Hello",
      nested: { category: "work" }
    });

    openTempDb("pa-tl-secret-");
    const event = emitAutomationEvent({
      eventType: "gmail.email.detected",
      category: "gmail",
      title: "New email detected",
      description: "Subject only",
      status: "succeeded",
      sourceModule: "test",
      metadata: {
        subject: "Interview",
        body: "FULL_EMAIL_BODY_SHOULD_NOT_BE_STORED",
        GMAIL_APP_PASSWORD: "secret-pass"
      }
    });
    expect(JSON.stringify(event.metadata)).not.toContain("FULL_EMAIL_BODY_SHOULD_NOT_BE_STORED");
    expect(JSON.stringify(event.metadata)).not.toContain("secret-pass");
    expect(event.metadata?.subject).toBe("Interview");
  });

  it("records reminder and approval activity from existing services", async () => {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_GMAIL_SEND = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-tl-hooks-");
    const reminderId = createReminder({ title: "Call recruiter", dueAt: new Date().toISOString() });
    const approvalId = createApproval("send_email", "draft-1", { draftId: "draft-1", body: "do-not-store" });
    await approveAction(config, approvalId);

    const events = listActivityEvents({ limit: 20, offset: 0 }).events.map((event) => event.eventType);
    expect(events).toContain("productivity.reminder.created");
    expect(events).toContain("approval.created");
    expect(events).toContain("approval.accepted");
    expect(events).toContain("approval.execution.completed");
    expect(reminderId).toBeTruthy();
    expect(JSON.stringify(listActivityEvents({ limit: 20, offset: 0 }).events)).not.toContain("do-not-store");
  });

  it("serves activity APIs and cleans up SSE clients", async () => {
    process.env.NODE_ENV = "test";
    process.env.LOCAL_API_PORT = "18789";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = loadConfig({ reload: true });
    openTempDb("pa-tl-api-");
    const created = emitAutomationEvent({
      eventType: "system.service.started",
      category: "system",
      title: "Service started",
      description: "running",
      status: "succeeded",
      sourceModule: "test"
    });
    emitAutomationEvent({
      eventType: "gmail.email.failed",
      category: "gmail",
      title: "Email processing failed",
      description: "failed",
      status: "failed",
      sourceModule: "test"
    });
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const headers = { "x-automation-token": "test-token" };
    const all = await fetch("http://127.0.0.1:18789/activity?limit=50&offset=0", { headers });
    expect(all.status).toBe(200);
    const allBody = (await all.json()) as { total: number; events: unknown[] };
    expect(allBody.total).toBe(2);

    const gmail = await fetch("http://127.0.0.1:18789/activity?category=gmail", { headers });
    const gmailBody = (await gmail.json()) as { events: Array<{ category: string }> };
    expect(gmailBody.events.every((event) => event.category === "gmail")).toBe(true);

    const failed = await fetch("http://127.0.0.1:18789/activity?status=failed", { headers });
    const failedBody = (await failed.json()) as { events: Array<{ status: string }> };
    expect(failedBody.events[0]?.status).toBe("failed");

    const one = await fetch(`http://127.0.0.1:18789/activity/${created.id}`, { headers });
    expect(one.status).toBe(200);

    const invalid = await fetch("http://127.0.0.1:18789/activity?limit=0", { headers });
    expect(invalid.status).toBe(400);

    const health = await fetch("http://127.0.0.1:18789/health", { headers });
    expect(health.status).toBe(200);

    const abort = new AbortController();
    const stream = await fetch("http://127.0.0.1:18789/activity/stream", {
      headers,
      signal: abort.signal
    });
    expect(stream.status).toBe(200);
    expect(stream.headers.get("content-type") ?? "").toContain("text/event-stream");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getActivityStreamClientCount()).toBe(1);
    abort.abort();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(getActivityStreamClientCount()).toBe(0);
  });
});
