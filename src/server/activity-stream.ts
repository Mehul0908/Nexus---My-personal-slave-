import type { IncomingMessage, ServerResponse } from "node:http";
import { onAutomationEvent, publicActivityEvent } from "../services/event-service.js";
import type { AutomationEventRecord } from "../database/event-repo.js";

interface StreamClient {
  req: IncomingMessage;
  res: ServerResponse;
}

const MAX_CLIENTS = 25;
const HEARTBEAT_MS = 15_000;
const clients = new Set<StreamClient>();
let heartbeatTimer: NodeJS.Timeout | undefined;
let unsubscribe: (() => void) | undefined;

function writeSafe(client: StreamClient, chunk: string): void {
  try {
    client.res.write(chunk);
  } catch {
    removeClient(client);
  }
}

function ensureHub(): void {
  if (!unsubscribe) {
    unsubscribe = onAutomationEvent((event: AutomationEventRecord) => {
      const payload = `id: ${event.id}\nevent: activity\ndata: ${JSON.stringify(publicActivityEvent(event))}\n\n`;
      for (const client of [...clients]) {
        writeSafe(client, payload);
      }
    });
  }
  if (!heartbeatTimer) {
    heartbeatTimer = setInterval(() => {
      for (const client of [...clients]) {
        writeSafe(client, `: heartbeat ${Date.now()}\n\n`);
      }
    }, HEARTBEAT_MS);
    heartbeatTimer.unref?.();
  }
}

function stopHubIfIdle(): void {
  if (clients.size > 0) return;
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = undefined;
  }
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = undefined;
  }
}

function removeClient(client: StreamClient): void {
  if (!clients.has(client)) return;
  clients.delete(client);
  try {
    if (!client.res.writableEnded) {
      client.res.end();
    }
  } catch {
    // already closed
  }
  stopHubIfIdle();
}

export function getActivityStreamClientCount(): number {
  return clients.size;
}

export function closeActivityStreams(): void {
  for (const client of [...clients]) {
    removeClient(client);
  }
}

export function attachActivityStream(req: IncomingMessage, res: ServerResponse): void {
  if (clients.size >= MAX_CLIENTS) {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Too many activity stream clients" }));
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive"
  });
  res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const client: StreamClient = { req, res };
  clients.add(client);
  ensureHub();

  const cleanup = () => removeClient(client);
  req.on("close", cleanup);
  req.on("error", cleanup);
  res.on("close", cleanup);
  res.on("error", cleanup);
}
