import fs from "node:fs";
import path from "node:path";
import { decryptSecret, encryptSecret } from "../../security/crypto.js";
import { AuthError } from "../../utils/errors.js";

export interface GmailTokens {
  access_token?: string | null;
  refresh_token?: string | null;
  scope?: string;
  token_type?: string | null;
  expiry_date?: number | null;
}

export function tokenFilePath(dataDir: string): string {
  return path.join(dataDir, "gmail-oauth-token.enc");
}

export function saveGmailTokens(dataDir: string, encryptionKey: string, tokens: GmailTokens): void {
  fs.mkdirSync(dataDir, { recursive: true });
  const encrypted = encryptSecret(JSON.stringify(tokens), encryptionKey);
  fs.writeFileSync(tokenFilePath(dataDir), encrypted, { encoding: "utf8", mode: 0o600 });
}

export function loadGmailTokens(dataDir: string, encryptionKey: string): GmailTokens | undefined {
  const file = tokenFilePath(dataDir);
  if (!fs.existsSync(file)) {
    return undefined;
  }
  try {
    const decrypted = decryptSecret(fs.readFileSync(file, "utf8"), encryptionKey);
    return JSON.parse(decrypted) as GmailTokens;
  } catch (error) {
    throw new AuthError("Stored Gmail tokens could not be decrypted. Re-run npm run auth:gmail", {
      cause: String(error)
    });
  }
}

export function hasGmailTokens(dataDir: string): boolean {
  return fs.existsSync(tokenFilePath(dataDir));
}
