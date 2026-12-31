import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import {
  createApproval,
  getStats,
  isEmailProcessed,
  listApprovals,
  markEmailProcessed,
  upsertEmail
} from "../src/database/repositories.js";
import { withRetry } from "../src/utils/retry.js";
import { RateLimitError } from "../src/utils/errors.js";

describe("phase 1 foundation", () => {
  afterEach(() => {
    closeDatabase();
    resetConfigCache();
  });

  it("loads configuration with safe defaults", () => {
    process.env.NODE_ENV = "test";
    process.env.N8N_HOST = "127.0.0.1";
    const config = loadConfig({ reload: true });
    expect(config.n8n.host).toBe("127.0.0.1");
    expect(config.security.requireApprovalForSend).toBe(true);
    expect(config.security.allowGmailSend).toBe(false);
    expect(config.databasePath.endsWith("automation.db")).toBe(true);
  });

  it("opens sqlite, stores emails, and tracks approvals", () => {
    const dbPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-")), "test.db");
    openDatabase(dbPath);

    upsertEmail({
      gmailId: "msg-1",
      threadId: "thr-1",
      sender: "Ada <ada@example.com>",
      senderEmail: "ada@example.com",
      subject: "Hello",
      receivedAt: new Date().toISOString(),
      snippet: "Hi",
      bodyText: "Hi there",
      category: "personal",
      importanceScore: 40,
      summary: "Greeting",
      requiresResponse: false,
      classifiedBy: "test"
    });
    markEmailProcessed("msg-1", "thr-1", "personal", "processed");
    expect(isEmailProcessed("msg-1")).toBe(true);
    expect(isEmailProcessed("msg-2")).toBe(false);

    const approvalId = createApproval("send_email", "draft-1", { to: "ada@example.com" });
    expect(listApprovals("pending").some((item) => item.id === approvalId)).toBe(true);
    expect(getStats().processedEmails).toBe(1);
  });

  it("retries retryable failures and then succeeds", async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new RateLimitError("slow down", 5);
        }
        return "ok";
      },
      { retries: 3, minDelayMs: 1, maxDelayMs: 5 }
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });
});
