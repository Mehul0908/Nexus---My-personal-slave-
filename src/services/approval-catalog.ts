export const APPROVAL_CATEGORIES = [
  "EMAIL_SEND",
  "JOB_APPLICATION_SUBMIT",
  "CALENDAR_CREATE",
  "OTHER"
] as const;

export const APPROVAL_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "expired",
  "executing",
  "executed",
  "failed",
  "cancelled"
] as const;

export const RISK_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export type ApprovalCategory = (typeof APPROVAL_CATEGORIES)[number];
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const DEFAULT_APPROVAL_TTL_MS = 72 * 60 * 60 * 1000;

export const RISK_EXPLANATIONS: Record<RiskLevel, string> = {
  LOW: "Local, reversible bookkeeping with no external side effects.",
  MEDIUM: "Local data change that can be reviewed later, such as creating a calendar event.",
  HIGH: "Sensitive local action that changes automation behavior or stored records.",
  CRITICAL: "External action that can send email or submit a job application."
};

const ACTION_CATEGORY: Record<string, ApprovalCategory> = {
  send_email: "EMAIL_SEND",
  submit_application: "JOB_APPLICATION_SUBMIT",
  calendar_create: "CALENDAR_CREATE"
};

export function categoryForAction(actionType: string): ApprovalCategory {
  return ACTION_CATEGORY[actionType] ?? "OTHER";
}

export function riskForAction(actionType: string): { level: RiskLevel; explanation: string } {
  if (actionType === "send_email") {
    return {
      level: "CRITICAL",
      explanation: "Sending email is an external action and still requires ALLOW_GMAIL_SEND=true after approval."
    };
  }
  if (actionType === "submit_application") {
    return {
      level: "CRITICAL",
      explanation: "Submitting a job application is an external action and still requires ALLOW_JOB_SUBMIT=true after approval."
    };
  }
  if (actionType === "calendar_create") {
    return { level: "MEDIUM", explanation: RISK_EXPLANATIONS.MEDIUM };
  }
  return { level: "MEDIUM", explanation: RISK_EXPLANATIONS.MEDIUM };
}

export function titleForAction(actionType: string): string {
  if (actionType === "send_email") return "Send email";
  if (actionType === "submit_application") return "Submit job application";
  if (actionType === "calendar_create") return "Create calendar event";
  return `Review ${actionType}`;
}

export const VALID_TRANSITIONS: Record<ApprovalStatus, ApprovalStatus[]> = {
  pending: ["approved", "rejected", "expired", "cancelled"],
  approved: ["executing", "expired", "cancelled"],
  executing: ["executed", "failed"],
  rejected: [],
  expired: [],
  executed: [],
  failed: [],
  cancelled: []
};

export function canTransition(from: ApprovalStatus, to: ApprovalStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
