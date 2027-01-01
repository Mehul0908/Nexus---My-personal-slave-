import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, getDatabase, openDatabase } from "../src/database/db.js";
import { completeReminder, createReminder, deleteReminder, getReminder, listReminders } from "../src/database/productivity-repo.js";
import { remindUnfinishedTasks } from "../src/services/task-overdue-mail.js";

function openTempDb(): void {
  openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-task-")), "test.db"));
}

describe("task delete and overdue mail", () => {
  afterEach(() => {
    closeDatabase();
    resetConfigCache();
  });

  it("deletes a stored task", () => {
    openTempDb();
    const id = createReminder({ title: "Call recruiter", dueAt: new Date().toISOString() });
    expect(deleteReminder(id)).toBe(true);
    expect(getReminder(id)).toBeUndefined();
    expect(listReminders()).toHaveLength(0);
    expect(deleteReminder(id)).toBe(false);
  });

  it("emails only unfinished tasks older than 24 hours, and only once", async () => {
    process.env.NODE_ENV = "test";
    process.env.ENABLE_WINDOWS_TOAST = "false";
    process.env.GMAIL_ADDRESS = "me@example.com";
    const config = loadConfig({ reload: true });
    openTempDb();

    const oldId = createReminder({ title: "Finish portfolio", dueAt: new Date().toISOString() });
    const freshId = createReminder({ title: "Buy milk", dueAt: new Date().toISOString() });
    const doneId = createReminder({ title: "Already done", dueAt: new Date().toISOString() });
    completeReminder(doneId);
    getDatabase()
      .prepare("UPDATE reminders SET created_at = ? WHERE id IN (?, ?)")
      .run(new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(), oldId, doneId);

    const sent: Array<{ to: string; subject: string; body: string }> = [];
    const first = await remindUnfinishedTasks(config, async (input) => {
      sent.push(input);
    });
    expect(first).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(config.gmail.address);
    expect(sent[0]?.subject).toContain("Finish portfolio");
    expect(sent[0]?.body).toContain("more than 24 hours");
    expect(getReminder(freshId)?.overdueEmailedAt).toBeNull();

    const second = await remindUnfinishedTasks(config, async (input) => {
      sent.push(input);
    });
    expect(second).toBe(0);
    expect(sent).toHaveLength(1);
  });
});
