import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import type { AppConfig } from "../../config/index.js";
import type { UserProfile } from "../../services/profile.js";
import { AppError } from "../../utils/errors.js";
import { getLogger } from "../../utils/logger.js";
import { classifyErrorCategory, safeEmitAutomationEvent } from "../../services/event-service.js";

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true, channel: "chrome" });
  } catch {
    return await chromium.launch({ headless: true, channel: "msedge" });
  }
}

export interface FormFillResult {
  url: string;
  filled: string[];
  screenshotPath: string;
  submitBlocked: true;
}

function assertHttpUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AppError("Only http/https application URLs are allowed", { code: "INVALID_URL" });
  }
  return url;
}

export async function previewAndFillForm(config: AppConfig, targetUrl: string, profile: UserProfile): Promise<FormFillResult> {
  const url = assertHttpUrl(targetUrl);
  const browser = await launchBrowser();
  const page = await browser.newPage();
  const filled: string[] = [];

  try {
    await page.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 30000 });

    const fillers: Array<{ labels: string[]; value: string; key: string }> = [
      { key: "name", value: profile.fullName, labels: ["name", "full name", "your name"] },
      { key: "email", value: profile.email, labels: ["email", "e-mail"] },
      { key: "phone", value: profile.phone, labels: ["phone", "mobile", "contact"] }
    ];

    for (const filler of fillers) {
      if (!filler.value) continue;
      for (const label of filler.labels) {
        const locator = page.getByLabel(new RegExp(label, "i")).first();
        if (await locator.count()) {
          await locator.fill(filler.value);
          filled.push(filler.key);
          break;
        }
      }
    }

    const screenshotPath = path.join(config.dataDir, `apply-preview-${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    getLogger().info({ url: url.toString(), filled }, "Filled application form preview without submitting");
    safeEmitAutomationEvent({
      eventType: "jobs.application.previewed",
      category: "jobs",
      title: "Application preview generated",
      description: "Form filled for review. Submit remains blocked until approval.",
      status: "succeeded",
      sourceModule: "jobs-apply",
      metadata: { filled, submitBlocked: true }
    });
    return { url: url.toString(), filled, screenshotPath, submitBlocked: true };
  } catch (error) {
    safeEmitAutomationEvent({
      eventType: "jobs.application.previewed",
      category: "jobs",
      title: "Application preview failed",
      description: error instanceof Error ? error.message : "Preview failed.",
      status: "failed",
      sourceModule: "jobs-apply",
      errorCategory: classifyErrorCategory(error)
    });
    throw error;
  } finally {
    await browser.close();
    if (!fs.existsSync(config.dataDir)) {
      fs.mkdirSync(config.dataDir, { recursive: true });
    }
  }
}

export async function submitApprovedForm(targetUrl: string): Promise<{ submitted: boolean; url: string }> {
  const url = assertHttpUrl(targetUrl);
  const browser = await launchBrowser();
  const page = await browser.newPage();
  try {
    await page.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 30000 });
    const submit = page.locator('button[type="submit"], input[type="submit"]').first();
    if (!(await submit.count())) {
      throw new AppError("No submit button found on the application page", { code: "NO_SUBMIT" });
    }
    await submit.click();
    await page.waitForTimeout(1500);
    return { submitted: true, url: url.toString() };
  } finally {
    await browser.close();
  }
}
