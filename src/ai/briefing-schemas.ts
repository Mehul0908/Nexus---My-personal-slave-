import { z } from "zod";

export const briefingLinkSchema = z
  .object({
    title: z.string().min(1).max(200),
    reason: z.string().min(1).max(300),
    recordType: z.enum(["email", "draft", "reminder", "job", "event", "approval", "system", "followup"]),
    recordId: z.string().min(1).max(120)
  })
  .strict();

export const briefingAiSchema = z
  .object({
    overview: z.string().min(1).max(800),
    topPriorities: z.array(briefingLinkSchema).max(3),
    attention: z.array(briefingLinkSchema).max(6),
    nextActions: z.array(briefingLinkSchema).max(6),
    deadlineRisks: z.array(briefingLinkSchema).max(6),
    followUps: z.array(briefingLinkSchema).max(6)
  })
  .strict();

export type BriefingLink = z.infer<typeof briefingLinkSchema>;
export type BriefingAiResult = z.infer<typeof briefingAiSchema>;

const linkJson = {
  type: "object",
  additionalProperties: false,
  required: ["title", "reason", "recordType", "recordId"],
  properties: {
    title: { type: "string" },
    reason: { type: "string" },
    recordType: { type: "string", enum: ["email", "draft", "reminder", "job", "event", "approval", "system", "followup"] },
    recordId: { type: "string" }
  }
} as const;

export const BRIEFING_AI_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["overview", "topPriorities", "attention", "nextActions", "deadlineRisks", "followUps"],
  properties: {
    overview: { type: "string" },
    topPriorities: { type: "array", items: linkJson },
    attention: { type: "array", items: linkJson },
    nextActions: { type: "array", items: linkJson },
    deadlineRisks: { type: "array", items: linkJson },
    followUps: { type: "array", items: linkJson }
  }
} as const;
