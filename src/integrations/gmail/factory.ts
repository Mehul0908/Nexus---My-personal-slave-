import type { AppConfig } from "../../config/index.js";
import { GmailClient } from "./client.js";
import { ImapMailboxClient } from "./imap-client.js";
import { usingImap, type MailboxClient } from "./mailbox.js";
import { hasGmailTokens } from "./token-store.js";

export function createMailboxClient(config: AppConfig): MailboxClient {
  if (usingImap(config)) {
    return new ImapMailboxClient(config);
  }
  return new GmailClient(config);
}

export function isMailboxReady(config: AppConfig): boolean {
  return usingImap(config) || hasGmailTokens(config.dataDir);
}
