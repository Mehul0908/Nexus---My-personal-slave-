import { describe, expect, it } from "vitest";
import { parseGmailMessage } from "../src/integrations/gmail/parser.js";
import { encryptSecret, decryptSecret } from "../src/security/crypto.js";
import { loadGmailTokens, saveGmailTokens } from "../src/integrations/gmail/token-store.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("gmail parser and token store", () => {
  it("parses sender, subject, timestamp, and body", () => {
    const body = Buffer.from("Hello from the body").toString("base64url");
    const parsed = parseGmailMessage({
      id: "m1",
      threadId: "t1",
      snippet: "Hello",
      internalDate: String(Date.now()),
      payload: {
        mimeType: "text/plain",
        headers: [
          { name: "From", value: "Ada Lovelace <ada@example.com>" },
          { name: "Subject", value: "Analytical Engine" },
          { name: "Date", value: "Thu, 31 Dec 2026 10:00:00 +0530" }
        ],
        body: { data: body }
      }
    });
    expect(parsed.senderEmail).toBe("ada@example.com");
    expect(parsed.subject).toBe("Analytical Engine");
    expect(parsed.bodyText).toContain("Hello from the body");
    expect(parsed.receivedAt).toContain("2026-12-31");
  });

  it("round-trips encrypted tokens on disk", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gmail-tok-"));
    const key = "b".repeat(64);
    saveGmailTokens(dir, key, { refresh_token: "abc", access_token: "xyz" });
    const loaded = loadGmailTokens(dir, key);
    expect(loaded?.refresh_token).toBe("abc");
    expect(decryptSecret(encryptSecret("plain", key), key)).toBe("plain");
  });
});
