import type { AutomationModule } from "../types.js";
import { listRecentEmails } from "../../database/repositories.js";
import { getLogger } from "../../utils/logger.js";

export function buildDailySummary(): string {
  const emails = listRecentEmails(10);
  if (emails.length === 0) {
    return "No processed emails yet.";
  }
  return emails
    .map((email) => `- [${email.category ?? "unclassified"}] ${email.subject} — ${email.sender}`)
    .join("\n");
}

export const productivityModule: AutomationModule = {
  id: "productivity",
  name: "Personal productivity",
  enabled: true,
  description: "Daily email summaries and local task tracking. Calendar integration can be added later.",
  async start() {
    getLogger().info({ summary: buildDailySummary() }, "Productivity module ready");
  },
  async stop() {
    return;
  }
};
