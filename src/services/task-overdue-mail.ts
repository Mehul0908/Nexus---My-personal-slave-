import type { AppConfig } from "../config/index.js";
import {
  markReminderOverdueEmailed,
  unfinishedRemindersOlderThan,
  type ReminderRecord
} from "../database/productivity-repo.js";
import { hasNotificationRelatedId } from "../database/repositories.js";
import { createMailboxClient, isMailboxReady } from "../integrations/gmail/factory.js";
import { usingImap } from "../integrations/gmail/mailbox.js";
import { notifyUser } from "../notifications/notifier.js";
import { formatLocalTime } from "../notifications/copy.js";
import { getLogger } from "../utils/logger.js";

const OVERDUE_MS = 24 * 60 * 60 * 1000;

export type TaskMailSender = (input: { to: string; subject: string; body: string }) => Promise<void>;

export function overdueTaskCutoff(now = Date.now()): string {
  return new Date(now - OVERDUE_MS).toISOString();
}

export function taskOverdueMailCopy(task: ReminderRecord, timeZone: string): { subject: string; body: string } {
  return {
    subject: `Task still unfinished: ${task.title}`.slice(0, 120),
    body: [
      "This task has been open for more than 24 hours and is still not done.",
      "",
      `Task: ${task.title}`,
      `Added: ${formatLocalTime(task.createdAt, timeZone)}`,
      `Due: ${formatLocalTime(task.dueAt, timeZone)}`,
      "",
      "Open NEXUS Tasks, finish it, or delete it if it is no longer needed."
    ].join("\n")
  };
}

async function sendWithMailbox(config: AppConfig, input: { to: string; subject: string; body: string }): Promise<void> {
  const gmail = createMailboxClient(config);
  if (usingImap(config)) {
    await gmail.sendDraft("", input);
    return;
  }
  const draftId = await gmail.createDraft(input);
  await gmail.sendDraft(draftId, input);
}

export async function remindUnfinishedTasks(
  config: AppConfig,
  send?: TaskMailSender,
  now = Date.now()
): Promise<number> {
  const tasks = unfinishedRemindersOlderThan(overdueTaskCutoff(now));
  if (!tasks.length) return 0;

  const to = config.gmail.address.trim();
  const sender = send ?? ((input) => sendWithMailbox(config, input));
  let sent = 0;
  for (const task of tasks) {
    const copy = taskOverdueMailCopy(task, config.timezone);
    const relatedId = `task-overdue:${task.id}`;
    if (!hasNotificationRelatedId(relatedId)) {
      await notifyUser(
        config,
        "Task still unfinished",
        `${task.title} has been open for more than 24 hours. Finish it or delete it.`,
        relatedId
      );
    }

    if (config.nodeEnv === "test" && !send) {
      markReminderOverdueEmailed(task.id);
      sent += 1;
      continue;
    }

    if (!to || !isMailboxReady(config)) {
      getLogger().warn({ taskId: task.id }, "Skipped overdue task email because Gmail is not ready");
      continue;
    }

    try {
      await sender({ to, subject: copy.subject, body: copy.body });
      markReminderOverdueEmailed(task.id);
      sent += 1;
    } catch (error) {
      getLogger().error({ err: error, taskId: task.id }, "Overdue task email failed");
    }
  }
  return sent;
}
