import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ConfigError } from "../utils/errors.js";

function keyFromEnv(raw: string): Buffer {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ConfigError("TOKEN_ENCRYPTION_KEY is missing. Run npm run setup:env");
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const asBase64 = Buffer.from(trimmed, "base64");
  if (asBase64.length === 32) {
    return asBase64;
  }
  throw new ConfigError("TOKEN_ENCRYPTION_KEY must be 32 bytes as hex or base64");
}

export function encryptSecret(plaintext: string, encryptionKey: string): string {
  const key = keyFromEnv(encryptionKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(payload: string, encryptionKey: string): string {
  const key = keyFromEnv(encryptionKey);
  const buffer = Buffer.from(payload, "base64");
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
