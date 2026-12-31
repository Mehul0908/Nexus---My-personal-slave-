import type { AppConfig } from "../config/index.js";
import { markNotificationDelivered, recordNotification } from "../database/repositories.js";
import { getLogger } from "../utils/logger.js";
import { showWindowsToast } from "./windows-toast.js";
import { safeEmitAutomationEvent } from "../services/event-service.js";

export async function notifyUser(
  config: AppConfig,
  title: string,
  body: string,
  relatedId?: string
): Promise<void> {
  const id = recordNotification("local", title, body, relatedId);
  safeEmitAutomationEvent({
    eventType: "productivity.notification.triggered",
    category: "productivity",
    title: "Notification triggered",
    description: title.slice(0, 160),
    status: "succeeded",
    sourceModule: "notifier",
    relatedId: id,
    dedupeKey: `productivity.notification.triggered:${id}`,
    metadata: relatedId ? { relatedId } : {}
  });
  getLogger().info({ title, relatedId }, "Notification recorded");
  if (config.notifications.enableWindowsToast && config.nodeEnv !== "test") {
    await showWindowsToast(config.dataDir, title, body);
  }
  markNotificationDelivered(id);
}
