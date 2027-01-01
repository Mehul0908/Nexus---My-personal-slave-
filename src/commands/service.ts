import type { AppConfig } from "../config/index.js";
import { planUserCommand } from "../ai/command-intent.js";
import { FORBIDDEN_ACTIONS, WRITE_ACTIONS, type CommandPlan } from "../ai/command-schemas.js";
import {
  createCommandHistory,
  getCommandHistory,
  listCommandHistory,
  updateCommandHistory
} from "../database/command-repo.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";
import { AppError, RateLimitError, ValidationError } from "../utils/errors.js";
import { executeRegisteredAction } from "./registry.js";
import { formatCommandReply } from "./reply.js";
import { z } from "zod";

const commandBodySchema = z
  .object({
    input: z.string().max(2000).optional(),
    commandId: z.string().uuid().optional(),
    confirm: z.boolean().optional()
  })
  .strict();

export interface CommandResponse {
  commandId: string;
  intent: string;
  status: string;
  requiresConfirmation: boolean;
  plan: CommandPlan | null;
  result?: unknown;
  message: string;
}

function publicError(error: unknown): { status: number; message: string } {
  if (error instanceof RateLimitError) {
    return { status: 429, message: "Groq rate limit reached. Try again in a minute." };
  }
  if (error instanceof ValidationError || (error instanceof AppError && error.code === "VALIDATION_ERROR")) {
    return { status: 400, message: error.message };
  }
  if (error instanceof SyntaxError) {
    return { status: 400, message: "Request body must be valid JSON." };
  }
  if (error instanceof AppError && (error.code === "FORBIDDEN_ACTION" || error.code === "SHELL_BLOCKED")) {
    return { status: 400, message: error.message };
  }
  if (error instanceof AppError && error.code === "NOT_FOUND") {
    return { status: 404, message: error.message };
  }
  if (error instanceof AppError) {
    return { status: 400, message: error.message };
  }
  const text = error instanceof Error ? error.message : String(error);
  if (/sqlite|database/i.test(text)) {
    return { status: 500, message: "Database error while handling the command." };
  }
  return { status: 500, message: "Command failed. Try again or say HELP." };
}

function assertPlanIsSafe(plan: CommandPlan): void {
  for (const item of plan.proposedActions) {
    if (FORBIDDEN_ACTIONS.has(item.action)) {
      throw new AppError("Email sending and job submission stay behind the existing approval gates.", {
        code: "FORBIDDEN_ACTION"
      });
    }
  }
}

async function executePlan(config: AppConfig, plan: CommandPlan): Promise<{ summary: string; data: unknown }> {
  assertPlanIsSafe(plan);
  const sensitiveWrites = plan.proposedActions.filter(
    (item) => item.action === "approve_approval" || item.action === "reject_approval"
  );
  if (sensitiveWrites.length > 1) {
    throw new AppError("Approving or rejecting multiple sensitive actions at once is not allowed.", {
      code: "FORBIDDEN_ACTION"
    });
  }
  if (plan.intent === "UNKNOWN" || plan.proposedActions.length === 0) {
    return {
      summary: "Unknown command. Say HELP to see supported commands.",
      data: { intent: "UNKNOWN" }
    };
  }

  const results = [];
  for (const item of plan.proposedActions) {
    results.push(await executeRegisteredAction(config, item.action, item.args ?? plan.parameters));
  }
  return {
    summary: results.map((item) => item.summary).join(" "),
    data: results.length === 1 ? results[0]?.data : results.map((item) => item.data)
  };
}

