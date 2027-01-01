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
});
