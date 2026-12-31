import { google, type gmail_v1 } from "googleapis";
import type { AppConfig } from "../../config/index.js";
import { withRetry } from "../../utils/retry.js";
import { getLogger } from "../../utils/logger.js";
import { getAuthorizedClient } from "./oauth.js";
import { parseGmailMessage, type ParsedEmail } from "./parser.js";

export class GmailClient {
  constructor(private readonly config: AppConfig) {}

  private async api(): Promise<gmail_v1.Gmail> {
    const auth = await getAuthorizedClient(this.config);
    return google.gmail({ version: "v1", auth });
  }

  async getProfileEmail(): Promise<string> {
    const gmail = await this.api();
    const profile = await gmail.users.getProfile({ userId: "me" });
    return profile.data.emailAddress ?? "unknown";
  }

  async listRecentMessageIds(maxResults: number, lookbackHours: number): Promise<string[]> {
    const gmail = await this.api();
    const after = Math.floor((Date.now() - lookbackHours * 60 * 60 * 1000) / 1000);
    const response = await withRetry(
      () =>
        gmail.users.messages.list({
          userId: "me",
          maxResults,
          q: `in:inbox after:${after}`
        }),
      { retries: 3, minDelayMs: 500, maxDelayMs: 8000 }
    );
    return (response.data.messages ?? []).map((item) => item.id).filter((id): id is string => Boolean(id));
  }

  async getMessage(gmailId: string): Promise<ParsedEmail> {
    const gmail = await this.api();
    const response = await withRetry(
      () =>
        gmail.users.messages.get({
          userId: "me",
          id: gmailId,
          format: "full"
        }),
      { retries: 3, minDelayMs: 500, maxDelayMs: 8000 }
    );
    const parsed = parseGmailMessage(response.data);
    return {
      ...parsed,
      messageId: parsed.headers["Message-ID"] ?? parsed.headers["Message-Id"] ?? null,
      inReplyTo: parsed.headers["In-Reply-To"] ?? null,
      referencesHeader: parsed.headers.References ?? null,
      threadReliable: true,
      mailbox: "inbox"
    };
  }

  async listSentMessageIds(maxResults: number, _lookbackHours: number): Promise<string[]> {
    const gmail = await this.api();
    const response = await withRetry(
      () =>
        gmail.users.messages.list({
          userId: "me",
          maxResults,
          q: "in:sent -in:drafts"
        }),
      { retries: 3, minDelayMs: 500, maxDelayMs: 8000 }
    );
    return (response.data.messages ?? []).map((item) => item.id).filter((id): id is string => Boolean(id));
  }

  async readFollowupMailboxes(
    sentMax: number,
    inboxMax: number,
    lookbackHours: number
  ): Promise<{ sent: ParsedEmail[]; inbox: ParsedEmail[] }> {
    const sentIds = await this.listSentMessageIds(sentMax, lookbackHours);
    const inboxIds = await this.listRecentMessageIds(inboxMax, lookbackHours);
    const sent: ParsedEmail[] = [];
    const inbox: ParsedEmail[] = [];
    for (const id of sentIds) {
      sent.push(await this.getSentMessage(id));
    }
    for (const id of inboxIds) {
      inbox.push(await this.getMessage(id));
    }
    return { sent, inbox };
  }

  async getSentMessage(gmailId: string): Promise<ParsedEmail> {
    const gmail = await this.api();
    const response = await withRetry(
      () =>
        gmail.users.messages.get({
          userId: "me",
          id: gmailId,
          format: "full"
        }),
      { retries: 3, minDelayMs: 500, maxDelayMs: 8000 }
    );
    const labels = response.data.labelIds ?? [];
    const parsed = parseGmailMessage(response.data);
    const mailbox = labels.includes("DRAFT") ? "draft" : "sent";
    return {
      ...parsed,
      messageId: parsed.headers["Message-ID"] ?? parsed.headers["Message-Id"] ?? null,
      inReplyTo: parsed.headers["In-Reply-To"] ?? null,
      referencesHeader: parsed.headers.References ?? null,
      threadReliable: true,
      mailbox
    };
  }

  async updateDraft(draftId: string, input: { to: string; subject: string; body: string; threadId?: string | undefined }): Promise<string> {
    const gmail = await this.api();
    const raw = encodeRawMessage(input);
    const message: { raw: string; threadId?: string } = { raw };
    if (input.threadId) {
      message.threadId = input.threadId;
    }
    await gmail.users.drafts.update({
      userId: "me",
      id: draftId,
      requestBody: { message }
    });
    return draftId;
  }

  async createDraft(input: {
    to: string;
    subject: string;
    body: string;
    threadId?: string | undefined;
  }): Promise<string> {
    const gmail = await this.api();
    const raw = encodeRawMessage(input);
    const message: { raw: string; threadId?: string } = { raw };
    if (input.threadId) {
      message.threadId = input.threadId;
    }
    const response = await gmail.users.drafts.create({
      userId: "me",
      requestBody: {
        message
      }
    });
    const draftId = response.data.id;
    if (!draftId) {
      throw new Error("Gmail did not return a draft id");
    }
    getLogger().info({ draftId }, "Created Gmail draft");
    return draftId;
  }

  async sendDraft(draftId: string, _draft?: { to: string; subject: string; body: string }): Promise<string> {
    const gmail = await this.api();
    const response = await gmail.users.drafts.send({
      userId: "me",
      requestBody: { id: draftId }
    });
    return response.data.id ?? "";
  }
}

function encodeRawMessage(input: { to: string; subject: string; body: string }): string {
  const message = [
    `To: ${input.to}`,
    `Subject: ${input.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    input.body
  ].join("\r\n");
  return Buffer.from(message)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
