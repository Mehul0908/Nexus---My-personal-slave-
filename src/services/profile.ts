import fs from "node:fs";
import path from "node:path";
import type { AppConfig } from "../config/index.js";
import { getKv, setKv } from "../database/repositories.js";

export interface UserProfile {
  fullName: string;
  email: string;
  phone: string;
  skills: string[];
  resumeText: string;
}

const PROFILE_KEY = "user_profile";

export function defaultProfile(config: AppConfig): UserProfile {
  return {
    fullName: "",
    email: config.gmail.address,
    phone: "",
    skills: ["javascript", "typescript", "node.js", "python", "sql"],
    resumeText: ""
  };
}

export function loadProfile(config: AppConfig): UserProfile {
  const raw = getKv(PROFILE_KEY);
  const resumePath = path.join(config.dataDir, "resume.txt");
  const fileResume = fs.existsSync(resumePath) ? fs.readFileSync(resumePath, "utf8") : "";
  if (!raw) {
    const profile = defaultProfile(config);
    profile.resumeText = fileResume;
    return profile;
  }
  const parsed = JSON.parse(raw) as UserProfile;
  return {
    ...defaultProfile(config),
    ...parsed,
    skills: parsed.skills?.length ? parsed.skills : defaultProfile(config).skills,
    resumeText: parsed.resumeText || fileResume
  };
}

export function saveProfile(config: AppConfig, profile: UserProfile): UserProfile {
  const cleaned: UserProfile = {
    fullName: profile.fullName.trim(),
    email: profile.email.trim() || config.gmail.address,
    phone: profile.phone.trim(),
    skills: profile.skills.map((skill) => skill.trim()).filter(Boolean),
    resumeText: profile.resumeText.trim()
  };
  setKv(PROFILE_KEY, JSON.stringify(cleaned));
  fs.writeFileSync(path.join(config.dataDir, "resume.txt"), cleaned.resumeText, "utf8");
  return cleaned;
}
