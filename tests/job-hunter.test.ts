import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { upsertEmail } from "../src/database/repositories.js";
import { parseJobAlertEmail, parseLinkedInAlert } from "../src/modules/jobs/alert-parser.js";
import { locationLooksReachable, softwareish } from "../src/modules/jobs/feeds.js";
import { extractAlertJobsFromMail, listHuntJobs } from "../src/services/job-hunter-service.js";

const LINKEDIN_BODY = `Your job alert for India
Software Development Engineer
Complyance
Chennai
View job: https://www.linkedin.com/comm/jobs/view/4506515462/?trackingId=abc

---------------------------------------------------------
Software Engineer
FCS Filings
Chennai
Apply with resume & profile
View job: https://www.linkedin.com/comm/jobs/view/4506523467/?trackingId=def
`;

function testConfig() {
  process.env.NODE_ENV = "test";
  process.env.TZ = "Asia/Kolkata";
  process.env.ENABLE_WINDOWS_TOAST = "false";
  process.env.JOB_HUNT_MAX_AGE_HOURS = "48";
  process.env.JOB_HUNT_MIN_SCORE = "35";
  return loadConfig({ reload: true });
}

describe("job hunter", () => {
  afterEach(() => {
    closeDatabase();
    resetConfigCache();
  });

  it("splits a LinkedIn digest into separate apply links", () => {
    const jobs = parseLinkedInAlert(LINKEDIN_BODY);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.title).toBe("Software Development Engineer");
    expect(jobs[0]?.company).toBe("Complyance");
    expect(jobs[0]?.url).toBe("https://www.linkedin.com/jobs/view/4506515462/");
    expect(jobs[1]?.id).toBe("linkedin:4506523467");
  });

  it("keeps India and remote roles, drops far-away onsite roles", () => {
    expect(locationLooksReachable("Chennai")).toBe(true);
    expect(locationLooksReachable("Remote")).toBe(true);
    expect(locationLooksReachable("USA")).toBe(false);
    expect(locationLooksReachable("Dubai, United Arab Emirates")).toBe(false);
    expect(locationLooksReachable("Mexico")).toBe(false);
    expect(softwareish("Software Engineer")).toBe(true);
    expect(softwareish("Business Development Manager")).toBe(false);
  });

  it("ignores marketing emails that are not real job alerts", () => {
    expect(
      parseJobAlertEmail({
        sender: "Bayt.com",
        senderEmail: "notify@bayt.com",
        subject: "New year, new job? Your 2027 head start is here",
        body: "Set job alerts for the roles you want. https://www.bayt.com/en/international/jobs/"
      })
    ).toEqual([]);
  });

  it("stores extracted alert jobs with apply URLs", () => {
    const config = testConfig();
    openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-hunt-")), "test.db"));
    upsertEmail({
      gmailId: "imap:1:1",
      threadId: "thr-1",
      sender: "LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>",
      senderEmail: "jobalerts-noreply@linkedin.com",
      subject: "Complyance Software Development Engineer",
      receivedAt: new Date().toISOString(),
      snippet: "Your job alert for India",
      bodyText: LINKEDIN_BODY,
      category: "job_opportunities",
      importanceScore: 70,
      summary: "Job alert",
      requiresResponse: false,
      classifiedBy: "heuristic"
    });
    const extracted = extractAlertJobsFromMail(config);
    expect(extracted.created).toBe(2);
    const listed = listHuntJobs(config);
    expect(listed.every((job) => Boolean(job.url))).toBe(true);
    expect(listed[0]?.applyUrl).toContain("linkedin.com/jobs/view/");
    expect(parseJobAlertEmail({
      sender: "LinkedIn Job Alerts",
      senderEmail: "jobalerts-noreply@linkedin.com",
      subject: "alert",
      body: LINKEDIN_BODY
    })).toHaveLength(2);
  });
});
