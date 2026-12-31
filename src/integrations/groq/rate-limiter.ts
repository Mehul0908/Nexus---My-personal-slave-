import { getRateUsage, incrementRateUsage } from "../../database/repositories.js";
import { RateLimitError } from "../../utils/errors.js";
import { safeEmitAutomationEvent } from "../../services/event-service.js";

export interface GroqBudget {
  maxRequestsPerDay: number;
  maxRequestsPerMinute: number;
  maxTokensPerMinute: number;
}

function dayKey(date = new Date()): string {
  return `day:${date.toISOString().slice(0, 10)}`;
}

function minuteKey(date = new Date()): string {
  return `minute:${date.toISOString().slice(0, 16)}`;
}

export function assertGroqBudget(budget: GroqBudget, estimatedTokens: number): void {
  const day = getRateUsage("groq", dayKey());
  const minute = getRateUsage("groq", minuteKey());

  const emitLimit = (reason: string, details: Record<string, unknown>) => {
    safeEmitAutomationEvent({
      eventType: "system.rate_limit.reached",
      category: "system",
      title: "Rate limit reached",
      description: reason,
      status: "failed",
      sourceModule: "groq-rate-limiter",
      errorCategory: "rate_limit",
      dedupeKey: `system.rate_limit.reached:${reason}:${dayKey()}:${minuteKey()}`,
      metadata: details
    });
  };

  if (day.requestCount >= budget.maxRequestsPerDay) {
    emitLimit("Groq daily request budget reached", { used: day.requestCount, limit: budget.maxRequestsPerDay });
    throw new RateLimitError("Groq daily request budget reached", 60 * 60 * 1000, {
      used: day.requestCount,
      limit: budget.maxRequestsPerDay
    });
  }
  if (minute.requestCount >= budget.maxRequestsPerMinute) {
    emitLimit("Groq per-minute request budget reached", { used: minute.requestCount, limit: budget.maxRequestsPerMinute });
    throw new RateLimitError("Groq per-minute request budget reached", 15_000, {
      used: minute.requestCount,
      limit: budget.maxRequestsPerMinute
    });
  }
  if (minute.tokenCount + estimatedTokens > budget.maxTokensPerMinute) {
    emitLimit("Groq per-minute token budget reached", { used: minute.tokenCount, limit: budget.maxTokensPerMinute });
    throw new RateLimitError("Groq per-minute token budget reached", 15_000, {
      used: minute.tokenCount,
      limit: budget.maxTokensPerMinute
    });
  }
}

export function recordGroqUsage(tokens: number): void {
  incrementRateUsage("groq", dayKey(), 1, tokens);
  incrementRateUsage("groq", minuteKey(), 1, tokens);
}

export function getGroqUsageSnapshot(): {
  dayRequests: number;
  minuteRequests: number;
  minuteTokens: number;
} {
  const day = getRateUsage("groq", dayKey());
  const minute = getRateUsage("groq", minuteKey());
  return {
    dayRequests: day.requestCount,
    minuteRequests: minute.requestCount,
    minuteTokens: minute.tokenCount
  };
}
