import { isRetryableError, RateLimitError } from "./errors.js";

export interface RetryOptions {
  retries: number;
  minDelayMs: number;
  maxDelayMs: number;
  factor?: number;
  onRetry?: (attempt: number, error: unknown, delayMs: number) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function jitter(ms: number): number {
  const spread = Math.floor(ms * 0.2);
  return ms + Math.floor(Math.random() * (spread + 1));
}

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  const factor = options.factor ?? 2;
  let attempt = 0;
  let delay = options.minDelayMs;

  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      const retryable = isRetryableError(error);
      if (!retryable || attempt > options.retries) {
        throw error;
      }

      let waitMs = Math.min(delay, options.maxDelayMs);
      if (error instanceof RateLimitError) {
        waitMs = Math.max(waitMs, error.retryAfterMs);
      }
      waitMs = jitter(waitMs);
      options.onRetry?.(attempt, error, waitMs);
      await sleep(waitMs);
      delay = Math.min(delay * factor, options.maxDelayMs);
    }
  }
}
