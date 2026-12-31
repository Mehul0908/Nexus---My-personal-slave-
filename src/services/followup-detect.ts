export interface FollowupMessage {
  id: string;
  threadId: string | null;
  threadReliable: boolean;
  messageId: string | null;
  inReplyTo: string | null;
  referencesHeader: string | null;
  fromAddress: string | null;
  toAddress: string | null;
  subject: string;
  sentAt: string;
  snippet: string;
  bodyText: string;
  headers: Record<string, string>;
  mailbox: "inbox" | "sent" | "draft";
}

export interface FollowupSettings {
  firstDays: number;
  secondDays: number;
  finalDays: number;
  dayMode: "calendar" | "business";
  lookbackDays: number;
}

export interface DetectedFollowup {
  sentEmailId: string;
  threadId: string | null;
  subject: string;
  sentAt: string;
  waitingMs: number;
  suggestedAt: string;
  confidence: number;
  detectionReason: string;
  followupStage: number;
}

function header(headers: Record<string, string>, name: string): string {
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return found?.[1] ?? "";
}

function normalizeId(value: string | null | undefined): string {
  return (value ?? "").replace(/[<>]/g, "").trim().toLowerCase();
}

function extractIds(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(/\s+/)
    .map((item) => normalizeId(item))
    .filter(Boolean);
}

export function isAutomatedOrBulk(message: FollowupMessage): boolean {
  const from = `${message.fromAddress ?? ""} ${header(message.headers, "from")} ${message.toAddress ?? ""} ${header(message.headers, "to")}`.toLowerCase();
  const subject = message.subject.toLowerCase();
  const precedence = header(message.headers, "precedence").toLowerCase();
  const autoSubmitted = header(message.headers, "auto-submitted").toLowerCase();
  if (/no-?reply|do-?not-?reply|mailer-daemon|notifications?@|newsletter@/.test(from)) return true;
  if (header(message.headers, "list-unsubscribe") || header(message.headers, "list-id")) return true;
  if (precedence === "bulk" || precedence === "list" || precedence === "junk") return true;
  if (autoSubmitted && autoSubmitted !== "no") return true;
  if (/\b(unsubscribe|newsletter|promotion|% off|view in browser)\b/.test(subject)) return true;
  return false;
}

export function isReliableReply(sent: FollowupMessage, incoming: FollowupMessage): boolean {
  if (incoming.mailbox !== "inbox") return false;
  if (new Date(incoming.sentAt).getTime() <= new Date(sent.sentAt).getTime()) return false;

  const sentMessageId = normalizeId(sent.messageId);
  const replyIds = [...extractIds(incoming.inReplyTo), ...extractIds(incoming.referencesHeader)];
  if (sentMessageId && replyIds.includes(sentMessageId)) {
    return true;
  }

  if (sent.threadReliable && incoming.threadReliable && sent.threadId && incoming.threadId && sent.threadId === incoming.threadId) {
    return true;
  }

  return false;
}

export function addFollowupDays(fromIso: string, days: number, mode: "calendar" | "business", timeZone: string): string {
  const start = new Date(fromIso);
  if (mode === "calendar") {
    return new Date(start.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
  }

  let added = 0;
  const cursor = new Date(start.getTime());
  while (added < days) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(cursor);
    if (weekday !== "Sat" && weekday !== "Sun") {
      added += 1;
    }
  }
  return cursor.toISOString();
}

export function nextFollowupStageDate(
  sentAt: string,
  firstFollowupAt: string | null,
  stage: number,
  settings: FollowupSettings,
  timeZone: string
): string {
  if (stage <= 1) {
    return addFollowupDays(sentAt, settings.firstDays, settings.dayMode, timeZone);
  }
  const base = firstFollowupAt ?? sentAt;
  if (stage === 2) {
    return addFollowupDays(base, settings.secondDays, settings.dayMode, timeZone);
  }
  return addFollowupDays(base, settings.finalDays, settings.dayMode, timeZone);
}

export function detectFollowups(input: {
  sent: FollowupMessage[];
  inbox: FollowupMessage[];
  settings: FollowupSettings;
  timeZone: string;
  now?: Date;
  existingSentIds?: Set<string>;
}): DetectedFollowup[] {
  const now = input.now ?? new Date();
  const detected: DetectedFollowup[] = [];
  const latestByThread = new Map<string, FollowupMessage>();

  for (const sent of input.sent) {
    if (sent.mailbox !== "sent") continue;
    if (isAutomatedOrBulk(sent)) continue;
    if (!sent.toAddress && !sent.messageId && !sent.threadReliable) continue;
    const key = sent.threadReliable && sent.threadId ? `thread:${sent.threadId}` : `id:${sent.id}`;
    const previous = latestByThread.get(key);
    if (!previous || new Date(sent.sentAt).getTime() >= new Date(previous.sentAt).getTime()) {
      latestByThread.set(key, sent);
    }
  }

  for (const sent of latestByThread.values()) {
    const replied = input.inbox.some((incoming) => isReliableReply(sent, incoming));
    if (replied) continue;

    const suggestedAt = nextFollowupStageDate(sent.sentAt, null, 1, input.settings, input.timeZone);
    const waitingMs = Math.max(0, now.getTime() - new Date(sent.sentAt).getTime());
    const confidence = sent.threadReliable || sent.messageId ? 0.9 : 0.55;
    detected.push({
      sentEmailId: sent.id,
      threadId: sent.threadId,
      subject: sent.subject,
      sentAt: sent.sentAt,
      waitingMs,
      suggestedAt,
      confidence,
      detectionReason: sent.threadReliable
        ? "No reliable reply was found on this Gmail thread."
        : "No reply matched In-Reply-To or References for this sent message.",
      followupStage: 1
    });
  }

  return detected;
}
