# Personal Automation System

Local, low-cost background automation for Windows. It triages Gmail, drafts replies, and never sends mail or job applications without your explicit approval.

## What this uses

- Node.js + TypeScript
- SQLite via built-in `node:sqlite`
- Groq free-tier API (`openai/gpt-oss-20b`)
- Gmail API with OAuth2
- Windows toast notifications
- Windows Task Scheduler
- Optional self-hosted n8n on localhost

No OpenAI, no Ollama, no paid SaaS, no public web dashboard.

## Current machine notes

- Workspace: `D:\AutomationAgent`
- Node.js 24 is installed
- PostgreSQL is not installed, so SQLite is used
- Docker Desktop is installed but may not be running; n8n can fall back to npm 2.x

## Setup

```powershell
cd D:\AutomationAgent
npm install
npm run setup:env
```

Then edit `.env` and add:

1. `GROQ_API_KEY` from https://console.groq.com/keys
2. Gmail App Password values (see Gmail setup below)

Never put your normal Gmail password in `.env`.

## Gmail setup without Google Console

1. Turn on 2-Step Verification for the Google account
2. Enable IMAP in Gmail: Settings → See all settings → Forwarding and POP/IMAP → Enable IMAP
3. Create an App Password at https://myaccount.google.com/apppasswords
4. Put these exact names in `.env`:

```
GMAIL_ADDRESS=your.email@gmail.com
GMAIL_APP_PASSWORD=your16charapppassword
```

Spaces in the App Password are fine. Then run:

```powershell
npm run auth:gmail
```

## Optional Gmail OAuth setup

1. Open https://console.cloud.google.com/
2. Create a project, for example `personal-automation`
3. Enable **Gmail API**
4. Configure the OAuth consent screen:
   - User type: External
   - App name: Personal Automation
   - Add your Gmail address as a test user
5. Create credentials → OAuth client ID → Application type: **Desktop app**
6. If Google asks for a redirect URI, use `http://127.0.0.1:53682/oauth2callback`
7. Copy the client ID and client secret into `.env`:

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://127.0.0.1:53682/oauth2callback
```

8. Run:

```powershell
npm run auth:gmail
```

A browser window opens. Sign in and approve the requested Gmail scopes. Tokens are encrypted and stored in `data/gmail-oauth-token.enc`.

Gmail scopes requested:

- `gmail.readonly` — read mail
- `gmail.compose` — create drafts
- `gmail.send` — send only after you approve

## Dashboard

The background service also serves a local control page:

```
http://127.0.0.1:8787
```

Start/stop control page, which stays available even after the service is stopped:

```
http://127.0.0.1:8786
```

```powershell
npm run control
```

On the dashboard, **Pause** stops automatic mail checks, **Start / Resume** turns them back on, and **Stop** shuts the service down. The status banner shows what the service is doing right now.

Use it to check mail, review classified emails, generate the daily summary, add reminders and calendar events, score job matches, draft cover letters/resumes, preview-fill application forms, and approve or reject drafts.

The Growth page gives one DSA question and one system design question each day. Set easy, medium, or hard for each track. Mark both done to keep the streak. Days follow `Asia/Kolkata`.

The dashboard asks for `DASHBOARD_PIN` before any mail, jobs, or tasks are shown. Phone access over the internet uses a Cloudflare HTTPS tunnel to this laptop. The laptop and NEXUS must stay on. The control page on port `8786` stays localhost-only.

The local API also accepts natural-language commands. `POST /command` with `{ "input": "Show my important emails." }` runs a read immediately. Write commands such as reminders return `needs_confirmation` until you send `{ "commandId": "...", "confirm": true }`. `GET /commands/history` lists recent commands. Sending email or submitting a job application still requires the existing approval endpoints.

Automation history is available at `GET /activity`, with filters such as `?category=gmail` and `?status=failed`, plus `GET /activity/:id`. Live updates use `GET /activity/stream`.

Google Calendar sync is optional. In Google Calendar, open Settings → Integrate calendar → copy the secret iCal address and put it in `.env` as `GOOGLE_CALENDAR_ICS_URL`. Local events still work without that.

Job applications never submit by themselves. Paste the form URL, click Fill form, review the preview, then approve. Submit stays blocked while `ALLOW_JOB_SUBMIT=false`.

## Commands

```powershell
npm run status
npm run groq:test
npm run auth:gmail
npm run gmail:poll
npm run approvals
npm run drafts
npm run approve -- <approval-id>
npm run reject -- <approval-id>
npm start
npm run control
```

## Safety defaults

- Email content is treated as untrusted data
- AI output is validated against JSON schemas before use
- Groq usage is capped below the free-tier limits
- Reply drafts are created locally and in Gmail Drafts
- Sending is blocked unless you run `npm run approve -- <id>`
- `ALLOW_GMAIL_SEND=false` by default, so approval still will not send until you enable it
- Job form submit is blocked unless you approve it and set `ALLOW_JOB_SUBMIT=true`
- n8n and the start/stop control page bind to `127.0.0.1` only
- Dashboard LAN access requires a PIN and accepts only private Wi-Fi addresses
- AI cannot run arbitrary shell commands

To allow approved sends later:

```
ALLOW_GMAIL_SEND=true
```

## Background startup

```powershell
npm run setup:scheduler
```

This registers a Task Scheduler job named `PersonalAutomationService` that starts at logon and checks every 2 minutes without opening a console window. If NEXUS crashes, the watchdog starts it again. An intentional Stop from the dashboard or control page stays stopped until you press Start. If Windows denies Task Scheduler registration, use the Startup-folder fallback:

```powershell
npm run setup:startup
```

## Optional n8n

```powershell
npm run n8n:start
```

Open http://127.0.0.1:5678 and import `n8n/gmail-poll-workflow.json` if you want n8n to trigger the local poll endpoint.

The Node service already polls Gmail on a schedule, so n8n is optional.

## Groq free-tier limits

As of late 2026, Groq free-tier models such as `openai/gpt-oss-20b` are limited to about:

- 10 requests/minute
- 100 requests/day
- 8,000 tokens/minute
- 200,000 tokens/day

This project uses conservative local caps (`GROQ_MAX_REQUESTS_PER_DAY=80`) and heuristic classification for obvious promotional/spam mail to save quota.

## Future modules

WhatsApp personal-chat automation is not included. Official APIs only would be required later.

Daily summaries, reminders, local calendar events, optional Google ICS sync, job scoring, cover letter/resume drafts, and approval-gated form fill are already on the local dashboard.

## Tests

```powershell
npm test
npm run typecheck
```
