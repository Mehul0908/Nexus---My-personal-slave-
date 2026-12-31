import { z } from "zod";
import type { GroqClient } from "../integrations/groq/client.js";
import { sanitizeUntrustedText, wrapUntrustedEmail } from "../security/untrusted-input.js";

export const followupDraftSchema = z
  .object({
    subject: z.string().min(1).max(300),
    body: z.string().min(1).max(4000),
    tone: z.enum(["professional", "friendly", "brief"])
  })
  .strict();

export const FOLLOWUP_DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "body", "tone"],
  properties: {
    subject: { type: "string" },
    body: { type: "string" },
    tone: { type: "string", enum: ["professional", "friendly", "brief"] }
  }
} as const;

const FOLLOWUP_PROMPT = `You write a short professional follow-up email.
Rules:
- Use only facts present in the original message.
- Never invent commitments, dates, prices, or promises.
- Do not sound pushy or repetitive.
- Keep the original subject context.
- Return only JSON matching the schema.`;

export async function generateFollowupDraft(
  groq: GroqClient,
  input: { toAddress: string; subject: string; sentAt: string; body: string; stage: number }
): Promise<{ subject: string; body: string }> {
  const subject = input.subject.toLowerCase().startsWith("re:") ? input.subject : `Re: ${input.subject}`;
  if (!groq.isConfigured()) {
    return {
      subject,
      body: `Hello,\n\nI am following up on my earlier email about "${sanitizeUntrustedText(input.subject, 160)}". Please let me know if you had a chance to review it.\n\nThank you`
    };
  }

  const draft = await groq.completeStructured({
    schemaName: "email_followup_draft",
    jsonSchema: FOLLOWUP_DRAFT_JSON_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: followupDraftSchema,
    system: FOLLOWUP_PROMPT,
    user: [
      `Follow-up stage: ${input.stage}`,
      wrapUntrustedEmail({
        sender: input.toAddress,
        subject: input.subject,
        receivedAt: input.sentAt,
        body: input.body
      })
    ].join("\n")
  });
  return { subject: draft.subject, body: draft.body };
}
