import fs from "node:fs";
import path from "node:path";
import pino, { type Logger } from "pino";
import pretty from "pino-pretty";

let logger: Logger | undefined;
let fileStream: pino.DestinationStream | undefined;

export function createLogger(options: { logDir: string; level: string; pretty: boolean }): Logger {
  fs.mkdirSync(options.logDir, { recursive: true });
  const destination = path.join(options.logDir, "automation.log");
  fileStream = pino.destination({ dest: destination, sync: true, mkdir: true });

  const streams: pino.StreamEntry[] = [{ stream: fileStream }];

  if (options.pretty) {
    streams.push({
      stream: pretty({
        colorize: true,
        translateTime: "SYS:standard",
        ignore: "pid,hostname",
        destination: process.stdout
      })
    });
  } else {
    streams.push({ stream: process.stdout });
  }

  logger = pino(
    {
      level: options.level,
      base: { service: "personal-automation" },
      redact: {
        paths: [
          "apiKey",
          "GROQ_API_KEY",
          "GOOGLE_CLIENT_SECRET",
          "GMAIL_APP_PASSWORD",
          "appPassword",
          "access_token",
          "refresh_token",
          "authorization",
          "*.access_token",
          "*.refresh_token"
        ],
        censor: "[redacted]"
      }
    },
    pino.multistream(streams)
  );

  return logger;
}

export function getLogger(): Logger {
  if (!logger) {
    logger = pino({ level: process.env.LOG_LEVEL ?? "info" });
  }
  return logger;
}

export function closeLogger(): void {
  logger?.flush();
  if (fileStream && "end" in fileStream && typeof fileStream.end === "function") {
    fileStream.end();
  }
  logger = undefined;
  fileStream = undefined;
}
