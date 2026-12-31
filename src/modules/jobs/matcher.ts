import { scoreJobAgainstSkills, type JobOpportunity } from "./index.js";
import type { UserProfile } from "../../services/profile.js";

export function scoreAgainstProfile(job: JobOpportunity, profile: UserProfile): { score: number; reasons: string[] } {
  const skillScore = scoreJobAgainstSkills(job, profile.skills);
  const resume = profile.resumeText.toLowerCase();
  const extra = profile.skills.filter((skill) => resume.includes(skill.toLowerCase()) && skillScore.reasons.every((reason) => !reason.toLowerCase().includes(skill.toLowerCase())));
  const reasons = [...skillScore.reasons];
  if (profile.resumeText && extra.length > 0) {
    reasons.push(`Resume mentions: ${extra.join(", ")}`);
  }
  const titleBoost = profile.skills.some((skill) => job.title.toLowerCase().includes(skill.toLowerCase())) ? 10 : 0;
  return {
    score: Math.min(100, skillScore.score + titleBoost),
    reasons: reasons.length > 0 ? reasons : ["No skill overlap found"]
  };
}
