import type { gmail_v1 } from "googleapis";

export interface ParsedEmail {
  gmailId: string;
  threadId: string;
  sender: string;
  senderEmail: string | null;
  subject: string;
  receivedAt: string;
  snippet: string;
  bodyText: string;
  headers: Record<string, string>;
  messageId?: string | null;
  inReplyTo?: string | null;
  referencesHeader?: string | null;
  threadReliable?: boolean;
  toAddress?: string | null;
  mailbox?: "inbox" | "sent" | "draft";
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf8");
}

function headerMap(headers: gmail_v1.Schema$MessagePartHeader[] | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const header of headers ?? []) {
    if (header.name && header.value) {
      map[header.name] = header.value;
    }
  }
  return map;
}

function extractEmailAddress(fromHeader: string): string | null {
  const match = fromHeader.match(/<([^>]+)>/);
  if (match?.[1]) return match[1].trim();
  if (fromHeader.includes("@")) return fromHeader.trim();
  return null;
}

function collectText(part: gmail_v1.Schema$MessagePart | undefined, chunks: string[]): void {
  if (!part) return;
  const mime = part.mimeType ?? "";
  if (mime === "text/plain" && part.body?.data) {
    chunks.push(decodeBase64Url(part.body.data));
  } else if (mime === "text/html" && part.body?.data && chunks.length === 0) {
    const html = decodeBase64Url(part.body.data);
    chunks.push(html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  }
  for (const child of part.parts ?? []) {
    collectText(child, chunks);
  }
}

export function parseGmailMessage(message: gmail_v1.Schema$Message): ParsedEmail {
  if (!message.id || !message.threadId) {
    throw new Error("Gmail message is missing id or threadId");
  }
  const headers = headerMap(message.payload?.headers);
  const sender = headers.From ?? headers.from ?? "unknown";
  const subject = headers.Subject ?? headers.subject ?? "(no subject)";
  const dateHeader = headers.Date ?? headers.date;
  const receivedAt = dateHeader ? new Date(dateHeader).toISOString() : new Date(Number(message.internalDate ?? Date.now())).toISOString();
  const chunks: string[] = [];
  collectText(message.payload, chunks);
  const bodyText = chunks.join("\n").trim() || message.snippet || "";

  return {
    gmailId: message.id,
    threadId: message.threadId,
    sender,
    senderEmail: extractEmailAddress(sender),
    subject,
    receivedAt,
    snippet: message.snippet ?? "",
    bodyText,
    headers,
    messageId: headers["Message-ID"] ?? headers["Message-Id"] ?? null,
    inReplyTo: headers["In-Reply-To"] ?? null,
    referencesHeader: headers.References ?? null,
    threadReliable: true,
    toAddress: extractEmailAddress(headers.To ?? headers.to ?? "")
  };
}
