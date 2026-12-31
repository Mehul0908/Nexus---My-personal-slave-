import { z } from "zod";
import type { AppConfig } from "../../config/index.js";
import { GroqClient } from "../../integrations/groq/client.js";
import type { JobRecord } from "../../database/productivity-repo.js";
import type { UserProfile } from "../../services/profile.js";
import { sanitizeUntrustedText } from "../../security/untrusted-input.js";
import { safeEmitAutomationEvent } from "../../services/event-service.js";

const documentSchema = z.object({
  content: z.string().min(20).max(8000)
});

const DOCUMENT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["content"],
  properties: { content: { type: "string" } }
} as const;

export async function draftJobDocument(
  config: AppConfig,
  job: JobRecord,
  profile: UserProfile,
  docType: "cover_letter" | "resume"
): Promise<string> {
  const groq = new GroqClient(config);
  const fallback =
    docType === "cover_letter"
      ? `Dear Hiring Team,\n\nI am interested in the ${job.title} role${job.company ? ` at ${job.company}` : ""}. My background includes ${profile.skills.join(", ")}.\n\n${profile.resumeText.slice(0, 800)}\n\nThank you,\n${profile.fullName || "Applicant"}`
      : `${profile.fullName || "Applicant"}\n${profile.email}\n${profile.phone}\n\nSkills: ${profile.skills.join(", ")}\n\n${profile.resumeText || "Add your resume text in the dashboard profile."}\n\nTarget role: ${job.title}`;

  const emitGenerated = (content: string) => {
    safeEmitAutomationEvent({
      eventType: docType === "cover_letter" ? "jobs.cover_letter.generated" : "jobs.resume.generated",
      category: "jobs",
      title: docType === "cover_letter" ? "Cover letter generated" : "Resume customization generated",
      description: `${job.title}`.slice(0, 160),
      status: "succeeded",
      sourceModule: "jobs-documents",
      relatedId: job.id,
      metadata: { docType, length: content.length }
    });
    return content;
  };

  if (!groq.isConfigured()) {
    return emitGenerated(fallback);
  }

  const result = await groq.completeStructured({
    schemaName: "job_document",
    jsonSchema: DOCUMENT_JSON_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: documentSchema,
    system:
      docType === "cover_letter"
        ? "Write a concise cover letter in the candidate's voice. Use only facts from the resume and profile. Do not invent employers, degrees, or metrics. Return JSON only with a content field containing the letter."
        : "Rewrite the candidate resume for this role. Keep the candidate as the subject. Use only facts from the resume and profile. Do not invent employers, degrees, or metrics. Do not restate the job posting as if it were the resume. Return JSON only with a content field containing the tailored resume.",
    user: [
      `Document type: ${docType}`,
      `Candidate: ${profile.fullName} ${profile.email} ${profile.phone}`,
      `Skills: ${profile.skills.join(", ")}`,
      `Resume:\n${sanitizeUntrustedText(profile.resumeText, 4000)}`,
      `Job title: ${sanitizeUntrustedText(job.title, 200)}`,
      `Company: ${sanitizeUntrustedText(job.company ?? "", 200)}`,
      `Job description:\n${sanitizeUntrustedText(job.description ?? "", 3000)}`
    ].join("\n\n")
  });
  return emitGenerated(result.content);
}
