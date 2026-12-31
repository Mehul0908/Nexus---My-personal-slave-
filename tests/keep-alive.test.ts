import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, resetConfigCache } from "../src/config/index.js";
import { readDesiredState, writeDesiredState } from "../src/services/keep-alive.js";
import { tsxCliPath } from "../src/services/process-control.js";

describe("keep alive", () => {
  const originalDataDir = process.env.DATA_DIR;

  afterEach(() => {
    if (originalDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = originalDataDir;
    }
    resetConfigCache();
  });

  it("defaults to running and remembers an intentional stop", () => {
    process.env.NODE_ENV = "test";
    process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "pa-keep-"));
    const config = loadConfig({ reload: true });
    expect(readDesiredState(config)).toBe("running");
    writeDesiredState(config, "stopped");
    expect(readDesiredState(config)).toBe("stopped");
    writeDesiredState(config, "running");
    expect(readDesiredState(config)).toBe("running");
  });

  it("points service spawn at the local tsx CLI", () => {
    process.env.NODE_ENV = "test";
    const config = loadConfig({ reload: true });
    expect(tsxCliPath(config).replace(/\\/g, "/")).toContain("node_modules/tsx/dist/cli.mjs");
    expect(fs.existsSync(tsxCliPath(config))).toBe(true);
  });
});
