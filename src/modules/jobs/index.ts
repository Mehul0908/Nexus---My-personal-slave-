import type { AutomationModule } from "../types.js";
import { getLogger } from "../../utils/logger.js";

export interface JobOpportunity {
  id: string;
  title: string;
  company: string;
  url: string;
  description: string;
}

export interface JobScore {
  jobId: string;
  score: number;
  reasons: string[];
}

function normalizeSkillText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#]/g, "");
}

export function scoreJobAgainstSkills(job: JobOpportunity, skills: string[]): JobScore {
  const haystack = normalizeSkillText(`${job.title} ${job.description}`);
  const matched = [...new Set(
    skills
      .map((skill) => skill.trim())
      .filter((skill) => {
        const needle = normalizeSkillText(skill);
        return needle.length >= 2 && haystack.includes(needle);
      })
      .map((skill) => skill.toLowerCase())
  )];
  const score = matched.length === 0 ? 0 : Math.min(100, 40 + (matched.length - 1) * 15);
  return {
    jobId: job.id,
    score,
    reasons: matched.map((skill) => `Matched skill: ${skill}`)
  };
}

export const jobsModule: AutomationModule = {
  id: "jobs",
  name: "Job applications",
  enabled: true,
  description:
    "Scores opportunities against your skills and prepares drafts. Final submission always requires explicit approval. Browser form filling uses Playwright only where a site permits automation.",
  async start() {
    getLogger().info("Job module ready: scoring, drafts, and approval-gated applications");
  },
  async stop() {
    return;
  }
};
