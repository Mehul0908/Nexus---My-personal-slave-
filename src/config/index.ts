import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";
import { ConfigError } from "../utils/errors.js";
import { PROJECT_ROOT, resolveFromRoot } from "../utils/paths.js";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  DATA_DIR: z.string().default("./data"),
  LOG_DIR: z.string().default("./logs"),
  TZ: z.string().default("Asia/Kolkata"),
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(""),
  GROQ_API_KEY: z.string().optional().default(""),
  GROQ_MODEL: z.string().default("openai/gpt-oss-20b"),
  GROQ_MAX_REQUESTS_PER_DAY: z.coerce.number().int().positive().default(80),
  GROQ_MAX_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(8),
  GROQ_MAX_TOKENS_PER_MINUTE: z.coerce.number().int().positive().default(7000),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REDIRECT_URI: z.string().url().default("http://127.0.0.1:53682/oauth2callback"),
  GMAIL_ADDRESS: z.string().optional().default(""),
  GMAIL_APP_PASSWORD: z.string().optional().default(""),
  GMAIL_POLL_INTERVAL_MINUTES: z.coerce.number().int().positive().default(15),
  GMAIL_MAX_MESSAGES_PER_POLL: z.coerce.number().int().positive().max(50).default(10),
  GMAIL_LOOKBACK_HOURS: z.coerce.number().int().positive().max(168).default(24),
  REQUIRE_APPROVAL_FOR_SEND: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  ALLOW_GMAIL_SEND: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  ALLOW_JOB_SUBMIT: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  GOOGLE_CALENDAR_ICS_URL: z.string().optional().default(""),
  ENABLE_WINDOWS_TOAST: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  NOTIFY_ON_CATEGORIES: z.string().default("important,work,job_opportunities"),
  N8N_HOST: z.string().default("127.0.0.1"),
  N8N_PORT: z.coerce.number().int().positive().default(5678),
  N8N_PROTOCOL: z.enum(["http", "https"]).default("http"),
  INTERNAL_API_TOKEN: z.string().optional().default(""),
  LOCAL_API_PORT: z.coerce.number().int().positive().default(8787),
  CONTROL_PORT: z.coerce.number().int().positive().default(8786),
  DASHBOARD_PIN: z.string().optional().default(""),
  DASHBOARD_LAN_ACCESS: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  JOB_HUNT_INTERVAL_MINUTES: z.coerce.number().int().positive().max(59).default(5),
  JOB_HUNT_MAX_AGE_HOURS: z.coerce.number().int().positive().max(168).default(48),
  JOB_HUNT_MIN_SCORE: z.coerce.number().int().min(0).max(100).default(35)
});

export type AppConfig = {
  nodeEnv: "development" | "test" | "production";
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace";
  projectRoot: string;
  dataDir: string;
  logDir: string;
  timezone: string;
  tokenEncryptionKey: string;
  groq: {
    apiKey: string;
    model: string;
    maxRequestsPerDay: number;
    maxRequestsPerMinute: number;
    maxTokensPerMinute: number;
  };
  google: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  };
  gmail: {
    pollIntervalMinutes: number;
    maxMessagesPerPoll: number;
    lookbackHours: number;
    address: string;
    appPassword: string;
  };
  security: {
    requireApprovalForSend: boolean;
    allowGmailSend: boolean;
    allowJobSubmit: boolean;
  };
  calendar: {
    icsUrl: string;
  };
  notifications: {
    enableWindowsToast: boolean;
    notifyOnCategories: string[];
  };
  n8n: {
    host: string;
    port: number;
    protocol: "http" | "https";
    baseUrl: string;
  };
  localApi: {
    token: string;
    port: number;
    pin: string;
    lanAccess: boolean;
    bindHost: "127.0.0.1" | "0.0.0.0";
  };
  controlPort: number;
  databasePath: string;
  jobHunt: {
    intervalMinutes: number;
    maxAgeHours: number;
    minScore: number;
  };
};

let cached: AppConfig | undefined;

function toAbsolute(maybeRelative: string): string {
  return path.isAbsolute(maybeRelative) ? maybeRelative : resolveFromRoot(maybeRelative);
}

