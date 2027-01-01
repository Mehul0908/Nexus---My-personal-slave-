import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { upsertEmail } from "../src/database/repositories.js";
import { getJob, listUpcomingEvents, upsertJob } from "../src/database/productivity-repo.js";
import { listJobActivity } from "../src/database/job-tracker-repo.js";
import {
  classifyRecruitmentEmail,
  extractReliableDate,
  isHighConfidenceMatch,
  matchEmailToJobs
} from "../src/services/job-tracker-detect.js";
import {
  changeJobStatus,
  createTrackerJob,
  draftJobFollowup,
  getJobTrackerAnalytics,
  recordApplicationPrepared,
  scanStoredRecruitmentEmails,
  updateJobTracker
} from "../src/services/job-tracker-service.js";
import { approveAction } from "../src/services/approval-service.js";
import { createApproval } from "../src/database/repositories.js";
import { startLocalApi } from "../src/server/local-api.js";
import { DASHBOARD_HTML } from "../src/server/dashboard.js";

function openTempDb(prefix: string): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), prefix)), "test.db"));
}

function testConfig() {
  process.env.NODE_ENV = "test";
  process.env.TZ = "Asia/Kolkata";
  process.env.ENABLE_WINDOWS_TOAST = "false";
  process.env.ALLOW_GMAIL_SEND = "false";
  process.env.ALLOW_JOB_SUBMIT = "false";
  process.env.GMAIL_ADDRESS = "";
  process.env.GMAIL_APP_PASSWORD = "";
  process.env.GROQ_API_KEY = "";
  return loadConfig({ reload: true });
}

