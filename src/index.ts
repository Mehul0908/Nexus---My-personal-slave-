import { Command } from "commander";
import { loadConfig, getMissingRuntimeSecrets } from "./config/index.js";
import { closeDatabase, openDatabase } from "./database/db.js";
import { getDraft, getStats, listDrafts, listRecentEmails, setKv } from "./database/repositories.js";
import { closeLogger, createLogger, getLogger } from "./utils/logger.js";
import { GroqClient } from "./integrations/groq/client.js";
import { classificationBatchSchema, CLASSIFICATION_JSON_SCHEMA } from "./ai/schemas.js";
import { CLASSIFIER_SYSTEM_PROMPT } from "./ai/prompts.js";
import { getGroqUsageSnapshot } from "./integrations/groq/rate-limiter.js";
import { runGmailOAuthFlow } from "./integrations/gmail/oauth.js";
import { createMailboxClient, isMailboxReady } from "./integrations/gmail/factory.js";
import { usingImap } from "./integrations/gmail/mailbox.js";
import { runGmailPoll } from "./workflows/gmail-poll.js";
import { approveAction, listPendingApprovals, rejectAction } from "./services/approval-service.js";
import { startScheduler } from "./services/scheduler.js";
import { startLocalApi } from "./server/local-api.js";
import { getFutureModules } from "./modules/registry.js";
import { planTask } from "./ai/planner.js";
import { startControlApi } from "./server/control-api.js";
import { markServiceStarted, markServiceStopped, setIdle } from "./services/runtime-status.js";
import { closeActivityStreams } from "./server/activity-stream.js";
import { clearServicePid, isDashboardUp, startAutomationService, writeServicePid } from "./services/process-control.js";
import { readDesiredState, writeDesiredState } from "./services/keep-alive.js";

function boot() {
  const config = loadConfig();
  createLogger({
    logDir: config.logDir,
    level: config.logLevel,
    pretty: config.nodeEnv !== "production"
  });
  openDatabase(config.databasePath);
  return config;
}

const program = new Command();
program.name("personal-automation").description("Local personal automation service");

program
  .command("status")
  .description("Show configuration and database status")
  .action(() => {
    const config = boot();
    const report = {
      ok: true,
      node: process.version,
      databasePath: config.databasePath,
      missingSecrets: getMissingRuntimeSecrets(config),
      gmailAuthenticated: isMailboxReady(config),
      gmailMode: usingImap(config) ? "imap" : "oauth",
      groqReady: Boolean(config.groq.apiKey),
      groqUsage: getGroqUsageSnapshot(),
      stats: getStats(),
      futureModules: getFutureModules().map((module) => ({
        id: module.id,
        enabled: module.enabled,
        description: module.description
      }))
    };
    console.log(JSON.stringify(report, null, 2));
  });

program
  .command("groq-test")
  .description("Verify Groq structured JSON classification")
  .action(async () => {
    const config = boot();
    const groq = new GroqClient(config);
    const result = await groq.completeStructured({
      schemaName: "email_classification_batch",
      jsonSchema: CLASSIFICATION_JSON_SCHEMA as unknown as Record<string, unknown>,
      zodSchema: classificationBatchSchema,
      system: CLASSIFIER_SYSTEM_PROMPT,
      user: "gmail_id: test-1\nSender: recruiter@example.com\nSubject: Interview availability\nBody: Are you free Thursday for a software engineer interview?"
    });
    console.log(JSON.stringify({ ok: true, result, usage: getGroqUsageSnapshot() }, null, 2));
  });

program
  .command("auth-gmail")
  .description("Connect Gmail with IMAP app password or OAuth2")
  .action(async () => {
    const config = boot();
    if (!usingImap(config)) {
      await runGmailOAuthFlow(config);
    }
    const gmail = createMailboxClient(config);
    const email = await gmail.getProfileEmail();
    console.log(JSON.stringify({ ok: true, email, mode: usingImap(config) ? "imap" : "oauth" }, null, 2));
  });

program
  .command("gmail-poll")
  .description("Fetch, classify, summarize, and draft replies for new mail")
  .action(async () => {
    const config = boot();
    const result = await runGmailPoll(config);
    console.log(JSON.stringify(result, null, 2));
  });

program
  .command("approvals")
  .description("List pending approvals")
  .action(() => {
    boot();
    console.log(JSON.stringify(listPendingApprovals(), null, 2));
  });

program
  .command("approve")
  .description("Approve a pending action")
  .argument("<id>", "Approval id")
  .action(async (id: string) => {
    const config = boot();
    const result = await approveAction(config, id);
    console.log(JSON.stringify({ ok: true, result }, null, 2));
  });

