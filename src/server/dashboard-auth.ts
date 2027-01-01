import { createHash, timingSafeEqual } from "node:crypto";

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export const LOGIN_HTML = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>NEXUS login</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #090b0e;
      color: #f1f4f8;
      font-family: "Segoe UI", sans-serif;
    }
    form {
      width: min(360px, calc(100vw - 32px));
      background: #12161c;
      border: 1px solid #252d38;
      border-radius: 12px;
      padding: 24px;
    }
    .mark {
      width: 36px;
      height: 36px;
      display: grid;
      place-items: center;
      border-radius: 8px;
      background: #c6f36b;
      color: #10140a;
      font-weight: 700;
      margin-bottom: 14px;
    }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p { margin: 0 0 16px; color: #8994a3; line-height: 1.45; }
    label { display: block; margin-bottom: 8px; font-size: 14px; }
    input {
      width: 100%;
      height: 44px;
      border-radius: 8px;
      border: 1px solid #252d38;
      background: #090b0e;
      color: #f1f4f8;
      padding: 0 12px;
      font-size: 18px;
      letter-spacing: 0.18em;
    }
    button {
      width: 100%;
      height: 44px;
      margin-top: 14px;
      border: 0;
      border-radius: 8px;
      background: #c6f36b;
      color: #10140a;
      font-weight: 700;
      cursor: pointer;
    }
    .error { min-height: 20px; margin-top: 12px; color: #f07878; font-size: 14px; }
  </style>
</head>
<body>
  <form id="loginForm">
    <div class="mark">NX</div>
    <h1>NEXUS PIN</h1>
    <p>Enter your dashboard PIN. Only you should know it.</p>
    <label for="pin">PIN</label>
    <input id="pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" autofocus />
    <button type="submit">Open dashboard</button>
    <div class="error" id="error" role="alert"></div>
  </form>
  <script>
    const form = document.getElementById("loginForm");
    const error = document.getElementById("error");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      error.textContent = "";
      const pin = document.getElementById("pin").value.trim();
      const response = await fetch("/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        error.textContent = data.error || "Wrong PIN";
        return;
      }
      location.replace("/");
    });
  </script>
</body>
</html>
`;

export function normalizeRemoteAddress(address: string): string {
  const trimmed = address.trim();
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed.split("%")[0] ?? trimmed;
}

export function isLoopbackAddress(address: string): boolean {
  const value = normalizeRemoteAddress(address);
  return value === "127.0.0.1" || value === "::1" || value === "localhost";
}

export function isPrivateLanAddress(address: string): boolean {
  const value = normalizeRemoteAddress(address);
  if (isLoopbackAddress(value)) {
    return true;
  }
  if (value.includes(":")) {
    const lower = value.toLowerCase();
    return lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80:");
  }
  const parts = value.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const first = parts[0] ?? -1;
  const second = parts[1] ?? -1;
  if (first === 10) return true;
  if (first === 192 && second === 168) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  return false;
}

export function pinsMatch(provided: string, expected: string): boolean {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function createLoginGuard() {
  const attempts = new Map<string, { fails: number; lockedUntil: number }>();

  return {
    check(ip: string): { ok: true } | { ok: false; retryAfterSec: number } {
      const row = attempts.get(ip);
      if (row && row.lockedUntil > Date.now()) {
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((row.lockedUntil - Date.now()) / 1000)) };
      }
      return { ok: true };
    },
    fail(ip: string): void {
      const row = attempts.get(ip) ?? { fails: 0, lockedUntil: 0 };
      if (row.lockedUntil > Date.now()) {
        return;
      }
      row.fails += 1;
      if (row.fails >= MAX_FAILS) {
        row.lockedUntil = Date.now() + LOCK_MS;
        row.fails = 0;
      }
      attempts.set(ip, row);
    },
    succeed(ip: string): void {
      attempts.delete(ip);
    }
  };
}
