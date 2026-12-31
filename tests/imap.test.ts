import { describe, expect, it } from "vitest";
import { usingImap } from "../src/integrations/gmail/mailbox.js";
import { loadConfig, resetConfigCache } from "../src/config/index.js";

describe("imap config", () => {
  it("detects IMAP mode when address and app password are present", () => {
    process.env.NODE_ENV = "test";
    process.env.GMAIL_ADDRESS = "me@gmail.com";
    process.env.GMAIL_APP_PASSWORD = "abcd efgh ijkl mnop";
    const config = loadConfig({ reload: true });
    expect(usingImap(config)).toBe(true);
    resetConfigCache();
    delete process.env.GMAIL_ADDRESS;
    delete process.env.GMAIL_APP_PASSWORD;
  });
});
