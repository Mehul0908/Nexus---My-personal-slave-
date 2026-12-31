import { REPLY_DRAFT_JSON_SCHEMA, replyDraftSchema, type ReplyDraft } from "./schemas.js";
import { REPLY_SYSTEM_PROMPT } from "./prompts.js";
import { wrapUntrustedEmail } from "../security/untrusted-input.js";
import type { GroqClient } from "../integrations/groq/client.js";
import type { StoredEmail } from "../database/repositories.js";

export async function generateReplyDraft(groq: GroqClient, email: StoredEmail): Promise<ReplyDraft> {
  if (!groq.isConfigured()) {
    return {
      subject: email.subject.toLowerCase().startsWith("re:") ? email.subject : `Re: ${email.subject}`,
      body: `Hello,\n\nThank you for your email about "${email.subject}". I have received it and will follow up shortly.\n\nBest regards`,
      tone: "professional",
      confidence: 0.3
    };
  }

  return groq.completeStructured({
    schemaName: "email_reply_draft",
    jsonSchema: REPLY_DRAFT_JSON_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: replyDraftSchema,
    system: REPLY_SYSTEM_PROMPT,
    user: wrapUntrustedEmail({
      sender: email.sender,
      subject: email.subject,
      receivedAt: email.receivedAt,
      body: email.bodyText ?? email.snippet ?? ""
    })
  });
}
