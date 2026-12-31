import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { createApproval, createDraft, upsertEmail } from "../src/database/repositories.js";
import { approveAction, rejectAction } from "../src/services/approval-service.js";
import { scoreJobAgainstSkills } from "../src/modules/jobs/index.js";

describe("approval gates and future modules", () => {
  afterEach(() => {
    closeDatabase();
    resetConfigCache();
  });

  it("does not send mail when ALLOW_GMAIL_SEND is false", async () => {
    process.env.ALLOW_GMAIL_SEND = "false";
    process.env.NODE_ENV = "test";
    const config = loadConfig({ reload: true });
    openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-appr-")), "test.db"));

    upsertEmail({
      gmailId: "msg-9",
      threadId: "thr-9",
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
      gmailId: "msg-9",
      threadId: "thr-9",
      toAddress: "pat@example.com",
      subject: "Re: Question",
      body: "Yes"
    });
    const approvalId = createApproval("send_email", draftId, { draftId });
    const result = (await approveAction(config, approvalId)) as { sent: boolean };
    expect(result.sent).toBe(false);
  });

  it("rejects a pending approval", () => {
    openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-rej-")), "test.db"));
    const approvalId = createApproval("send_email", "draft-x", {});
    rejectAction(approvalId);
  });

  it("scores jobs against skills", () => {
    const score = scoreJobAgainstSkills(
      {
        id: "1",
        title: "Backend Engineer",
        company: "Example",
        url: "https://example.com/job",
        description: "Node.js TypeScript PostgreSQL"
      },
      ["typescript", "python"]
    );
    expect(score.score).toBe(40);
    expect(score.reasons).toContain("Matched skill: typescript");
  });
});
