import { PLANNER_SYSTEM_PROMPT } from "./prompts.js";
import { TASK_PLAN_JSON_SCHEMA, taskPlanSchema, type TaskPlan } from "./schemas.js";
import { GroqClient } from "../integrations/groq/client.js";
import { assertAllowedTool } from "../security/command-guard.js";
import type { AppConfig } from "../config/index.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";

export async function planTask(config: AppConfig, requestText: string): Promise<TaskPlan> {
  const groq = new GroqClient(config);
  const safeRequest = sanitizeUntrustedText(requestText, 2000);

  if (!groq.isConfigured()) {
    return {
      intent: "status",
      tools: ["list_pending_approvals"],
      requires_approval: false,
      notes: "Groq is not configured; returning a safe status plan."
    };
  }

  const plan = await groq.completeStructured({
    schemaName: "task_plan",
    jsonSchema: TASK_PLAN_JSON_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: taskPlanSchema,
    system: PLANNER_SYSTEM_PROMPT,
    user: `USER_REQUEST_BEGIN\n${safeRequest}\nUSER_REQUEST_END`
  });

  for (const tool of plan.tools) {
    assertAllowedTool(tool);
  }
  if (plan.tools.includes("send_email")) {
    plan.requires_approval = true;
  }
  return plan;
}
