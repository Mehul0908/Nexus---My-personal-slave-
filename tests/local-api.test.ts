import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { closeDatabase, openDatabase } from "../src/database/db.js";
import { startLocalApi } from "../src/server/local-api.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";

describe("local API", () => {
  let server: Server | undefined;

  afterEach(async () => {
    await new Promise<void>((resolve) => {
      if (!server) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
    closeDatabase();
    resetConfigCache();
    process.env.DASHBOARD_PIN = "";
    process.env.DASHBOARD_LAN_ACCESS = "false";
  });

  it("rejects missing tokens and serves health on localhost", async () => {
    process.env.NODE_ENV = "test";
    process.env.LOCAL_API_PORT = "18787";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = loadConfig({ reload: true });
    openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-api-")), "test.db"));
    server = startLocalApi(config, "test-token");

    await new Promise((resolve) => setTimeout(resolve, 150));

    const unauthorized = await fetch("http://127.0.0.1:18787/health");
    expect(unauthorized.status).toBe(401);

    const dashboard = await fetch("http://127.0.0.1:18787/");
    expect(dashboard.status).toBe(200);
    const html = await dashboard.text();
    expect(html).toContain("NEXUS");
    expect(html).toContain("Start / Resume");
    expect(html).toContain("What NEXUS does");
    const cookie = dashboard.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("pa_session=");

    const authorized = await fetch("http://127.0.0.1:18787/health", {
      headers: { "x-automation-token": "test-token" }
    });
    expect(authorized.status).toBe(200);
    const body = (await authorized.json()) as { ok: boolean };
    expect(body.ok).toBe(true);

    const cookieHealth = await fetch("http://127.0.0.1:18787/health", {
      headers: { cookie: cookie.split(";")[0] ?? "" }
    });
    expect(cookieHealth.status).toBe(200);
  });

  it("deletes a task through the reminders API", async () => {
    process.env.NODE_ENV = "test";
    process.env.LOCAL_API_PORT = "18788";
    process.env.INTERNAL_API_TOKEN = "test-token";
    const config = loadConfig({ reload: true });
    openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-api-del-")), "test.db"));
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const created = await fetch("http://127.0.0.1:18788/reminders", {
      method: "POST",
      headers: { "content-type": "application/json", "x-automation-token": "test-token" },
      body: JSON.stringify({ title: "Delete me", dueAt: new Date().toISOString() })
    });
    expect(created.status).toBe(200);
    const { id } = (await created.json()) as { id: string };

    const deleted = await fetch(`http://127.0.0.1:18788/reminders/${id}`, {
      method: "DELETE",
      headers: { "x-automation-token": "test-token" }
    });
    expect(deleted.status).toBe(200);

    const listed = await fetch("http://127.0.0.1:18788/reminders", {
      headers: { "x-automation-token": "test-token" }
    });
    const body = (await listed.json()) as { reminders: Array<{ id: string }> };
    expect(body.reminders.some((item) => item.id === id)).toBe(false);

    const missing = await fetch(`http://127.0.0.1:18788/reminders/${id}`, {
      method: "DELETE",
      headers: { "x-automation-token": "test-token" }
    });
    expect(missing.status).toBe(404);
  });

  it("requires the dashboard PIN before showing private data", async () => {
    process.env.NODE_ENV = "test";
    process.env.LOCAL_API_PORT = "18794";
    process.env.INTERNAL_API_TOKEN = "test-token";
    process.env.DASHBOARD_PIN = "246810";
    process.env.DASHBOARD_LAN_ACCESS = "true";
    const config = loadConfig({ reload: true });
    openDatabase(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pa-api-pin-")), "test.db"));
    server = startLocalApi(config, "test-token");
    await new Promise((resolve) => setTimeout(resolve, 150));

    const loginPage = await fetch("http://127.0.0.1:18794/");
    expect(loginPage.status).toBe(200);
    expect(loginPage.headers.get("set-cookie")).toBeNull();
    const loginHtml = await loginPage.text();
    expect(loginHtml).toContain("NEXUS PIN");
    expect(loginHtml).not.toContain("What NEXUS does");

    const blocked = await fetch("http://127.0.0.1:18794/health");
    expect(blocked.status).toBe(401);

    const wrong = await fetch("http://127.0.0.1:18794/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "000000" })
    });
    expect(wrong.status).toBe(401);

    const login = await fetch("http://127.0.0.1:18794/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "246810" })
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("pa_session=");

    const dashboard = await fetch("http://127.0.0.1:18794/", {
      headers: { cookie: cookie.split(";")[0] ?? "" }
    });
    const html = await dashboard.text();
    expect(html).toContain("What NEXUS does");

    const health = await fetch("http://127.0.0.1:18794/health", {
      headers: { cookie: cookie.split(";")[0] ?? "" }
    });
    expect(health.status).toBe(200);
  });
});
