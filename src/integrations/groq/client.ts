import Groq from "groq-sdk";
import { APIError } from "groq-sdk";
import type { ZodType } from "zod";
import type { AppConfig } from "../../config/index.js";
import { AuthError, RateLimitError, ValidationError } from "../../utils/errors.js";
import { getLogger } from "../../utils/logger.js";
import { withRetry } from "../../utils/retry.js";
import { assertGroqBudget, recordGroqUsage } from "./rate-limiter.js";
import {
  classifyErrorCategory,
  safeEmitAutomationEvent,
  safeFinishWorkflowExecution,
  safeStartWorkflowExecution
} from "../../services/event-service.js";
import { randomUUID } from "node:crypto";

export interface StructuredRequest<T> {
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: ZodType<T>;
  system: string;
  user: string;
  estimatedTokens?: number;
  temperature?: number;
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4) + 200;
}

export class GroqClient {
  private readonly groq: Groq | undefined;

  constructor(private readonly config: AppConfig) {
    this.groq = config.groq.apiKey ? new Groq({ apiKey: config.groq.apiKey }) : undefined;
  }

  isConfigured(): boolean {
    return Boolean(this.groq);
  }

  async completeStructured<T>(request: StructuredRequest<T>): Promise<T> {
    if (!this.groq) {
      throw new AuthError("GROQ_API_KEY is not configured");
    }

    const estimated = request.estimatedTokens ?? estimateTokens(`${request.system}\n${request.user}`);
    const requestId = randomUUID();
    const execution = safeStartWorkflowExecution("groq_request", requestId);
    let retryCount = 0;
    try {
    assertGroqBudget(
      {
        maxRequestsPerDay: this.config.groq.maxRequestsPerDay,
        maxRequestsPerMinute: this.config.groq.maxRequestsPerMinute,
        maxTokensPerMinute: this.config.groq.maxTokensPerMinute
      },
      estimated
    );

    const log = getLogger();

    const raw = await withRetry(
      async () => {
        try {
          const completion = await this.groq!.chat.completions.create({
            model: this.config.groq.model,
            temperature: request.temperature ?? 0.1,
            messages: [
              { role: "system", content: request.system },
              { role: "user", content: request.user }
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: request.schemaName,
                strict: true,
                schema: request.jsonSchema
              }
            }
          });

          const content = completion.choices[0]?.message?.content;
          if (!content) {
            throw new ValidationError("Groq returned an empty response");
          }

          const usageTokens =
            (completion.usage?.total_tokens ?? estimated);
          recordGroqUsage(usageTokens);
          return content;
        } catch (error) {
          if (error instanceof APIError) {
            if (error.status === 401 || error.status === 403) {
              throw new AuthError("Groq authentication failed. Check GROQ_API_KEY.", { status: error.status });
            }
            if (error.status === 429) {
              const retryAfterHeader = error.headers?.get?.("retry-after");
              const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : 20_000;
              throw new RateLimitError("Groq rate limit exceeded", Number.isFinite(retryAfterMs) ? retryAfterMs : 20_000, {
                status: 429
              });
            }
            if (error.status && error.status >= 500) {
              throw new RateLimitError(`Groq temporary error ${error.status}`, 5_000, { status: error.status });
            }
          }
          throw error;
        }
      },
      {
        retries: 3,
        minDelayMs: 1000,
        maxDelayMs: 20_000,
        onRetry: (attempt, error, delayMs) => {
          retryCount = attempt;
          log.warn({ attempt, delayMs, err: error }, "Retrying Groq request");
        }
      }
    );

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new ValidationError("Groq returned invalid JSON", { raw, cause: String(error) });
    }

    const validated = request.zodSchema.safeParse(parsed);
    if (!validated.success) {
      throw new ValidationError("Groq JSON failed schema validation", validated.error.flatten());
    }
    const finished = safeFinishWorkflowExecution(execution?.id, "succeeded", { retryCount });
    safeEmitAutomationEvent({
      eventType: "system.groq.completed",
      category: "system",
      title: "Groq request completed",
      description: `${request.schemaName} completed.`,
      status: "succeeded",
      sourceModule: "groq-client",
      relatedId: requestId,
      retryCount,
      metadata: { schemaName: request.schemaName, model: this.config.groq.model },
      ...(execution?.id ? { executionId: execution.id } : {}),
      ...(finished?.startedAt ? { startedAt: finished.startedAt } : {}),
      ...(finished?.completedAt ? { completedAt: finished.completedAt } : {}),
      ...(finished?.durationMs != null ? { durationMs: finished.durationMs } : {})
    });
    return validated.data;
    } catch (error) {
      const finished = safeFinishWorkflowExecution(execution?.id, "failed", {
        errorCategory: classifyErrorCategory(error),
        retryCount
      });
      const budgetLimit = error instanceof RateLimitError && /budget reached/i.test(error.message);
      if (!budgetLimit) {
        safeEmitAutomationEvent({
          eventType: error instanceof RateLimitError ? "system.rate_limit.reached" : "system.groq.failed",
          category: "system",
          title: error instanceof RateLimitError ? "Rate limit reached" : "Groq request failed",
          description: error instanceof Error ? error.message : "Groq request failed.",
          status: "failed",
          sourceModule: "groq-client",
          relatedId: requestId,
          errorCategory: classifyErrorCategory(error),
          retryCount,
          metadata: { schemaName: request.schemaName },
          ...(execution?.id ? { executionId: execution.id } : {}),
          ...(finished?.durationMs != null ? { durationMs: finished.durationMs } : {})
        });
      }
      throw error;
    }
  }
}
