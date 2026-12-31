import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { listJobs } from "../src/database/productivity-repo.js";
import { saveProfile } from "../src/services/profile.js";
import { rescoreJobs } from "../src/workflows/productivity-cycle.js";

const config = loadConfig();
openDatabase(config.databasePath);

const resumeText = fs.readFileSync(path.join(config.dataDir, "resume.txt"), "utf8");
const profile = saveProfile(config, {
  fullName: "Mehul Sain",
  email: "mehulsain1603@gmail.com",
  phone: "+91 9057902949",
  skills: [
    "javascript",
    "typescript",
    "python",
    "sql",
    "postgresql",
    "mongodb",
    "react",
    "react.js",
    "next.js",
    "tailwind",
    "html",
    "css",
    "node.js",
    "nodejs",
    "express",
    "rest api",
    "webhook",
    "aws",
    "docker",
    "git",
    "github",
    "ocr",
    "razorpay",
    "llm",
    "generative ai",
    "full stack",
    "vercel"
  ],
  resumeText
});

const scored = rescoreJobs(config);
const jobs = listJobs(10).map((job) => ({
  title: job.title,
  score: job.score,
  reasons: job.scoreReasons
}));

console.log(
  JSON.stringify(
    {
      saved: {
        fullName: profile.fullName,
        email: profile.email,
        phone: profile.phone,
        skillCount: profile.skills.length,
        resumeChars: profile.resumeText.length
      },
      scored,
      jobs
    },
    null,
    2
  )
);

closeDatabase();
