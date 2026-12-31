import http from "node:http";
import type { AppConfig } from "../config/index.js";
import { getLogger } from "../utils/logger.js";
import { CONTROL_HTML } from "./control-page.js";
import { isDashboardUp, startAutomationService, stopAutomationService } from "../services/process-control.js";

function isLoopback(req: http.IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? "";
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

export function startControlApi(config: AppConfig): http.Server {
  const server = http.createServer(async (req, res) => {
    const sendJson = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };

    try {
      if (!isLoopback(req)) {
        sendJson(403, { error: "localhost_only" });
        return;
      }
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/control")) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(CONTROL_HTML.replace("http://127.0.0.1:8787", `http://127.0.0.1:${config.localApi.port}`));
        return;
      }
      if (req.method === "GET" && url.pathname === "/status") {
        sendJson(200, {
          running: await isDashboardUp(config),
          dashboard: `http://127.0.0.1:${config.localApi.port}`,
          control: `http://127.0.0.1:${config.controlPort}`
        });
        return;
      }
      if (req.method === "POST" && url.pathname === "/start") {
        sendJson(200, await startAutomationService(config));
        return;
      }
      if (req.method === "POST" && url.pathname === "/stop") {
        sendJson(200, await stopAutomationService(config));
        return;
      }
      sendJson(404, { error: "not_found" });
    } catch (error) {
      sendJson(500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  server.listen(config.controlPort, "127.0.0.1", () => {
    getLogger().info(`Control page: http://127.0.0.1:${config.controlPort}`);
  });
  return server;
}