export async function handleUserCommand(config: AppConfig, rawBody: unknown): Promise<CommandResponse> {
  const parsedBody = commandBodySchema.safeParse(rawBody ?? {});
  if (!parsedBody.success) {
    throw new ValidationError("Invalid command request. Send input text, or a commandId with confirm true/false.");
  }
  const body = parsedBody.data;

  if (body.commandId) {
    const existing = getCommandHistory(body.commandId);
    if (!existing) {
      throw new AppError("Command not found.", { code: "NOT_FOUND" });
    }
    if (existing.status !== "needs_confirmation") {
      throw new AppError("This command is not waiting for confirmation.", { code: "INVALID_STATE" });
    }
    if (body.confirm === false) {
      updateCommandHistory(existing.id, "cancelled", "Command cancelled.");
      return {
        commandId: existing.id,
        intent: existing.intent,
        status: "cancelled",
        requiresConfirmation: false,
        plan: existing.plan,
        message: "Command cancelled."
      };
    }
    if (body.confirm !== true) {
      throw new ValidationError("This write command needs confirm: true to run, or confirm: false to cancel.");
    }
    if (!existing.plan) {
      throw new AppError("Stored command plan is missing.", { code: "INVALID_STATE" });
    }
    try {
      const executed = await executePlan(config, existing.plan);
      const reply = formatCommandReply(existing.intent, executed.summary, executed.data);
      updateCommandHistory(existing.id, "executed", reply);
      return {
        commandId: existing.id,
        intent: existing.intent,
        status: "executed",
        requiresConfirmation: false,
        plan: existing.plan,
        result: executed.data,
        message: reply
      };
    } catch (error) {
      updateCommandHistory(existing.id, "failed", error instanceof Error ? error.message : "Command failed.");
      throw error;
    }
  }

  const input = sanitizeUntrustedText(body.input ?? "", 2000);
  if (!input) {
    throw new ValidationError("Command text is required.");
  }

  let plan: CommandPlan;
  try {
    plan = await planUserCommand(config, input);
  } catch (error) {
    createCommandHistory({
      userInput: input,
      intent: "UNKNOWN",
      status: "failed",
      resultSummary: error instanceof Error ? error.message : "Command planning failed."
    });
    throw error;
  }
  assertPlanIsSafe(plan);

  if (plan.intent === "UNKNOWN") {
    const blocked = /approval gates/i.test(plan.explanation);
    const commandId = createCommandHistory({
      userInput: input,
      intent: "UNKNOWN",
      status: blocked ? "failed" : "unknown",
      resultSummary: blocked ? plan.explanation : "Unknown command.",
      plan
    });
    if (blocked) {
      throw new AppError(plan.explanation, { code: "FORBIDDEN_ACTION" });
    }
    return {
      commandId,
      intent: "UNKNOWN",
      status: "unknown",
      requiresConfirmation: false,
      plan,
      message: formatCommandReply("UNKNOWN", "Unknown command.", { intent: "UNKNOWN" })
    };
  }

  if (plan.requiresConfirmation || plan.proposedActions.some((item) => WRITE_ACTIONS.has(item.action))) {
    const commandId = createCommandHistory({
      userInput: input,
      intent: plan.intent,
      status: "needs_confirmation",
      resultSummary: "Waiting for confirmation.",
      plan
    });
    return {
      commandId,
      intent: plan.intent,
      status: "needs_confirmation",
      requiresConfirmation: true,
      plan,
      message: "This command will change data. Confirm to continue."
    };
  }

  try {
    const executed = await executePlan(config, plan);
    const reply = formatCommandReply(plan.intent, executed.summary, executed.data);
    const commandId = createCommandHistory({
      userInput: input,
      intent: plan.intent,
      status: "executed",
      resultSummary: reply,
      plan
    });
    return {
      commandId,
      intent: plan.intent,
      status: "executed",
      requiresConfirmation: false,
      plan,
      result: executed.data,
      message: reply
    };
  } catch (error) {
    createCommandHistory({
      userInput: input,
      intent: plan.intent,
      status: "failed",
      resultSummary: error instanceof Error ? error.message : "Command execution failed.",
      plan
    });
    throw error;
  }
}

export function getCommandHistoryList(limit = 30) {
  return listCommandHistory(limit).map((item) => ({
    id: item.id,
    userInput: item.userInput,
    intent: item.intent,
    status: item.status,
    resultSummary: item.resultSummary,
    reply: item.resultSummary,
    createdAt: item.createdAt
  }));
}

export function commandErrorResponse(error: unknown): { status: number; body: { error: string } } {
  const mapped = publicError(error);
  return { status: mapped.status, body: { error: mapped.message } };
}
