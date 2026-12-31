import { z } from "zod";

export const COMMAND_INTENTS = [
  "EMAIL_SEARCH",
  "EMAIL_SUMMARY",
  "FOLLOWUP_LIST",
  "APPROVAL_LIST",
  "APPROVAL_APPROVE",
  "APPROVAL_REJECT",
  "JOB_SEARCH",
  "CALENDAR_QUERY",
  "CREATE_REMINDER",
  "PRODUCTIVITY_SUMMARY",
  "DAILY_BRIEFING",
  "TOP_PRIORITIES",
  "MISSED_TODAY",
  "EVENING_RECAP",
  "APPROACHING_DEADLINES",
  "SYSTEM_STATUS",
  "HELP",
  "UNKNOWN"
] as const;

export const COMMAND_ACTIONS = [
  "search_emails",
  "summarize_emails",
  "list_followups",
  "list_pending_approvals",
  "list_high_risk_approvals",
  "approve_approval",
  "reject_approval",
  "search_jobs",
  "query_calendar",
  "create_reminder",
  "productivity_summary",
  "get_today_briefing",
  "get_top_priorities",
  "get_missed_today",
  "get_evening_recap",
  "get_approaching_deadlines",
  "system_status",
  "help"
] as const;

export const commandIntentSchema = z.enum(COMMAND_INTENTS);
export const commandActionSchema = z.enum(COMMAND_ACTIONS);

function stripNulls(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null));
}

export const commandParametersSchema = z.preprocess(
  stripNulls,
  z
    .object({
      query: z.string().max(300).optional(),
      category: z.enum(["important", "work", "personal", "job_opportunities", "promotional", "spam"]).optional(),
      requiresResponse: z.boolean().optional(),
      title: z.string().max(200).optional(),
      dueAt: z.string().max(80).optional(),
      filter: z.string().max(80).optional(),
      minScore: z.number().int().min(0).max(100).optional(),
      approvalId: z.string().uuid().optional(),
      risk: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional()
    })
    .strict()
);

export const proposedActionSchema = z
  .object({
    action: commandActionSchema,
    args: commandParametersSchema.optional()
  })
  .strict();

export const commandPlanSchema = z
  .object({
    intent: commandIntentSchema,
    parameters: commandParametersSchema,
    explanation: z.string().min(1).max(500),
    requiresConfirmation: z.boolean(),
    proposedActions: z.array(proposedActionSchema).max(5)
  })
  .strict();

export type CommandIntent = z.infer<typeof commandIntentSchema>;
export type CommandAction = z.infer<typeof commandActionSchema>;
export type CommandParameters = z.infer<typeof commandParametersSchema>;
export type ProposedAction = z.infer<typeof proposedActionSchema>;
export type CommandPlan = z.infer<typeof commandPlanSchema>;

const COMMAND_PARAMETER_KEYS = [
  "query",
  "category",
  "requiresResponse",
  "title",
  "dueAt",
  "filter",
  "minScore",
  "approvalId",
  "risk"
] as const;

const COMMAND_PARAMETER_PROPERTIES = {
  query: { type: ["string", "null"] },
  category: {
    type: ["string", "null"],
    enum: ["important", "work", "personal", "job_opportunities", "promotional", "spam", null]
  },
  requiresResponse: { type: ["boolean", "null"] },
  title: { type: ["string", "null"] },
  dueAt: { type: ["string", "null"] },
  filter: { type: ["string", "null"] },
  minScore: { type: ["integer", "null"] },
  approvalId: { type: ["string", "null"] },
  risk: { type: ["string", "null"], enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL", null] }
} as const;

export const COMMAND_PLAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "parameters", "explanation", "requiresConfirmation", "proposedActions"],
  properties: {
    intent: { type: "string", enum: [...COMMAND_INTENTS] },
    parameters: {
      type: "object",
      additionalProperties: false,
      required: [...COMMAND_PARAMETER_KEYS],
      properties: COMMAND_PARAMETER_PROPERTIES
    },
    explanation: { type: "string" },
    requiresConfirmation: { type: "boolean" },
    proposedActions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["action", "args"],
        properties: {
          action: { type: "string", enum: [...COMMAND_ACTIONS] },
          args: {
            type: "object",
            additionalProperties: false,
            required: [...COMMAND_PARAMETER_KEYS],
            properties: COMMAND_PARAMETER_PROPERTIES
          }
        }
      }
    }
  }
} as const;

export const WRITE_ACTIONS = new Set<CommandAction>(["create_reminder", "approve_approval", "reject_approval"]);
export const FORBIDDEN_ACTIONS = new Set(["send_email", "submit_application", "exec_shell", "run_sql"]);