describe("job tracker crm", () => {
  let server: Server | undefined;

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      if (!server) {
        resolve();
        return;
      }
      server.close(() => resolve());
      server = undefined;
    });
    closeDatabase();
    resetConfigCache();
  });

  it("creates, updates, and rejects duplicate jobs", () => {
    testConfig();
    openTempDb("pa-jt-create-");
    const job = createTrackerJob({
      title: "Backend Engineer",
      company: "Acme",
      url: "https://jobs.example/acme-backend",
      source: "manual"
    });
    expect(job.status).toBe("SAVED");
    const updated = updateJobTracker(job.id, { location: "Remote", priority: "high" });
    expect(updated.location).toBe("Remote");
    expect(updated.priority).toBe("high");
    expect(() =>
      createTrackerJob({
        title: "Backend Engineer",
        company: "Acme",
        url: "https://jobs.example/acme-backend"
      })
    ).toThrow(/already exists/i);
  });

  it("records manual status transitions and activity", () => {
    testConfig();
    openTempDb("pa-jt-status-");
    const job = createTrackerJob({ title: "Platform Engineer", company: "Northwind" });
    changeJobStatus(job.id, "APPLIED", "manual");
    expect(getJob(job.id)?.status).toBe("APPLIED");
    expect(getJob(job.id)?.appliedAt).toBeTruthy();
    const activity = listJobActivity(job.id);
    expect(activity.some((item) => item.activityType === "status_manually_changed")).toBe(true);
  });

  it("matches recruitment mail and keeps low-confidence updates as suggestions", () => {
    testConfig();
    openTempDb("pa-jt-mail-");
    const job = createTrackerJob({
      title: "Backend Engineer",
      company: "Acme",
      recruiterEmail: "pat@acme.test"
    });
    upsertEmail({
      gmailId: "mail-low",
      threadId: "t-low",
      sender: "Careers",
      senderEmail: "hello@unknown.test",
      subject: "Interview invitation",
      receivedAt: "2026-12-20T10:00:00.000Z",
      snippet: "We would like to schedule an interview.",
      bodyText: "We would like to schedule an interview for a backend role.",
      category: "work",
      importanceScore: 80,
      summary: "Interview invitation",
      requiresResponse: true,
      classifiedBy: "test"
    });
    const low = scanStoredRecruitmentEmails();
    expect(low.autoUpdated).toBe(0);
    expect(getJob(job.id)?.status).toBe("SAVED");

    upsertEmail({
      gmailId: "mail-high",
      threadId: "t-high",
      sender: "Pat Recruiter",
      senderEmail: "pat@acme.test",
      subject: "Acme Backend Engineer interview invitation",
      receivedAt: "2026-12-21T10:00:00.000Z",
      snippet: "Interview invitation for Backend Engineer at Acme on 2027-01-15 15:30",
      bodyText: "Interview invitation for Backend Engineer at Acme on 2027-01-15 15:30",
      category: "work",
      importanceScore: 90,
      summary: "Interview invitation",
      requiresResponse: true,
      classifiedBy: "test"
    });
    const email = {
      gmailId: "mail-high",
      threadId: "t-high",
      sender: "Pat Recruiter",
      senderEmail: "pat@acme.test",
      subject: "Acme Backend Engineer interview invitation",
      receivedAt: "2026-12-21T10:00:00.000Z",
      snippet: "Interview invitation for Backend Engineer at Acme on 2027-01-15 15:30",
      bodyText: "Interview invitation for Backend Engineer at Acme on 2027-01-15 15:30",
      category: "work" as const,
      importanceScore: 90,
      summary: "Interview invitation",
      requiresResponse: true,
      classifiedBy: "test"
    };
    expect(classifyRecruitmentEmail(email)?.eventType).toBe("interview");
    expect(extractReliableDate(email.bodyText ?? "")).toContain("2027-01-15");
    expect(extractReliableDate("Interview on 2027-01-15")).toBeNull();
    expect(extractReliableDate("Let's talk tomorrow")).toBeNull();
    const matches = matchEmailToJobs(email, [getJob(job.id)!]);
    expect(isHighConfidenceMatch(matches)).toBe(true);
    const high = scanStoredRecruitmentEmails();
    expect(high.autoUpdated).toBeGreaterThan(0);
    expect(getJob(job.id)?.status).toBe("INTERVIEW");
    expect(listUpcomingEvents(10).some((event) => event.relatedId === job.id)).toBe(true);
  });

  it("confirms a pending suggestion and computes honest analytics", () => {
    testConfig();
    openTempDb("pa-jt-analytics-");
    const empty = getJobTrackerAnalytics();
    expect(empty.applicationToInterview).toBeNull();
    expect(empty.interviewToOffer).toBeNull();
    expect(empty.averageResponseTimeMs).toBeNull();

    const job = createTrackerJob({ title: "Data Engineer", company: "Globex" });
    changeJobStatus(job.id, "APPLIED", "manual");
    upsertEmail({
      gmailId: "mail-reject",
      threadId: "t-reject",
      sender: "Globex",
      senderEmail: "jobs@globex.test",
      subject: "Data Engineer update",
      receivedAt: "2026-12-22T10:00:00.000Z",
      snippet: "Unfortunately we are not moving forward.",
      bodyText: "Unfortunately we are not moving forward with other candidates.",
      category: "work",
      importanceScore: 70,
      summary: "Rejection",
      requiresResponse: false,
      classifiedBy: "test"
    });
    scanStoredRecruitmentEmails();
    expect(getJob(job.id)?.status).toBe("APPLIED");
    const analytics = getJobTrackerAnalytics();
    expect(analytics.applied).toBe(1);
    expect(analytics.applicationToInterview).toBe(0);
  });

  it("creates an approval-gated recruiter follow-up draft and keeps submit blocked", async () => {
    const config = testConfig();
    openTempDb("pa-jt-follow-");
    const job = createTrackerJob({
      title: "Backend Engineer",
      company: "Acme",
      recruiterEmail: "pat@acme.test",
      notes: "Applied last week"
    });
    recordApplicationPrepared(job.id);
    expect(getJob(job.id)?.status).toBe("PREPARING");
    const drafted = await draftJobFollowup(config, job.id);
    expect(drafted.sent).toBe(false);
    expect(drafted.approvalId).toBeTruthy();
    const sendResult = (await approveAction(config, drafted.approvalId)) as { sent: boolean };
    expect(sendResult.sent).toBe(false);

    const approvalId = createApproval("submit_application", job.id, {
      url: "https://jobs.example/apply",
      filled: ["email"],
      screenshotPath: "preview.png"
    });
    const submitResult = (await approveAction(config, approvalId)) as { submitted: boolean };
    expect(submitResult.submitted).toBe(false);
    expect(getJob(job.id)?.status).toBe("PREPARING");
  });

  it("serves tracker APIs and keeps the dashboard section", async () => {
    process.env.LOCAL_API_PORT = "18793";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = testConfig();
    openTempDb("pa-jt-api-");
    upsertJob({ title: "Imported Role", company: "Initech", status: "new", sourceEmailId: "mail-import" });

    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));
    const unauthorized = await fetch("http://127.0.0.1:18793/job-tracker");
    expect(unauthorized.status).toBe(401);
    const headers = { "x-automation-token": "test-token", "content-type": "application/json" };
    const listed = await fetch("http://127.0.0.1:18793/job-tracker", { headers });
    const body = (await listed.json()) as { jobs: Array<{ title: string; status: string }> };
    expect(body.jobs.some((job) => job.title === "Imported Role" && job.status === "SAVED")).toBe(true);

    const created = await fetch("http://127.0.0.1:18793/job-tracker", {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "QA Engineer", company: "Initech", priority: "low" })
    });
    expect(created.status).toBe(200);
    const createdBody = (await created.json()) as { job: { id: string } };
    const patched = await fetch(`http://127.0.0.1:18793/job-tracker/${createdBody.job.id}/status`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status: "APPLIED" })
    });
    expect(patched.status).toBe(200);
    const analytics = await fetch("http://127.0.0.1:18793/job-tracker/analytics", { headers });
    expect(analytics.status).toBe(200);
    const dashboard = await fetch("http://127.0.0.1:18793/");
    const html = await dashboard.text();
    expect(html).toContain("Your job applications");
    const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1] ?? "";
    expect(() => new vm.Script(script)).not.toThrow();
    expect(DASHBOARD_HTML).toContain("Check Gmail for replies");
  });
});
