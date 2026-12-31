import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, getDatabase, openDatabase } from "../src/database/db.js";
import { createApproval, createDraft, getApproval, upsertEmail } from "../src/database/repositories.js";
import { expireStaleApprovals, listApprovalHistory, transitionApproval } from "../src/database/approval-repo.js";
import {
  approveAction,
  approveRequest,
  executeApprovedAction,
  rejectAction
} from "../src/services/approval-service.js";
import { handleUserCommand } from "../src/commands/service.js";
import { startLocalApi } from "../src/server/local-api.js";
import { canTransition } from "../src/services/approval-catalog.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

function seedDraft(): string {
  upsertEmail({
    gmailId: "msg-ac",
    threadId: "thr-ac",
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
  return createDraft({
    gmailId: "msg-ac",
    threadId: "thr-ac",
    toAddress: "pat@example.com",
    subject: "Re: Question",
    body: "Yes"
  });
}

describe("unified approval center", () => {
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

  it("allows valid transitions and blocks invalid ones", () => {
    expect(canTransition("pending", "approved")).toBe(true);
    expect(canTransition("approved", "executing")).toBe(true);
    expect(canTransition("executing", "executed")).toBe(true);
    expect(canTransition("rejected", "approved")).toBe(false);
    expect(canTransition("executed", "executing")).toBe(false);

    openTempDb("pa-ac-trans-");
    const id = createApproval("send_email", "draft-1", { draftId: "draft-1" });
    rejectAction(id);
    expect(() => transitionApproval(id, "approved", { summary: "nope", expectedFrom: ["pending"] })).toThrow(/already rejected|Cannot change/i);
  });

  it("blocks double approval and double execution", async () => {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_GMAIL_SEND = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-double-");
    const draftId = seedDraft();
    const id = createApproval("send_email", draftId, { draftId });
    await approveAction(config, id);
    await expect(approveAction(config, id)).rejects.toThrow(/already|cannot/i);
    await expect(executeApprovedAction(config, id)).rejects.toThrow(/already executed|cannot be executed/i);
  });

  it("expires stale approvals and refuses execution", async () => {
    process.env.NODE_ENV = "test";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-exp-");
    const id = createApproval("send_email", "draft-exp", { draftId: "draft-exp" });
    getDatabase().prepare("UPDATE approvals SET expires_at = ? WHERE id = ?").run("2000-01-01T00:00:00.000Z", id);
    expect(expireStaleApprovals()).toBe(1);
    expect(getApproval(id)?.status).toBe("expired");
    await expect(approveAction(config, id)).rejects.toThrow(/expired|already expired|Cannot change/i);
  });

  it("prevents concurrent execution of the same approval", async () => {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_GMAIL_SEND = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-race-");
    const draftId = seedDraft();
    const id = createApproval("send_email", draftId, { draftId });
    approveRequest(id);
    const results = await Promise.allSettled([
      executeApprovedAction(config, id),
      executeApprovedAction(config, id)
    ]);
    const fulfilled = results.filter((item) => item.status === "fulfilled");
    const rejected = results.filter((item) => item.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(getApproval(id)?.status).toBe("executed");
  });

  it("keeps send blocked when ALLOW_GMAIL_SEND is false", async () => {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_GMAIL_SEND = "false";
    process.env.ALLOW_JOB_SUBMIT = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-flags-");
    const draftId = seedDraft();
    const emailId = createApproval("send_email", draftId, { draftId });
    const emailResult = (await approveAction(config, emailId)) as { sent: boolean };
    expect(emailResult.sent).toBe(false);

    const jobId = createApproval("submit_application", "https://example.com/apply", { url: "https://example.com/apply" });
    const jobResult = (await approveAction(config, jobId)) as { submitted: boolean };
    expect(jobResult.submitted).toBe(false);
  });

  it("records failed handlers and audit history", async () => {
    process.env.NODE_ENV = "test";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-fail-");
    const unsupported = createApproval("not_a_real_action", "res-1", {});
    await expect(approveAction(config, unsupported)).rejects.toThrow(/Unsupported approval action/i);
    expect(getApproval(unsupported)?.status).toBe("approved");
    const history = listApprovalHistory(unsupported).map((item) => item.eventType);
    expect(history).toContain("requested");
    expect(history).toContain("approved");

    const calendarId = createApproval("calendar_create", "cal-fail", {
      title: "Standup",
      startsAt: new Date().toISOString()
    });
    approveRequest(calendarId);
    getDatabase()
      .prepare("UPDATE approvals SET payload_json = ? WHERE id = ?")
      .run(JSON.stringify({ title: "", startsAt: "not-a-date" }), calendarId);
    await expect(executeApprovedAction(config, calendarId)).rejects.toThrow(/payload|validation/i);
    expect(getApproval(calendarId)?.status).toBe("failed");
    expect(listApprovalHistory(calendarId).map((item) => item.eventType)).toContain("execution_failed");
  });

  it("deduplicates open approval submissions", () => {
    openTempDb("pa-ac-dup-");
    const first = createApproval("send_email", "draft-dup", { draftId: "draft-dup" });
    const second = createApproval("send_email", "draft-dup", { draftId: "draft-dup" });
    expect(second).toBe(first);
  });

  it("requires confirmation for approve/reject commands and lists high-risk approvals", async () => {
    process.env.NODE_ENV = "test";
    process.env.ALLOW_GMAIL_SEND = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-cmd-");
    const id = createApproval("send_email", "draft-cmd", { draftId: "draft-cmd" });

    const highRisk = await handleUserCommand(config, { input: "Show high-risk approvals." });
    expect(highRisk.status).toBe("executed");
    expect((highRisk.result as { approvals: unknown[] }).approvals.length).toBe(1);

    const pending = await handleUserCommand(config, { input: `Approve approval ${id}` });
    expect(pending.status).toBe("needs_confirmation");
    expect(getApproval(id)?.status).toBe("pending");

    const confirmed = await handleUserCommand(config, { commandId: pending.commandId, confirm: true });
    expect(confirmed.status).toBe("executed");
    expect(getApproval(id)?.status).toBe("executed");
  });

  it("exposes filtered approval APIs and rejects unauthorized access", async () => {
    process.env.NODE_ENV = "test";
    process.env.LOCAL_API_PORT = "18790";
    process.env.INTERNAL_API_TOKEN = "test-token";
    process.env.ALLOW_GMAIL_SEND = "false";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-api-");
    const id = createApproval("send_email", "draft-api", { draftId: "draft-api" });
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const unauthorized = await fetch("http://127.0.0.1:18790/approvals");
    expect(unauthorized.status).toBe(401);
    const unauthorizedApprove = await fetch(`http://127.0.0.1:18790/approvals/${id}/approve`, { method: "POST" });
    expect(unauthorizedApprove.status).toBe(401);

    const headers = { "x-automation-token": "test-token" };
    const pending = await fetch("http://127.0.0.1:18790/approvals", { headers });
    const pendingBody = (await pending.json()) as { approvals: Array<{ id: string; status: string; payload?: { body?: string } }> };
    expect(pendingBody.approvals[0]?.id).toBe(id);
    expect(pendingBody.approvals[0]?.payload?.body).toBeUndefined();

    const filtered = await fetch("http://127.0.0.1:18790/approvals?status=pending&category=EMAIL_SEND&risk=CRITICAL", { headers });
    expect(filtered.status).toBe(200);
    const one = await fetch(`http://127.0.0.1:18790/approvals/${id}`, { headers });
    expect(one.status).toBe(200);
    const history = await fetch(`http://127.0.0.1:18790/approvals/${id}/history`, { headers });
    const historyBody = (await history.json()) as { history: unknown[] };
    expect(historyBody.history.length).toBeGreaterThan(0);

    const executeDenied = await fetch(`http://127.0.0.1:18790/approvals/${id}/execute`, { method: "POST", headers });
    expect(executeDenied.status).toBe(400);
    const approved = await fetch(`http://127.0.0.1:18790/approvals/${id}/approve`, { method: "POST", headers });
    expect(approved.status).toBe(200);
    const replay = await fetch(`http://127.0.0.1:18790/approvals/${id}/execute`, { method: "POST", headers });
    expect(replay.status).toBe(400);
  });

  it("requires confirmation before rejecting a command-center approval", async () => {
    process.env.NODE_ENV = "test";
    const config = loadConfig({ reload: true });
    openTempDb("pa-ac-rejcmd-");
    const id = createApproval("send_email", "draft-rej", { draftId: "draft-rej" });
    const pending = await handleUserCommand(config, { input: `Reject approval ${id}` });
    expect(pending.status).toBe("needs_confirmation");
    expect(getApproval(id)?.status).toBe("pending");
    const confirmed = await handleUserCommand(config, { commandId: pending.commandId, confirm: true });
    expect(confirmed.status).toBe("executed");
    expect(getApproval(id)?.status).toBe("rejected");
  });
});
