import { AppError } from "../utils/errors.js";

const ALLOWED_TOOL_NAMES = new Set([
  "classify_email",
  "summarize_email",
  "draft_reply",
  "notify_user",
  "store_email",
  "request_approval",
  "create_gmail_draft",
  "send_email",
  "list_pending_approvals"
]);

const FORBIDDEN_ACTION_PATTERNS = [
  /child_process/i,
  /powershell/i,
  /cmd\.exe/i,
  /rm\s+-rf/i,
  /del\s+\/f/i,
  /format\s+[a-z]:/i,
  /invoke-webrequest/i,
  /curl\s+/i
];

export function assertAllowedTool(toolName: string): void {
  if (!ALLOWED_TOOL_NAMES.has(toolName)) {
    throw new AppError(`Tool is not allowed: ${toolName}`, {
      code: "FORBIDDEN_TOOL",
      retryable: false
    });
  }
}

export function assertNoArbitraryShell(commandText: string): void {
  if (FORBIDDEN_ACTION_PATTERNS.some((pattern) => pattern.test(commandText))) {
    throw new AppError("Arbitrary or dangerous shell commands are blocked", {
      code: "SHELL_BLOCKED",
      retryable: false
    });
  }
}

export function listAllowedTools(): string[] {
  return [...ALLOWED_TOOL_NAMES];
}
