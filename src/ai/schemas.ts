import { z } from "zod";

export const emailCategorySchema = z.enum([
  "important",
  "work",
  "personal",
  "job_opportunities",
  "promotional",
  "spam"
]);

export const classifiedEmailSchema = z.object({
  gmail_id: z.string().min(1),
  category: emailCategorySchema,
  importance_score: z.number().int().min(0).max(100),
  requires_response: z.boolean(),
  summary: z.string().min(1).max(1000),
  reason: z.string().min(1).max(500)
});

export const classificationBatchSchema = z.object({
  emails: z.array(classifiedEmailSchema).min(1)
});

export const replyDraftSchema = z.object({
  subject: z.string().min(1).max(300),
  body: z.string().min(1).max(8000),
  tone: z.enum(["professional", "friendly", "formal", "brief"]),
  confidence: z.number().min(0).max(1)
});

export const taskPlanSchema = z.object({
  intent: z.enum([
    "gmail_triage",
    "draft_reply",
    "daily_summary",
    "status",
    "unknown"
  ]),
  tools: z.array(
    z.enum([
      "classify_email",
      "summarize_email",
      "draft_reply",
      "notify_user",
      "store_email",
      "request_approval",
      "create_gmail_draft",
      "send_email",
      "list_pending_approvals"
    ])
  ),
  requires_approval: z.boolean(),
  notes: z.string().max(500)
});

export type ClassifiedEmail = z.infer<typeof classifiedEmailSchema>;
export type ClassificationBatch = z.infer<typeof classificationBatchSchema>;
export type ReplyDraft = z.infer<typeof replyDraftSchema>;
export type TaskPlan = z.infer<typeof taskPlanSchema>;

export const CLASSIFICATION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["emails"],
  properties: {
    emails: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "gmail_id",
          "category",
          "importance_score",
          "requires_response",
          "summary",
          "reason"
        ],
        properties: {
          gmail_id: { type: "string" },
          category: {
            type: "string",
            enum: ["important", "work", "personal", "job_opportunities", "promotional", "spam"]
          },
          importance_score: { type: "integer" },
          requires_response: { type: "boolean" },
          summary: { type: "string" },
          reason: { type: "string" }
        }
      }
    }
  }
} as const;

export const REPLY_DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "body", "tone", "confidence"],
  properties: {
    subject: { type: "string" },
    body: { type: "string" },
    tone: { type: "string", enum: ["professional", "friendly", "formal", "brief"] },
    confidence: { type: "number" }
  }
} as const;

export const TASK_PLAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "tools", "requires_approval", "notes"],
  properties: {
    intent: {
      type: "string",
      enum: ["gmail_triage", "draft_reply", "daily_summary", "status", "unknown"]
    },
    tools: {
      type: "array",
      items: {
        type: "string",
        enum: [
          "classify_email",
          "summarize_email",
          "draft_reply",
          "notify_user",
          "store_email",
          "request_approval",
          "create_gmail_draft",
          "send_email",
          "list_pending_approvals"
        ]
      }
    },
    requires_approval: { type: "boolean" },
    notes: { type: "string" }
  }
} as const;
