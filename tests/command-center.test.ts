import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { classifyCommandHeuristic, parseCommandPlanJson } from "../src/ai/command-intent.js";
import { COMMAND_PLAN_JSON_SCHEMA } from "../src/ai/command-schemas.js";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createApproval, getApproval, upsertEmail } from "../src/database/repositories.js";
import { listReminders } from "../src/database/productivity-repo.js";
import { listCommandHistory } from "../src/database/command-repo.js";
import { commandErrorResponse, getCommandHistoryList, handleUserCommand } from "../src/commands/service.js";
import { assertRegisteredAction, executeRegisteredAction } from "../src/commands/registry.js";
import { RateLimitError } from "../src/utils/errors.js";
import { startLocalApi } from "../src/server/local-api.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

function testConfig() {
  process.env.NODE_ENV = "test";
  process.env.ALLOW_GMAIL_SEND = "false";
  process.env.ALLOW_JOB_SUBMIT = "false";
  return loadConfig({ reload: true });
}

describe("AI command center", () => {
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

  it("classifies the supported natural-language commands", () => {
    const tz = "Asia/Kolkata";
    expect(classifyCommandHeuristic("Show my important emails.", tz).intent).toBe("EMAIL_SEARCH");
    expect(classifyCommandHeuristic("Summarize today's emails.", tz).intent).toBe("EMAIL_SUMMARY");
    expect(classifyCommandHeuristic("Summarize my unread emails", tz).parameters.filter).toBe("unread");
    expect(classifyCommandHeuristic("Find my pending approvals.", tz).intent).toBe("APPROVAL_LIST");
    expect(classifyCommandHeuristic("Show upcoming interviews.", tz).intent).toBe("CALENDAR_QUERY");
    expect(classifyCommandHeuristic("Find jobs matching my resume.", tz).intent).toBe("JOB_SEARCH");
    expect(classifyCommandHeuristic("Remind me to call tomorrow at 5 PM.", tz).intent).toBe("CREATE_REMINDER");
    expect(classifyCommandHeuristic("Show today's productivity summary.", tz).intent).toBe("PRODUCTIVITY_SUMMARY");
    expect(classifyCommandHeuristic("Find emails that need replies.", tz).intent).toBe("EMAIL_SEARCH");
    expect(classifyCommandHeuristic("Show system status.", tz).intent).toBe("SYSTEM_STATUS");
    expect(classifyCommandHeuristic("Show tasks due today.", tz).intent).toBe("PRODUCTIVITY_SUMMARY");
    expect(classifyCommandHeuristic("Find failed automations.", tz).intent).toBe("SYSTEM_STATUS");
    expect(classifyCommandHeuristic("help", tz).intent).toBe("HELP");
  });

  it("rejects invalid AI JSON and unknown intents from the planner", () => {
    expect(() => parseCommandPlanJson("{not json")).toThrow(/invalid JSON/i);
    expect(() =>
      parseCommandPlanJson(
        JSON.stringify({
          intent: "LAUNCH_ROCKET",
          parameters: {},
          explanation: "nope",
          requiresConfirmation: false,
          proposedActions: []
        })
      )
    ).toThrow(/schema validation/i);
    expect(classifyCommandHeuristic("please dance the tango", "Asia/Kolkata").intent).toBe("UNKNOWN");
    expect(COMMAND_PLAN_JSON_SCHEMA.properties.parameters.required).toEqual(
      Object.keys(COMMAND_PLAN_JSON_SCHEMA.properties.parameters.properties)
    );
    expect(
      parseCommandPlanJson(
        JSON.stringify({
          intent: "SYSTEM_STATUS",
          parameters: { query: null, category: null, requiresResponse: null, title: null, dueAt: null, filter: null, minScore: null, approvalId: null, risk: null },
          explanation: "Show status.",
          requiresConfirmation: false,
          proposedActions: [{ action: "system_status", args: { query: null } }]
        })
      ).intent
    ).toBe("SYSTEM_STATUS");
  });

  it("executes safe read commands immediately against stored data", async () => {
    const config = testConfig();
    openTempDb("pa-cmd-read-");
    upsertEmail({
      gmailId: "msg-important",
      threadId: "thr-1",
      sender: "Lead <lead@example.com>",
      senderEmail: "lead@example.com",
      subject: "Please review the contract",
      receivedAt: new Date().toISOString(),
      snippet: "Need your review",
      bodyText: "SECRET_BODY_SHOULD_NOT_APPEAR_IN_HISTORY",
      category: "important",
      importanceScore: 90,
      summary: "Asks for a contract review",
      requiresResponse: true,
      classifiedBy: "test"
    });
    createApproval("send_email", "draft-1", { draftId: "draft-1" });

    const emails = await handleUserCommand(config, { input: "Show my important emails." });
    expect(emails.status).toBe("executed");
    expect(emails.intent).toBe("EMAIL_SEARCH");
    expect((emails.result as { emails: Array<{ subject: string }> }).emails[0]?.subject).toContain("contract");

    const approvals = await handleUserCommand(config, { input: "Find my pending approvals." });
    expect(approvals.status).toBe("executed");
    expect((approvals.result as { approvals: unknown[] }).approvals.length).toBe(1);

    const unknown = await handleUserCommand(config, { input: "please dance the tango" });
    expect(unknown.intent).toBe("UNKNOWN");
    expect(unknown.status).toBe("unknown");
    expect(unknown.message).toMatch(/HELP/i);
  });

  it("requires confirmation before creating a reminder", async () => {
    const config = testConfig();
    openTempDb("pa-cmd-write-");

    const pending = await handleUserCommand(config, { input: "Remind me to call tomorrow at 5 PM." });
    expect(pending.status).toBe("needs_confirmation");
    expect(pending.requiresConfirmation).toBe(true);
    expect(listReminders()).toHaveLength(0);

    await expect(handleUserCommand(config, { commandId: pending.commandId })).rejects.toThrow(/confirm/i);
    expect(listReminders()).toHaveLength(0);

    const confirmed = await handleUserCommand(config, { commandId: pending.commandId, confirm: true });
    expect(confirmed.status).toBe("executed");
    expect(listReminders()[0]?.title.toLowerCase()).toContain("call");
  });

  it("keeps email sending and job submission behind approval gates", async () => {
    const config = testConfig();
    openTempDb("pa-cmd-gate-");
    const approvalId = createApproval("send_email", "draft-9", { draftId: "draft-9" });

    expect(() => assertRegisteredAction("send_email")).toThrow(/not registered/i);
    expect(() => assertRegisteredAction("submit_application")).toThrow(/not registered/i);
    await expect(handleUserCommand(config, { input: "Send this email now." })).rejects.toThrow(/approval gates/i);
    await expect(handleUserCommand(config, { input: "Submit the job application." })).rejects.toThrow(/approval gates/i);

    expect(getApproval(approvalId)?.status).toBe("pending");
    expect(config.security.allowGmailSend).toBe(false);
    expect(config.security.allowJobSubmit).toBe(false);

    const blocked = await executeRegisteredAction(config, "help");
    expect((blocked.data as { commands: string[] }).commands.length).toBeGreaterThan(3);
  });

  it("persists command history without storing email bodies", async () => {
    const config = testConfig();
    openTempDb("pa-cmd-hist-");
    upsertEmail({
      gmailId: "msg-2",
      threadId: "thr-2",
      sender: "Pat <pat@example.com>",
      senderEmail: "pat@example.com",
      subject: "Status update",
      receivedAt: new Date().toISOString(),
      snippet: "FYI",
      bodyText: "PRIVATE_EMAIL_BODY_TOKEN",
      category: "work",
      importanceScore: 40,
      summary: "A short status note",
      requiresResponse: false,
      classifiedBy: "test"
    });

    const summarized = await handleUserCommand(config, { input: "Summarize today's emails." });
    expect(summarized.message).toContain("Status update");
    expect(summarized.message).toContain("A short status note");
    const stored = listCommandHistory(10);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.intent).toBe("EMAIL_SUMMARY");
    expect(stored[0]?.status).toBe("executed");
    expect(stored[0]?.userInput).toContain("Summarize");
    expect(stored[0]?.resultSummary).toContain("Status update");
    expect(JSON.stringify(stored[0])).not.toContain("PRIVATE_EMAIL_BODY_TOKEN");

    const listed = getCommandHistoryList(10);
    expect(listed[0]?.resultSummary).toBeTruthy();
    expect(listed[0]).not.toHaveProperty("plan");
  });

  it("maps Groq rate limits to an understandable error", () => {
    const mapped = commandErrorResponse(new RateLimitError("Groq rate limit exceeded", 20_000));
    expect(mapped.status).toBe(429);
    expect(mapped.body.error).toMatch(/rate limit/i);
  });

  it("exposes POST /command and GET /commands/history on the local API", async () => {
    process.env.LOCAL_API_PORT = "18788";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = testConfig();
    openTempDb("pa-cmd-api-");
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const created = await fetch("http://127.0.0.1:18788/command", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-automation-token": "test-token"
      },
      body: JSON.stringify({ input: "Show system status." })
    });
    expect(created.status).toBe(200);
    const payload = (await created.json()) as { intent: string; status: string };
    expect(payload.intent).toBe("SYSTEM_STATUS");
    expect(payload.status).toBe("executed");

    const history = await fetch("http://127.0.0.1:18788/commands/history", {
      headers: { "x-automation-token": "test-token" }
    });
    expect(history.status).toBe(200);
    const body = (await history.json()) as { commands: Array<{ intent: string }> };
    expect(body.commands[0]?.intent).toBe("SYSTEM_STATUS");

    const health = await fetch("http://127.0.0.1:18788/health", {
      headers: { "x-automation-token": "test-token" }
    });
    expect(health.status).toBe(200);
  });
});
