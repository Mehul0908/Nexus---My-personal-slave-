import { ImapFlow } from "imapflow";
import { simpleParser, type AddressObject } from "mailparser";
import nodemailer from "nodemailer";
import type { AppConfig } from "../../config/index.js";
import { AuthError } from "../../utils/errors.js";
import { getLogger } from "../../utils/logger.js";
import type { DraftInput, MailboxClient } from "./mailbox.js";
import type { ParsedEmail } from "./parser.js";

function normalizeAppPassword(value: string): string {
  return value.replace(/\s+/g, "");
}

function headerMap(headers: Map<string, unknown> | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!headers) return map;
  for (const [key, value] of headers.entries()) {
    map[key] = Array.isArray(value) ? value.join(", ") : String(value);
  }
  return map;
}

export class ImapMailboxClient implements MailboxClient {
  constructor(private readonly config: AppConfig) {}

  private assertConfigured(): { user: string; pass: string } {
    const user = this.config.gmail.address.trim();
    const pass = normalizeAppPassword(this.config.gmail.appPassword);
    if (!user || !pass) {
      throw new AuthError("Set GMAIL_ADDRESS and GMAIL_APP_PASSWORD in .env");
    }
    return { user, pass };
  }

  private async withClient<T>(fn: (client: ImapFlow) => Promise<T>): Promise<T> {
    const { user, pass } = this.assertConfigured();
    const client = new ImapFlow({
      host: "imap.gmail.com",
      port: 993,
      secure: true,
      auth: { user, pass },
      logger: false,
      connectionTimeout: 20000,
      greetingTimeout: 15000,
      socketTimeout: 60000
    });
    client.on("error", (error) => {
      getLogger().warn({ err: error }, "Gmail IMAP connection error");
    });

    try {
      await client.connect();
      return await fn(client);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/auth|invalid credentials|application-specific password/i.test(message)) {
        throw new AuthError(
          "Gmail IMAP login failed. Check GMAIL_ADDRESS, GMAIL_APP_PASSWORD, and that IMAP is enabled.",
          { cause: message }
        );
      }
      throw error;
    } finally {
      try {
        await client.logout();
      } catch {
        client.close();
      }
    }
  }

  async getProfileEmail(): Promise<string> {
    return this.withClient(async () => this.config.gmail.address);
  }

  async listRecentMessageIds(maxResults: number, lookbackHours: number): Promise<string[]> {
    return this.withClient(async (client) => {
      const lock = await client.getMailboxLock("INBOX");
      try {
        const since = new Date(Date.now() - lookbackHours * 60 * 60 * 1000);
        const found = await client.search({ since }, { uid: true });
        const uids = Array.isArray(found) ? found.slice(-maxResults) : [];
        const uidValidity = client.mailbox && typeof client.mailbox !== "boolean" ? String(client.mailbox.uidValidity) : "0";
        return uids.map((uid) => `imap:${uidValidity}:${uid}`);
      } finally {
        lock.release();
      }
    });
  }

  async getMessage(id: string): Promise<ParsedEmail> {
    return this.readMailboxMessage("INBOX", id, "inbox");
  }

  async listSentMessageIds(maxResults: number, lookbackHours: number): Promise<string[]> {
    return this.withClient(async (client) => {
      const mailbox = await resolveSentMailbox(client);
      return this.listMailboxIds(client, mailbox, maxResults, lookbackHours, "imap-sent");
    });
  }

  async getSentMessage(id: string): Promise<ParsedEmail> {
    return this.withClient(async (client) => {
      const mailbox = await resolveSentMailbox(client);
      return this.readLockedMessage(client, mailbox, id, "sent");
    });
  }

  async readFollowupMailboxes(
    sentMax: number,
    inboxMax: number,
    lookbackHours: number
  ): Promise<{ sent: ParsedEmail[]; inbox: ParsedEmail[] }> {
    return this.withClient(async (client) => {
      const sentMailbox = await resolveSentMailbox(client);
      const sentIds = await this.listMailboxIds(client, sentMailbox, sentMax, lookbackHours, "imap-sent");
      const inboxIds = await this.listMailboxIds(client, "INBOX", inboxMax, lookbackHours, "imap");
      const sent = await this.readMailboxMetadata(client, sentMailbox, sentIds, "sent");
      const inbox = await this.readMailboxMetadata(client, "INBOX", inboxIds, "inbox");
      return { sent, inbox };
    });
  }

  private async readMailboxMessage(mailbox: string, id: string, kind: "inbox" | "sent"): Promise<ParsedEmail> {
    return this.withClient(async (client) => this.readLockedMessage(client, mailbox, id, kind));
  }

  private async listMailboxIds(
    client: ImapFlow,
    mailbox: string,
    maxResults: number,
    lookbackHours: number,
    prefix: "imap" | "imap-sent"
  ): Promise<string[]> {
    const lock = await client.getMailboxLock(mailbox);
    try {
      const found =
        prefix === "imap-sent"
          ? await client.search({ all: true }, { uid: true })
          : await client.search({ since: new Date(Date.now() - lookbackHours * 60 * 60 * 1000) }, { uid: true });
      const uids = Array.isArray(found) ? found.slice(-maxResults) : [];
      const uidValidity = client.mailbox && typeof client.mailbox !== "boolean" ? String(client.mailbox.uidValidity) : "0";
      return uids.map((uid) => `${prefix}:${uidValidity}:${uid}`);
    } finally {
      lock.release();
    }
  }

  private async readMailboxMetadata(
    client: ImapFlow,
    mailbox: string,
    ids: string[],
    kind: "inbox" | "sent"
  ): Promise<ParsedEmail[]> {
    if (ids.length === 0) return [];
    const lock = await client.getMailboxLock(mailbox);
    try {
      const messages: ParsedEmail[] = [];
      for (const id of ids) {
        const parsedId = parseImapId(id);
        const fetched = await client.fetchOne(
          String(parsedId.uid),
          {
            uid: true,
            envelope: true,
            threadId: true,
            flags: true,
            headers: ["from", "to", "subject", "date", "message-id", "in-reply-to", "references", "list-unsubscribe", "list-id", "precedence", "auto-submitted"]
          },
          { uid: true }
        );
        if (!fetched || typeof fetched !== "object") continue;
        const headers = fetched.headers ? headerMapFromBuffer(fetched.headers) : {};
        const envelope = fetched.envelope;
        const senderEmail = envelope?.from?.[0]?.address ?? null;
        const sender = envelope?.from?.[0]?.name
          ? `${envelope.from[0].name} <${senderEmail ?? ""}>`
          : senderEmail ?? "unknown";
        const gmThreadId = "threadId" in fetched ? String(fetched.threadId ?? "") : "";
        const flags = "flags" in fetched ? fetched.flags : undefined;
        const isDraft = Boolean(flags && typeof flags !== "boolean" && [...flags].some((flag) => String(flag).toLowerCase().includes("draft")));
        const subject = envelope?.subject ?? headerValue(headers, "subject") ?? "(no subject)";
        const messageId = envelope?.messageId ?? headerValue(headers, "message-id");
        messages.push({
          gmailId: id,
          threadId: gmThreadId || messageId || id,
          sender,
          senderEmail,
          subject,
          receivedAt: new Date(envelope?.date ?? Date.now()).toISOString(),
          snippet: subject.slice(0, 180),
          bodyText: "",
          headers,
          messageId,
          inReplyTo: envelope?.inReplyTo ?? headerValue(headers, "in-reply-to"),
          referencesHeader: headerValue(headers, "references"),
          threadReliable: Boolean(gmThreadId),
          toAddress: envelope?.to?.[0]?.address ?? null,
          mailbox: isDraft ? "draft" : kind
        });
      }
      return messages;
    } finally {
      lock.release();
    }
  }

  private async readLockedMessage(client: ImapFlow, mailbox: string, id: string, kind: "inbox" | "sent"): Promise<ParsedEmail> {
    const parsedId = parseImapId(id);
    const lock = await client.getMailboxLock(mailbox);
    try {
      const downloaded = await client.download(String(parsedId.uid), undefined, { uid: true });
      if (!downloaded?.content) {
        throw new Error(`Could not download IMAP message ${id}`);
      }
      const fetched = await client.fetchOne(String(parsedId.uid), { threadId: true, uid: true, flags: true }, { uid: true });
      const parsed = await simpleParser(downloaded.content);
      const sender = parsed.from?.text ?? "unknown";
      const senderEmail = firstAddress(parsed.from);
      const subject = parsed.subject ?? "(no subject)";
      const htmlText = typeof parsed.html === "string" ? parsed.html : "";
      const bodyText = (parsed.text ?? htmlText).replace(/<[^>]+>/g, " ").trim();
      const headers = headerMap(parsed.headers);
      const gmThreadId = fetched && typeof fetched === "object" && "threadId" in fetched ? String(fetched.threadId ?? "") : "";
      const flags = fetched && typeof fetched === "object" && "flags" in fetched ? fetched.flags : undefined;
      const isDraft = Boolean(flags && typeof flags !== "boolean" && [...flags].some((flag) => String(flag).toLowerCase().includes("draft")));
      const messageId = parsed.messageId ?? headerValue(headers, "message-id");
      return {
        gmailId: id,
        threadId: gmThreadId || messageId || id,
        sender,
        senderEmail,
        subject,
        receivedAt: (parsed.date ?? new Date()).toISOString(),
        snippet: bodyText.slice(0, 180),
        bodyText,
        headers,
        messageId,
        inReplyTo: parsed.inReplyTo ?? headerValue(headers, "in-reply-to"),
        referencesHeader: Array.isArray(parsed.references) ? parsed.references.join(" ") : headerValue(headers, "references"),
        threadReliable: Boolean(gmThreadId),
        toAddress: firstAddress(parsed.to),
        mailbox: isDraft ? "draft" : kind
      };
    } finally {
      lock.release();
    }
  }

  async createDraft(input: DraftInput): Promise<string> {
    return this.withClient(async (client) => {
      const raw = [
        `From: ${this.config.gmail.address}`,
        `To: ${input.to}`,
        `Subject: ${input.subject}`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=utf-8",
        "",
        input.body
      ].join("\r\n");

      const appended = await client.append("[Gmail]/Drafts", raw, ["\\Draft"]);
      const uid = appended && typeof appended === "object" && "uid" in appended ? appended.uid : undefined;
      const draftId = uid ? `imap-draft:${uid}` : `imap-draft:${Date.now()}`;
      getLogger().info({ draftId }, "Created Gmail IMAP draft");
      return draftId;
    });
  }

  async sendDraft(_draftId: string, draft?: { to: string; subject: string; body: string }): Promise<string> {
    if (!draft) {
      throw new Error("IMAP send requires the local draft contents");
    }
    const { user, pass } = this.assertConfigured();
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass }
    });
    const info = await transporter.sendMail({
      from: user,
      to: draft.to,
      subject: draft.subject,
      text: draft.body
    });
    return info.messageId ?? "";
  }
}

