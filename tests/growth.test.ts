import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { getGrowthDay, upsertGrowthDay } from "../src/database/growth-repo.js";
import { addDays } from "../src/services/briefing-time.js";
import {
  completeGrowthTrack,
  currentGrowthStreak,
  getGrowthSnapshot,
  longestGrowthStreak,
  updateGrowthSettings
} from "../src/services/growth-service.js";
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
  process.env.GMAIL_ADDRESS = "";
  process.env.GMAIL_APP_PASSWORD = "";
  process.env.GROQ_API_KEY = "";
  return loadConfig({ reload: true });
}

function todayKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

describe("growth practice", () => {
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

  it("assigns one stable DSA and system design question for the day", () => {
    const config = testConfig();
    openTempDb("pa-growth-day-");
    const first = getGrowthSnapshot(config);
    const second = getGrowthSnapshot(config);
    expect(first.today.dsa.question.track).toBe("dsa");
    expect(first.today.systemDesign.question.track).toBe("system_design");
    expect(first.today.dsa.question.id).toBe(second.today.dsa.question.id);
    expect(first.today.systemDesign.question.id).toBe(second.today.systemDesign.question.id);
    expect(first.today.dsa.difficulty).toBe("medium");
    expect(first.streak).toBe(0);
    expect(DASHBOARD_HTML).toContain("Growth");
    expect(DASHBOARD_HTML).toContain("Daily DSA and system design");
  });

  it("reassigns only unfinished tracks when difficulty changes", () => {
    const config = testConfig();
    openTempDb("pa-growth-diff-");
    const initial = getGrowthSnapshot(config);
    completeGrowthTrack(config, "dsa", "used a hash map");
    const updated = updateGrowthSettings(config, { dsaDifficulty: "hard", systemDesignDifficulty: "easy" });
    expect(updated.today.dsa.question.id).toBe(initial.today.dsa.question.id);
    expect(updated.today.dsa.status).toBe("done");
    expect(updated.today.systemDesign.difficulty).toBe("easy");
    expect(updated.today.systemDesign.question.difficulty).toBe("easy");
    expect(updated.settings.dsaDifficulty).toBe("hard");
  });

  it("counts a streak only after both tracks are done", () => {
    const config = testConfig();
    openTempDb("pa-growth-streak-");
    const today = todayKey();
    const yesterday = addDays(today, -1);
    upsertGrowthDay({
      dayKey: yesterday,
      dsaQuestionId: "dsa-easy-pair-sum",
      dsaDifficulty: "easy",
      dsaStatus: "done",
      dsaNotes: null,
      dsaCompletedAt: new Date().toISOString(),
      systemDesignQuestionId: "sd-easy-url-shortener",
      systemDesignDifficulty: "easy",
      systemDesignStatus: "done",
      systemDesignNotes: null,
      systemDesignCompletedAt: new Date().toISOString()
    });
    getGrowthSnapshot(config);
    expect(currentGrowthStreak(
      [
        getGrowthDay(yesterday)!,
        getGrowthDay(today)!
      ],
      today
    )).toBe(1);
    completeGrowthTrack(config, "dsa");
    expect(getGrowthSnapshot(config).streak).toBe(1);
    const done = completeGrowthTrack(config, "system_design", "cache redirects");
    expect(done.today.complete).toBe(true);
    expect(done.streak).toBe(2);
    expect(done.longestStreak).toBe(2);
    expect(longestGrowthStreak([getGrowthDay(yesterday)!, getGrowthDay(today)!])).toBe(2);
  });

  it("serves Growth through the local API", async () => {
    process.env.LOCAL_API_PORT = "18796";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = testConfig();
    openTempDb("pa-growth-api-");
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const unauthorized = await fetch("http://127.0.0.1:18796/growth");
    expect(unauthorized.status).toBe(401);

    const snapshot = await fetch("http://127.0.0.1:18796/growth", {
      headers: { "x-automation-token": "test-token" }
    });
    expect(snapshot.status).toBe(200);
    const body = (await snapshot.json()) as {
      today: { dsa: { question: { id: string } }; systemDesign: { question: { id: string } } };
    };
    expect(body.today.dsa.question.id).toBeTruthy();
    expect(body.today.systemDesign.question.id).toBeTruthy();

    const bad = await fetch("http://127.0.0.1:18796/growth/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-automation-token": "test-token" },
      body: JSON.stringify({ dsaDifficulty: "expert" })
    });
    expect(bad.status).toBe(400);

    const complete = await fetch("http://127.0.0.1:18796/growth/complete", {
      method: "POST",
      headers: { "content-type": "application/json", "x-automation-token": "test-token" },
      body: JSON.stringify({ track: "dsa", notes: "dry run" })
    });
    expect(complete.status).toBe(200);
    const completed = (await complete.json()) as { today: { dsa: { status: string; notes: string } } };
    expect(completed.today.dsa.status).toBe("done");
    expect(completed.today.dsa.notes).toBe("dry run");
  });
});
