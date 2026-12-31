import type { AppConfig } from "../../config/index.js";
import type { ParsedEmail } from "./parser.js";

export interface DraftInput {
  to: string;
  subject: string;
  body: string;
  threadId?: string | undefined;
}

export interface MailboxClient {
  getProfileEmail(): Promise<string>;
  listRecentMessageIds(maxResults: number, lookbackHours: number): Promise<string[]>;
  getMessage(id: string): Promise<ParsedEmail>;
  createDraft(input: DraftInput): Promise<string>;
  sendDraft(draftId: string, draft?: { to: string; subject: string; body: string }): Promise<string>;
  listSentMessageIds?(maxResults: number, lookbackHours: number): Promise<string[]>;
  getSentMessage?(id: string): Promise<ParsedEmail>;
  updateDraft?(draftId: string, input: DraftInput): Promise<string>;
  readFollowupMailboxes?(
    sentMax: number,
    inboxMax: number,
    lookbackHours: number
  ): Promise<{ sent: ParsedEmail[]; inbox: ParsedEmail[] }>;
}

export function usingImap(config: AppConfig): boolean {
  return Boolean(config.gmail.address && config.gmail.appPassword);
}