function firstAddress(value: AddressObject | AddressObject[] | undefined): string | null {
  if (!value) return null;
  const object = Array.isArray(value) ? value[0] : value;
  return object?.value[0]?.address ?? null;
}

function headerMapFromBuffer(headers: Buffer | string): Record<string, string> {
  const text = Buffer.isBuffer(headers) ? headers.toString("utf8") : String(headers);
  const map: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const index = line.indexOf(":");
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (key) map[key] = value;
  }
  return map;
}

function headerValue(headers: Record<string, string>, name: string): string | null {
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return found?.[1] ?? null;
}

async function resolveSentMailbox(client: ImapFlow): Promise<string> {
  const boxes = await client.list();
  const names = boxes.map((box) => box.path);
  const preferred = ["[Gmail]/Sent Mail", "[Google Mail]/Sent Mail", "Sent Mail", "Sent"];
  const found = preferred.find((name) => names.includes(name));
  if (found) return found;
  const special = boxes.find((box) => box.specialUse === "\\Sent" || box.path.toLowerCase().includes("sent"));
  if (special?.path) return special.path;
  throw new Error("Could not find the Gmail Sent mailbox over IMAP.");
}

function parseImapId(id: string): { uidValidity: string; uid: number } {
  const match = id.match(/^imap(?:-sent)?:([^:]+):(\d+)$/);
  if (!match?.[1] || !match[2]) {
    throw new Error(`Invalid IMAP message id: ${id}`);
  }
  return { uidValidity: match[1], uid: Number(match[2]) };
}