export function loadEnvFile(envPath = resolveFromRoot(".env")): void {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

export function loadConfig(options?: { reload?: boolean; envPath?: string }): AppConfig {
  if (cached && !options?.reload) {
    return cached;
  }

  loadEnvFile(options?.envPath);
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new ConfigError("Invalid environment configuration", parsed.error.flatten());
  }

  const env = parsed.data;
  const dataDir = toAbsolute(env.DATA_DIR);
  const logDir = toAbsolute(env.LOG_DIR);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(logDir, { recursive: true });

  const host = env.N8N_HOST;
  if (host !== "127.0.0.1" && host !== "localhost" && host !== "::1") {
    throw new ConfigError("n8n must bind to localhost only. Set N8N_HOST=127.0.0.1");
  }

  const dashboardPin = env.DASHBOARD_PIN.trim();
  if (dashboardPin && dashboardPin.length < 6) {
    throw new ConfigError("DASHBOARD_PIN must be at least 6 characters");
  }
  if (env.DASHBOARD_LAN_ACCESS && dashboardPin.length < 6) {
    throw new ConfigError("DASHBOARD_LAN_ACCESS needs DASHBOARD_PIN of at least 6 characters");
  }

  cached = {
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    projectRoot: PROJECT_ROOT,
    dataDir,
    logDir,
    timezone: env.TZ,
    tokenEncryptionKey: env.TOKEN_ENCRYPTION_KEY,
    groq: {
      apiKey: env.GROQ_API_KEY,
      model: env.GROQ_MODEL,
      maxRequestsPerDay: env.GROQ_MAX_REQUESTS_PER_DAY,
      maxRequestsPerMinute: env.GROQ_MAX_REQUESTS_PER_MINUTE,
      maxTokensPerMinute: env.GROQ_MAX_TOKENS_PER_MINUTE
    },
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: env.GOOGLE_REDIRECT_URI
    },
    gmail: {
      pollIntervalMinutes: env.GMAIL_POLL_INTERVAL_MINUTES,
      maxMessagesPerPoll: env.GMAIL_MAX_MESSAGES_PER_POLL,
      lookbackHours: env.GMAIL_LOOKBACK_HOURS,
      address: env.GMAIL_ADDRESS,
      appPassword: env.GMAIL_APP_PASSWORD
    },
    security: {
      requireApprovalForSend: env.REQUIRE_APPROVAL_FOR_SEND,
      allowGmailSend: env.ALLOW_GMAIL_SEND,
      allowJobSubmit: env.ALLOW_JOB_SUBMIT
    },
    calendar: {
      icsUrl: env.GOOGLE_CALENDAR_ICS_URL
    },
    notifications: {
      enableWindowsToast: env.ENABLE_WINDOWS_TOAST,
      notifyOnCategories: env.NOTIFY_ON_CATEGORIES.split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    },
    n8n: {
      host,
      port: env.N8N_PORT,
      protocol: env.N8N_PROTOCOL,
      baseUrl: `${env.N8N_PROTOCOL}://${host}:${env.N8N_PORT}`
    },
    localApi: {
      token: env.INTERNAL_API_TOKEN,
      port: env.LOCAL_API_PORT,
      pin: dashboardPin,
      lanAccess: env.DASHBOARD_LAN_ACCESS,
      bindHost: env.DASHBOARD_LAN_ACCESS ? "0.0.0.0" : "127.0.0.1"
    },
    controlPort: env.CONTROL_PORT,
    databasePath: path.join(dataDir, "automation.db"),
    jobHunt: {
      intervalMinutes: env.JOB_HUNT_INTERVAL_MINUTES,
      maxAgeHours: env.JOB_HUNT_MAX_AGE_HOURS,
      minScore: env.JOB_HUNT_MIN_SCORE
    }
  };

  return cached;
}

export function resetConfigCache(): void {
  cached = undefined;
}

export function getMissingRuntimeSecrets(config: AppConfig): string[] {
  const missing: string[] = [];
  if (!config.tokenEncryptionKey) missing.push("TOKEN_ENCRYPTION_KEY");
  if (!config.groq.apiKey) missing.push("GROQ_API_KEY");
  const imapReady = Boolean(config.gmail.address && config.gmail.appPassword);
  if (!imapReady) {
    if (!config.google.clientId) missing.push("GOOGLE_CLIENT_ID");
    if (!config.google.clientSecret) missing.push("GOOGLE_CLIENT_SECRET");
    if (!config.gmail.address) missing.push("GMAIL_ADDRESS");
    if (!config.gmail.appPassword) missing.push("GMAIL_APP_PASSWORD");
  }
  return missing;
}
