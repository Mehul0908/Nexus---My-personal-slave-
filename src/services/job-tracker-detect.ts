import type { StoredEmail } from "../database/repositories.js";
import type { JobRecord } from "../database/productivity-repo.js";
import { sanitizeUntrustedText } from "../security/untrusted-input.js";

export type RecruitmentEventType =
  | "application_confirmation"
  | "interview"
  | "assessment"
  | "rejection"
  | "offer"
  | "recruiter";

export interface RecruitmentDetection {
  eventType: RecruitmentEventType;
  suggestedStatus: "APPLIED" | "INTERVIEW" | "ASSESSMENT" | "REJECTED" | "OFFER" | null;
  extractedAt: string | null;
  reason: string;
}

export interface JobMatch {
  job: JobRecord;
  confidence: number;
  reasons: string[];
}

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
  september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};

export function emailText(email: StoredEmail): string {
  return sanitizeUntrustedText(
    `${email.sender}\n${email.senderEmail ?? ""}\n${email.subject}\n${email.summary ?? ""}\n${email.bodyText ?? email.snippet ?? ""}`,
    8000
  );
}

export function extractReliableDate(text: string): string | null {
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})[ T](\d{2}:\d{2})\b/);
  if (iso?.[1] && iso[2]) {
    const date = new Date(`${iso[1]}T${iso[2]}:00`);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }

  const named = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(20\d{2})\s+(\d{1,2}:\d{2})\b/i
  );
  if (named?.[1] && named[2] && named[3] && named[4]) {
    const day = Number(named[1]);
    const month = MONTHS[named[2].toLowerCase()];
    const year = Number(named[3]);
    if (month !== undefined) {
      const [hour, minute] = named[4].split(":").map(Number);
      const date = new Date(year, month, day, hour ?? 0, minute ?? 0, 0);
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
  }
  return null;
}

export function classifyRecruitmentEmail(email: StoredEmail): RecruitmentDetection | null {
  const text = emailText(email).toLowerCase();
  if (isJobAlertDigest(email, text)) {
    return null;
  }

  if (/\b(offer letter|pleased to offer|job offer|we are delighted to offer|compensation package)\b/.test(text)) {
    return {
      eventType: "offer",
      suggestedStatus: "OFFER",
      extractedAt: extractReliableDate(text),
      reason: "The email contains offer language."
    };
  }
  if (/\b(unfortunately|not moving forward|other candidates|regret to inform|unable to offer|application was unsuccessful)\b/.test(text)) {
    return {
      eventType: "rejection",
      suggestedStatus: "REJECTED",
      extractedAt: null,
      reason: "The email contains rejection language."
    };
  }
  if (/\b(interview invitation|invite you to interview|schedule an interview|interview scheduled|phone screen|onsite interview)\b/.test(text)) {
    return {
      eventType: "interview",
      suggestedStatus: "INTERVIEW",
      extractedAt: extractReliableDate(emailText(email)),
      reason: "The email contains interview invitation language."
    };
  }
  if (/\b(assessment|coding challenge|hackerrank|codility|take[- ]home|online test)\b/.test(text)) {
    return {
      eventType: "assessment",
      suggestedStatus: "ASSESSMENT",
      extractedAt: extractReliableDate(emailText(email)),
      reason: "The email contains assessment language."
    };
  }
  if (/\b(thank you for applying|application received|we received your application|application submitted|thanks for applying)\b/.test(text)) {
    return {
      eventType: "application_confirmation",
      suggestedStatus: "APPLIED",
      extractedAt: null,
      reason: "The email confirms that an application was received."
    };
  }
  if (/\b(recruiter|hiring manager|talent partner|sourcer)\b/.test(text) || /recruit/i.test(email.senderEmail ?? email.sender)) {
    return {
      eventType: "recruiter",
      suggestedStatus: null,
      extractedAt: extractReliableDate(emailText(email)),
      reason: "The email looks like recruiter communication."
    };
  }
  return null;
}

export function matchEmailToJobs(email: StoredEmail, jobs: JobRecord[]): JobMatch[] {
  const text = emailText(email).toLowerCase();
  const sender = `${email.sender} ${email.senderEmail ?? ""}`.toLowerCase();
  const matches: JobMatch[] = [];

  for (const job of jobs) {
    const reasons: string[] = [];
    let confidence = 0;
    if (job.sourceEmailId && job.sourceEmailId === email.gmailId) {
      confidence += 0.7;
      reasons.push("source email");
    }
    const company = (job.company ?? "").trim().toLowerCase();
    if (company.length >= 3 && (text.includes(company) || sender.includes(company))) {
      confidence += 0.35;
      reasons.push("company");
    }
    const titleTokens = tokenize(job.title);
    const titleHits = titleTokens.filter((token) => text.includes(token)).length;
    if (titleTokens.length > 0 && titleHits >= Math.min(2, titleTokens.length)) {
      confidence += 0.3;
      reasons.push("role");
    } else if (titleHits === 1 && titleTokens.length === 1) {
      confidence += 0.2;
      reasons.push("role");
    }
    if (job.recruiterEmail && email.senderEmail && job.recruiterEmail.toLowerCase() === email.senderEmail.toLowerCase()) {
      confidence += 0.4;
      reasons.push("recruiter email");
    }
    if (job.url && text.includes(job.url.toLowerCase())) {
      confidence += 0.25;
      reasons.push("job url");
    }
    if (confidence >= 0.3) {
      matches.push({ job, confidence: Math.min(0.99, Number(confidence.toFixed(2))), reasons });
    }
  }

  return matches.sort((a, b) => b.confidence - a.confidence);
}

export function isHighConfidenceMatch(matches: JobMatch[]): boolean {
  const best = matches[0];
  if (!best) return false;
  if (matches.length > 1 && matches[1] && matches[1].confidence >= best.confidence - 0.05) {
    return false;
  }
  return best.confidence >= 0.85 && best.reasons.includes("company") && (best.reasons.includes("role") || best.reasons.includes("source email") || best.reasons.includes("recruiter email"));
}

function isJobAlertDigest(email: StoredEmail, text: string): boolean {
  if (email.category === "job_opportunities" && /\b(job alert|jobs you may|recommended jobs|new jobs for you)\b/.test(text)) {
    return true;
  }
  return /\b(jobalerts-noreply|jobs-noreply|noreply@linkedin)\b/.test(`${email.senderEmail ?? ""} ${email.sender}`.toLowerCase());
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((token) => token.length >= 4 && !["with", "from", "role", "jobs", "this"].includes(token));
}
