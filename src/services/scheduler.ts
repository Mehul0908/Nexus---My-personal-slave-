import cron from "node-cron";
import type { AppConfig } from "../config/index.js";
import { runGmailPoll } from "../workflows/gmail-poll.js";
import { getLogger } from "../utils/logger.js";
import { isMailboxReady } from "../integrations/gmail/factory.js";
import { runProductivityCycle } from "../workflows/productivity-cycle.js";
import { isPaused, recordRuntimeError, setIdle } from "./runtime-status.js";
import { maybeRunScheduledBriefings } from "./briefing-service.js";
import { maybeScanFollowups } from "./followup-service.js";
import { maybeSyncJobTracker } from "./job-tracker-service.js";
import { maybeRunJobHunt } from "./job-hunter-service.js";

export function startScheduler(config: AppConfig): void {
  const minutes = config.gmail.pollIntervalMinutes;
  const schedule = minutes >= 1 && minutes <= 59 ? `*/${minutes} * * * *` : "*/15 * * * *";
  if (!cron.validate(schedule)) {
    throw new Error(`Invalid Gmail poll schedule: ${schedule}`);
  }
  getLogger().info({ schedule }, "Starting background scheduler");

  cron.schedule(schedule, async () => {
    if (isPaused()) {
      getLogger().info("Skipping scheduled work because automation is paused");
      return;
    }
    if (!isMailboxReady(config)) {
      getLogger().warn("Skipping Gmail poll because Gmail is not connected");
      return;
    }
    try {
      await runGmailPoll(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled Gmail poll failed");
    }
    try {
      await runProductivityCycle(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled productivity cycle failed");
    }
    try {
      await maybeRunScheduledBriefings(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled briefing generation failed");
    }
    try {
      await maybeScanFollowups(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled follow-up scan failed");
    }
    try {
      await maybeSyncJobTracker(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled job tracker sync failed");
    }
    try {
      await maybeRunJobHunt(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled job hunt failed");
    }
    setIdle();
  });

  const huntMinutes = config.jobHunt.intervalMinutes;
  const huntSchedule = huntMinutes >= 1 && huntMinutes <= 59 ? `*/${huntMinutes} * * * *` : "*/5 * * * *";
  cron.schedule(huntSchedule, async () => {
    if (isPaused()) {
      return;
    }
    try {
      await maybeRunJobHunt(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled job hunt failed");
    }
    setIdle();
  });

  cron.schedule("*/15 * * * *", async () => {
    if (isPaused()) {
      return;
    }
    try {
      await runProductivityCycle(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Reminder/alert cycle failed");
    }
    try {
      await maybeRunScheduledBriefings(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled briefing generation failed");
    }
    try {
      await maybeScanFollowups(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled follow-up scan failed");
    }
    try {
      await maybeSyncJobTracker(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled job tracker sync failed");
    }
    try {
      await maybeRunJobHunt(config);
    } catch (error) {
      recordRuntimeError(error instanceof Error ? error.message : String(error));
      getLogger().error({ err: error }, "Scheduled job hunt failed");
    }
    setIdle();
  });
}
