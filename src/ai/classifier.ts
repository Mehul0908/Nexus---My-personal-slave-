import {
  CLASSIFICATION_JSON_SCHEMA,
  classificationBatchSchema,
  type ClassifiedEmail
} from "./schemas.js";
import { CLASSIFIER_SYSTEM_PROMPT } from "./prompts.js";
import { heuristicClassify } from "./heuristic-classifier.js";
import { wrapUntrustedEmail } from "../security/untrusted-input.js";
import type { GroqClient } from "../integrations/groq/client.js";
import { getLogger } from "../utils/logger.js";

export interface EmailForClassification {
  gmailId: string;
  sender: string;
  subject: string;
  receivedAt: string;
  body: string;
  headers?: Record<string, string> | undefined;
}

export async function classifyEmails(
  groq: GroqClient,
  emails: EmailForClassification[]
): Promise<ClassifiedEmail[]> {
  const results: ClassifiedEmail[] = [];
  const remaining: EmailForClassification[] = [];

  for (const email of emails) {
    const heuristicInput = {
      sender: email.sender,
      subject: email.subject,
      body: email.body,
      ...(email.headers ? { headers: email.headers } : {})
    };
    const heuristic = heuristicClassify(heuristicInput);
    if (heuristic) {
      results.push({
        gmail_id: email.gmailId,
        category: heuristic.category,
        importance_score: heuristic.importanceScore,
        requires_response: heuristic.requiresResponse,
        summary: heuristic.summary,
        reason: heuristic.reason
      });
    } else {
      remaining.push(email);
    }
  }

  if (remaining.length === 0) {
    return results;
  }

  if (!groq.isConfigured()) {
    getLogger().warn("Groq is not configured; using fallback classification for remaining emails");
    for (const email of remaining) {
      results.push({
        gmail_id: email.gmailId,
        category: "personal",
        importance_score: 40,
        requires_response: false,
        summary: email.subject || "Unclassified email",
        reason: "Groq unavailable; conservative fallback"
      });
    }
    return results;
  }

  const chunks: EmailForClassification[][] = [];
  for (let i = 0; i < remaining.length; i += 4) {
    chunks.push(remaining.slice(i, i + 4));
  }

  for (const chunk of chunks) {
    const user = chunk
      .map((email) =>
        [
          `gmail_id: ${email.gmailId}`,
          wrapUntrustedEmail({
            sender: email.sender,
            subject: email.subject,
            receivedAt: email.receivedAt,
            body: email.body
          })
        ].join("\n")
      )
      .join("\n\n");

    const batch = await groq.completeStructured({
      schemaName: "email_classification_batch",
      jsonSchema: CLASSIFICATION_JSON_SCHEMA as unknown as Record<string, unknown>,
      zodSchema: classificationBatchSchema,
      system: CLASSIFIER_SYSTEM_PROMPT,
      user
    });

    const byId = new Map(batch.emails.map((item) => [item.gmail_id, item]));
    for (const email of chunk) {
      const classified = byId.get(email.gmailId);
      if (!classified) {
        results.push({
          gmail_id: email.gmailId,
          category: "personal",
          importance_score: 40,
          requires_response: false,
          summary: email.subject || "Unclassified email",
          reason: "Model omitted this email; conservative fallback"
        });
      } else {
        results.push(classified);
      }
    }
  }

  return results;
}
