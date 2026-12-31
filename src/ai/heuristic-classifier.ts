import type { EmailCategory } from "../database/repositories.js";

export interface HeuristicInput {
  sender: string;
  subject: string;
  body: string;
  headers?: Record<string, string> | undefined;
}

export interface HeuristicResult {
  category: EmailCategory;
  importanceScore: number;
  requiresResponse: boolean;
  summary: string;
  reason: string;
}

function header(headers: Record<string, string> | undefined, name: string): string {
  if (!headers) return "";
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
  return found?.[1] ?? "";
}

function includesAny(text: string, needles: string[]): boolean {
  return needles.some((needle) => text.includes(needle));
}

export function heuristicClassify(input: HeuristicInput): HeuristicResult | undefined {
  const sender = input.sender.toLowerCase();
  const subject = input.subject.toLowerCase();
  const body = input.body.toLowerCase();
  const combined = `${subject}\n${body}`;
  const listUnsubscribe = header(input.headers, "list-unsubscribe");
  const precedence = header(input.headers, "precedence").toLowerCase();

  const spamNeedles = ["you have won", "crypto giveaway", "urgent wire transfer", "verify your account immediately"];
  if (includesAny(combined, spamNeedles)) {
    return {
      category: "spam",
      importanceScore: 5,
      requiresResponse: false,
      summary: "Likely spam or phishing based on common scam language.",
      reason: "Matched spam heuristic"
    };
  }

  const importantNeedles = [
    "security alert",
    "verification code",
    "2-step verification",
    "suspicious sign-in",
    "password reset",
    "unusual activity"
  ];
  if (includesAny(`${sender}\n${combined}`, importantNeedles)) {
    return {
      category: "important",
      importanceScore: 90,
      requiresResponse: false,
      summary: input.subject || "Security or account alert",
      reason: "Matched important/security heuristic"
    };
  }

  const jobNeedles = [
    "job alert",
    "job alerts",
    "you may be a fit",
    "interview",
    "job opportunity",
    "application received",
    "we are hiring",
    "your application",
    "software development engineer",
    "developer role"
  ];
  if (includesAny(`${sender}\n${combined}`, jobNeedles)) {
    return {
      category: "job_opportunities",
      importanceScore: 70,
      requiresResponse: subject.includes("interview") || body.includes("please reply"),
      summary: input.subject || "Possible job-related email",
      reason: "Matched job heuristic"
    };
  }

  if (includesAny(combined, ["run failed", "workflow failed", "build failed"])) {
    return {
      category: "work",
      importanceScore: 65,
      requiresResponse: false,
      summary: input.subject || "Work or CI notification",
      reason: "Matched work/CI heuristic"
    };
  }

  const promoNeedles = ["% off", "sale ends", "unsubscribe", "newsletter", "last chance"];
  if (
    listUnsubscribe ||
    precedence === "bulk" ||
    precedence === "list" ||
    sender.includes("newsletter") ||
    includesAny(combined, promoNeedles)
  ) {
    return {
      category: "promotional",
      importanceScore: 15,
      requiresResponse: false,
      summary: input.subject || "Promotional or automated message",
      reason: "Matched promotional/automated heuristic"
    };
  }

  return undefined;
}
