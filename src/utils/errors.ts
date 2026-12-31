export class AppError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(
    message: string,
    options: { code: string; retryable?: boolean; details?: unknown; cause?: unknown }
  ) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }
}

export class ConfigError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, { code: "CONFIG_ERROR", retryable: false, details });
    this.name = "ConfigError";
  }
}

export class RateLimitError extends AppError {
  readonly retryAfterMs: number;

  constructor(message: string, retryAfterMs: number, details?: unknown) {
    super(message, { code: "RATE_LIMIT", retryable: true, details });
    this.name = "RateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class AuthError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, { code: "AUTH_ERROR", retryable: false, details });
    this.name = "AuthError";
  }
}

export class ApprovalRequiredError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, { code: "APPROVAL_REQUIRED", retryable: false, details });
    this.name = "ApprovalRequiredError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, { code: "VALIDATION_ERROR", retryable: false, details });
    this.name = "ValidationError";
  }
}

export function isRetryableError(error: unknown): boolean {
  if (error instanceof AppError) {
    return error.retryable;
  }
  if (error instanceof Error) {
    const text = `${error.name} ${error.message}`.toLowerCase();
    return (
      text.includes("econnreset") ||
      text.includes("etimedout") ||
      text.includes("enotfound") ||
      text.includes("network") ||
      text.includes("429") ||
      text.includes("503") ||
      text.includes("502")
    );
  }
  return false;
}