program
  .command("reject")
  .description("Reject a pending action")
  .argument("<id>", "Approval id")
  .action((id: string) => {
    boot();
    rejectAction(id);
    console.log(JSON.stringify({ ok: true, rejected: id }, null, 2));
  });

program
  .command("drafts")
  .description("List local reply drafts")
  .action(() => {
    boot();
    console.log(JSON.stringify(listDrafts(50), null, 2));
  });

program
  .command("emails")
  .description("List recently processed emails")
  .action(() => {
    boot();
    console.log(JSON.stringify(listRecentEmails(20), null, 2));
  });

program
  .command("draft-show")
  .argument("<id>", "Draft id")
  .action((id: string) => {
    boot();
    console.log(JSON.stringify(getDraft(id) ?? { error: "not found" }, null, 2));
  });

program
  .command("plan")
  .argument("<request>", "Natural language request")
  .action(async (request: string) => {
    const config = boot();
    const plan = await planTask(config, request);
    console.log(JSON.stringify(plan, null, 2));
  });

program
  .command("ui")
  .description("Open the local dashboard in the browser")
  .action(async () => {
    const config = boot();
    const open = (await import("open")).default;
    await open(`http://127.0.0.1:${config.localApi.port}`);
    console.log(`Open http://127.0.0.1:${config.localApi.port}`);
  });

program
  .command("control")
  .description("Run the always-on start/stop control page")
  .action(async () => {
    const config = boot();
    process.on("uncaughtException", (error) => {
      getLogger().error({ err: error }, "Control uncaught exception; watchdog will restart it");
      process.exit(1);
    });
    process.on("unhandledRejection", (error) => {
      getLogger().error({ err: error }, "Control unhandled rejection");
    });
    startControlApi(config);
    getLogger().info(`Control page: http://127.0.0.1:${config.controlPort}`);
    if (readDesiredState(config) === "running" && !(await isDashboardUp(config))) {
      await startAutomationService(config);
    }
  });

program
  .command("start")
  .description("Run the background service, scheduler, and localhost API")
  .action(async () => {
    const config = boot();
    if (!config.localApi.token) {
      throw new Error("INTERNAL_API_TOKEN is missing. Run npm run setup:env");
    }
    if (await isDashboardUp(config)) {
      getLogger().info("Automation service is already running");
      closeDatabase();
      closeLogger();
      process.exit(0);
    }
    writeDesiredState(config, "running");
    writeServicePid(config);
    markServiceStarted(config.gmail.pollIntervalMinutes);
    process.on("uncaughtException", (error) => {
      getLogger().error({ err: error }, "Uncaught exception; watchdog will restart the service");
      process.exit(1);
    });
    process.on("unhandledRejection", (error) => {
      getLogger().error({ err: error }, "Unhandled rejection");
    });
    setKv("followup_scan_lock", "0");
    setKv("job_tracker_sync_lock", "0");
    startScheduler(config);
    const server = startLocalApi(config, config.localApi.token, {
      onStop: () => {
        getLogger().info("Stop requested from dashboard");
        writeDesiredState(config, "stopped");
        markServiceStopped();
        closeActivityStreams();
        clearServicePid(config);
        server.close();
        closeDatabase();
        closeLogger();
        process.exit(0);
      }
    });
    for (const module of getFutureModules()) {
      if (module.enabled) {
        await module.start();
      }
    }
    getLogger().info("Personal automation service is running");
    if (isMailboxReady(config)) {
      try {
        await runGmailPoll(config);
      } catch (error) {
        getLogger().error({ err: error }, "Initial Gmail poll failed");
      }
    } else {
      getLogger().warn("Gmail is not connected yet. Add GMAIL_ADDRESS and GMAIL_APP_PASSWORD, then run npm run auth:gmail");
    }
    try {
      const { runProductivityCycle } = await import("./workflows/productivity-cycle.js");
      await runProductivityCycle(config);
    } catch (error) {
      getLogger().error({ err: error }, "Initial productivity cycle failed");
    }
    try {
      const { runJobHunt } = await import("./services/job-hunter-service.js");
      await runJobHunt(config, { pollMail: false, fetchFeeds: true, notify: true });
    } catch (error) {
      getLogger().error({ err: error }, "Initial job hunt failed");
    }
    setIdle();
  });

program.hook("postAction", () => {
  const command = process.argv[2];
  if (command !== "start" && command !== "control") {
    closeDatabase();
    closeLogger();
  }
});

program.parseAsync(process.argv).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
  closeDatabase();
  closeLogger();
});
