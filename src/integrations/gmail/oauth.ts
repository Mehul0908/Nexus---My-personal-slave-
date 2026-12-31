import http from "node:http";
import { URL } from "node:url";
import open from "open";
import { OAuth2Client } from "google-auth-library";
import type { AppConfig } from "../../config/index.js";
import { AuthError } from "../../utils/errors.js";
import { getLogger } from "../../utils/logger.js";
import { GMAIL_SCOPES } from "./scopes.js";
import { loadGmailTokens, saveGmailTokens, type GmailTokens } from "./token-store.js";

export function createOAuthClient(config: AppConfig): OAuth2Client {
  if (!config.google.clientId || !config.google.clientSecret) {
    throw new AuthError("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in .env");
  }
  if (!config.tokenEncryptionKey) {
    throw new AuthError("TOKEN_ENCRYPTION_KEY is missing. Run npm run setup:env");
  }
  return new OAuth2Client(config.google.clientId, config.google.clientSecret, config.google.redirectUri);
}

export async function getAuthorizedClient(config: AppConfig): Promise<OAuth2Client> {
  const client = createOAuthClient(config);
  const tokens = loadGmailTokens(config.dataDir, config.tokenEncryptionKey);
  if (!tokens?.refresh_token && !tokens?.access_token) {
    throw new AuthError("Gmail is not authenticated. Run npm run auth:gmail");
  }
  client.setCredentials(tokens);
  client.on("tokens", (fresh) => {
    const merged: GmailTokens = {
      ...tokens,
      ...fresh,
      refresh_token: fresh.refresh_token ?? tokens.refresh_token ?? null
    };
    saveGmailTokens(config.dataDir, config.tokenEncryptionKey, merged);
  });
  return client;
}

export async function runGmailOAuthFlow(config: AppConfig): Promise<void> {
  const client = createOAuthClient(config);
  const redirect = new URL(config.google.redirectUri);
  if (redirect.hostname !== "127.0.0.1" && redirect.hostname !== "localhost") {
    throw new AuthError("GOOGLE_REDIRECT_URI must stay on localhost");
  }

  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [...GMAIL_SCOPES]
  });

  const code = await waitForAuthCode(redirect, authUrl);
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token && !tokens.access_token) {
    throw new AuthError("Google did not return OAuth tokens");
  }
  saveGmailTokens(config.dataDir, config.tokenEncryptionKey, tokens);
  getLogger().info("Gmail OAuth tokens saved locally");
}

function waitForAuthCode(redirect: URL, authUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        if (!req.url) {
          res.writeHead(400).end("Missing URL");
          return;
        }
        const requestUrl = new URL(req.url, `${redirect.protocol}//${redirect.host}`);
        if (requestUrl.pathname !== redirect.pathname) {
          res.writeHead(404).end("Not found");
          return;
        }
        const error = requestUrl.searchParams.get("error");
        const code = requestUrl.searchParams.get("code");
        if (error) {
          res.writeHead(400, { "Content-Type": "text/plain" }).end(`OAuth error: ${error}`);
          server.close();
          reject(new AuthError(`Google OAuth failed: ${error}`));
          return;
        }
        if (!code) {
          res.writeHead(400, { "Content-Type": "text/plain" }).end("Missing authorization code");
          return;
        }
        res.writeHead(200, { "Content-Type": "text/plain" }).end("Gmail authorization complete. You can close this tab.");
        server.close();
        resolve(code);
      } catch (error) {
        server.close();
        reject(error);
      }
    });

    server.on("error", reject);
    server.listen(Number(redirect.port || 80), redirect.hostname, async () => {
      getLogger().info({ redirect: redirect.toString() }, "Waiting for Google OAuth callback");
      console.log("Opening browser for Gmail authorization...");
      console.log("If the browser does not open, visit this URL:");
      console.log(authUrl);
      await open(authUrl);
    });

    setTimeout(() => {
      server.close();
      reject(new AuthError("Gmail OAuth timed out after 5 minutes"));
    }, 5 * 60 * 1000).unref();
  });
}
