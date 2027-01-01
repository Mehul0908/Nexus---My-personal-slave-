const PAGES = [
  ["command", "Home", "home", "Start"],
  ["assistant", "Ask NEXUS", "spark", "Start"],
  ["timeline", "Activity", "pulse", "Start"],
  ["workflows", "Automations", "flow", "Start"],
  ["tasks", "Tasks", "check", "Work"],
  ["email", "Inbox", "mail", "Work"],
  ["followups", "Follow-ups", "reply", "Work"],
  ["hunt", "Latest jobs", "brief", "Work"],
  ["jobs", "Job tracker", "brief", "Work"],
  ["growth", "Growth", "growth", "Work"],
  ["calendar", "Calendar", "cal", "Work"],
  ["briefing", "Daily briefing", "book", "Review"],
  ["analytics", "Numbers", "chart", "Review"],
  ["health", "System status", "heart", "Review"],
  ["approvals", "Approvals", "shield", "Safety"],
  ["settings", "Settings", "gear", "Safety"]
];

const WORKFLOWS = [
  { id: "gmail_poll", kind: "Mail", group: "Mail", title: "Check inbox", run: "poll", x: 48, y: 72, does: "Reads new Gmail and stores a short summary." },
  { id: "calendar_sync", kind: "Calendar", group: "Calendar", title: "Sync calendar", run: "calendar-sync", x: 48, y: 248, does: "Pulls upcoming events from your Google Calendar link." },
  { id: "productivity_cycle", kind: "Daily work", group: "Daily work", title: "Update jobs and reminders", run: "productivity", x: 280, y: 72, does: "Refreshes reminders, job matches, and calendar notes." },
  { id: "followup_scan", kind: "Mail", group: "Mail", title: "Find unanswered mail", run: "followup-scan", x: 512, y: 72, does: "Looks at sent mail that still has no reply." },
  { id: "job_tracker_sync", kind: "Jobs", group: "Jobs", title: "Update job tracker", run: "tracker-sync", x: 280, y: 248, does: "Moves saved applications forward from job mail." },
  { id: "job_hunt", kind: "Jobs", group: "Jobs", title: "Find latest jobs", run: "hunt-scan", x: 512, y: 320, does: "Collects recent jobs from alerts and public boards. You apply yourself." },
  { id: "briefing", kind: "Summary", group: "Summary", title: "Make daily briefing", run: "briefing", x: 512, y: 248, does: "Writes today's summary of mail, tasks, jobs, and events." }
];

const WIRES = [
  ["gmail_poll", "productivity_cycle"],
  ["gmail_poll", "followup_scan"],
  ["productivity_cycle", "job_tracker_sync"],
  ["productivity_cycle", "job_hunt"],
  ["productivity_cycle", "briefing"]
];

const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 11.5 12 4l8 7.5V20H4z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3v4M12 17v4M4.9 6.5l2.8 2.8M16.3 14.7l2.8 2.8M3 12h4M17 12h4M4.9 17.5l2.8-2.8M16.3 9.3l2.8-2.8"/></svg>',
  pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
  flow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="7" height="6"/><rect x="14" y="14" width="7" height="6"/><path d="M10 7h4v10"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 12l4 4 10-10"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="14"/><path d="m3 7 9 7 9-7"/></svg>',
  reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/></svg>',
  brief: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="7" width="16" height="13"/><path d="M9 7V5h6v2"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3z"/><path d="M5 4v16"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 19V5M4 19h16M8 15v-4M12 15V8M16 15v-7"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 13h4l2-5 4 10 2-5h4"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3 5 6v6c0 5 3.5 7.5 7 9 3.5-1.5 7-4 7-9V6z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
  growth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 19V9M10 19V5M16 19v-7M20 19H3"/></svg>'
};

const ACTIVITY_COPY = {
  starting: "NEXUS is starting",
  idle: "Waiting to check your mail again",
  checking_mail: "Checking your Gmail now",
  updating_jobs: "Updating jobs, reminders, and calendar",
  paused: "Automatic work is paused",
  stopping: "NEXUS is stopping"
};

const state = {
  page: "command",
  loading: true,
  error: "",
  data: {},
  selectedEmail: null,
  selectedDraft: null,
  selectedJob: null,
  selectedFollowup: null,
  selectedTask: null,
  jobDetail: null,
  followupDetail: null,
  taskView: "list",
  taskDraft: "",
  taskWhen: "tomorrow",
  taskDate: "",
  taskTime: "09:00",
  taskError: "",
  jobView: "table",
  jobFilter: "active",
  jobFormOpen: false,
  calView: "month",
  calCursor: new Date(),
  emailFilter: "inbox",
  followupFilter: "all",
  taskQuery: "",
  jobQuery: "",
  timelineQuery: "",
  timelineCategory: "all",
  timelineStatus: "all",
  timelineFrom: "",
  timelineTo: "",
  analyticsRange: "30",
  commandPhase: "idle",
  commandInput: "",
  commandResult: "",
  commandError: "",
  commandPlan: null,
  workflowSelected: "gmail_poll",
  nodePos: {},
  canvas: { x: 24, y: 24, scale: 1 }
};

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const when = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
};
const dayKey = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};
const toast = (text) => {
  const el = $("toast");
  el.textContent = text;
  el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 2800);
};

async function api(path, options) {
  const response = await fetch(path, Object.assign({ credentials: "same-origin" }, options || {}));
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    location.reload();
    throw new Error("Login required");
  }
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function persist() {
  localStorage.setItem("nexus.theme", document.documentElement.dataset.theme || "dark");
  localStorage.setItem("nexus.sidebar", $("app").classList.contains("collapsed") ? "collapsed" : "open");
}

function restorePrefs() {
  document.documentElement.dataset.theme = localStorage.getItem("nexus.theme") || "dark";
  if (localStorage.getItem("nexus.sidebar") === "collapsed") $("app").classList.add("collapsed");
}

function currentPage() {
  const hash = (location.hash || "#/command").replace("#/", "");
  return PAGES.some(([id]) => id === hash) ? hash : "command";
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function activityCopy(status) {
  if (!status) return "Waiting for the next scheduled cycle";
  return ACTIVITY_COPY[status.activity] || status.activityLabel || "Waiting for the next scheduled cycle";
}

function statusLabel(status) {
  const value = String(status || "").toLowerCase();
  const labels = {
    succeeded: "Done",
    executed: "Done",
    done: "Done",
    failed: "Failed",
    started: "Started",
    running: "Running",
    pending: "Waiting",
    skipped: "Skipped",
    unknown: "Not understood",
    cancelled: "Cancelled",
    approved: "Approved",
    rejected: "Rejected",
    detected: "Needs follow-up",
    drafted: "Draft ready",
    snoozed: "Snoozed",
    saved: "Saved",
    preparing: "Preparing",
    applied: "Applied",
    assessment: "Assessment",
    interview: "Interview",
    offer: "Offer",
    withdrawn: "Withdrawn",
    ghosted: "No reply",
    dismissed: "Dismissed",
    replied: "Replied"
  };
  return labels[value] || status || "Unknown";
}

function pill(status) {
  const value = String(status || "").toLowerCase();
  const tone = value.includes("fail") || value === "rejected" || value === "critical" ? "bad"
    : value.includes("pend") || value.includes("start") || value.includes("draft") || value === "high" || value === "detected" ? "warn"
    : value.includes("succeed") || value === "done" || value === "approved" || value === "executed" ? "ok"
    : "info";
  return `<span class="pill ${tone}">${esc(statusLabel(status))}</span>`;
}

function empty(text) {
  return `<div class="empty">${esc(text)}</div>`;
}

function metric(label, value, hint) {
  return `<div class="metric"><span>${esc(label)}</span><strong>${esc(value)}</strong>${hint ? `<em>${esc(hint)}</em>` : ""}</div>`;
}

function reminders() { return (state.data.reminders && state.data.reminders.reminders) || []; }
function emails() { return (state.data.emails && state.data.emails.emails) || []; }
function drafts() { return (state.data.drafts && state.data.drafts.drafts) || []; }
function followups() { return (state.data.followups && state.data.followups.followups) || []; }
function events() { return (state.data.activity && state.data.activity.events) || []; }
function calendarEvents() { return (state.data.calendar && state.data.calendar.events) || []; }
function trackerJobs() { return (state.data.tracker && state.data.tracker.jobs) || []; }
function failedEvents() { return events().filter((item) => item.status === "failed"); }
function pendingTasks() { return reminders().filter((item) => item.status === "pending"); }

function workflowPos(node) {
  return state.nodePos[node.id] || { x: node.x, y: node.y };
}

function navHtml() {
  let last = "";
  return PAGES.map(([id, label, icon, group]) => {
    const heading = group !== last ? `<div class="nav-label">${esc(group)}</div>` : "";
    last = group;
    return `${heading}<button data-nav="${id}" class="${state.page === id ? "active" : ""}" title="${label}">${ICONS[icon]}<span class="label">${label}</span></button>`;
  }).join("");
}

function setChrome() {
  $("nav").innerHTML = navHtml();
  const page = PAGES.find(([id]) => id === state.page);
  $("crumb").innerHTML = `NEXUS / <strong>${page ? page[1] : "Home"}</strong>`;
  const health = state.data.health || {};
  const status = state.data.status || {};
  const profile = (state.data.profile && state.data.profile.profile) || {};
  $("sysDot").className = "dot " + (status.paused ? "warn" : "ok");
  $("sysStatus").textContent = status.paused ? "Paused" : "NEXUS is running";
  $("aiDot").className = "dot " + (health.groq ? "ok" : "warn");
  $("aiStatus").textContent = health.groq ? "AI can answer" : "AI not ready";
  $("gmailDot").className = "dot " + (health.gmailReady ? "ok" : "bad");
  $("gmailStatus").textContent = health.gmailReady ? "Gmail connected" : "Gmail not connected";
  $("healthDot").className = "dot " + (status.lastError ? "bad" : status.paused ? "warn" : "ok");
  $("healthLabel").textContent = status.lastError ? "Needs attention" : status.paused ? "Paused" : "OK";
  $("userName").textContent = profile.fullName || "Local user";
  $("userAvatar").textContent = (profile.fullName || "N").slice(0, 1).toUpperCase();
  $("userMeta").textContent = profile.email || "This machine";
  const approvals = (state.data.approvals && state.data.approvals.approvals) || [];
  const notes = recentNotifications();
  const badgeCount = approvals.length + notes.filter((item) => Date.now() - new Date(item.createdAt).getTime() < 24 * 60 * 60 * 1000).length;
  $("notifyBtn").innerHTML = badgeCount ? `◉<span class="notify-badge">${badgeCount > 9 ? "9+" : badgeCount}</span>` : "◉";
}

function prettyNotification(item) {
  const title = String(item.title || "");
  const body = String(item.body || "");
  if (title === "Reminder") {
    const lines = body.split("\n");
    return {
      ...item,
      title: "Reminder: " + (lines[0] || "Task due"),
      body: "This reminder is due. Open Tasks and mark it done when finished."
    };
  }
  if (title === "Daily summary") {
    return {
      ...item,
      title: "Today's summary is ready",
      body: "Open Daily Briefing for today's important mail, jobs, and events."
    };
  }
  return {
    ...item,
    body: body.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (stamp) => when(stamp))
  };
}

function recentNotifications() {
  const items = (state.data.notifications && state.data.notifications.notifications) || [];
  const seen = new Set();
  return items.filter((item) => {
    const key = item.relatedId || item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(prettyNotification);
}

function notificationNav(item) {
  const related = String(item.relatedId || "");
  const title = String(item.title || "").toLowerCase();
  if (related.startsWith("approval:") || title.includes("send email") || title.includes("submit job")) return "approvals";
  if (related.startsWith("hunt:") || title.includes("new job")) return "hunt";
  if (related.startsWith("job-") || title.includes("job ")) return "jobs";
  if (title.includes("mail") || title.includes("email")) return "email";
  if (title.includes("briefing") || title.includes("summary")) return "briefing";
  if (title.includes("reminder") || title.includes("coming up")) return "tasks";
  return "timeline";
}

function eventNav(item) {
  if (item.category === "gmail") return "email";
  if (item.category === "jobs") return "hunt";
  if (item.category === "approvals") return "approvals";
  if (item.category === "productivity") return "tasks";
  return "timeline";
}

function prettyEventTitle(title) {
  const labels = {
    "Gmail polling started": "Checking mail",
    "Gmail polling completed": "Mail check finished",
    "Job hunt started": "Looking for new jobs",
    "Job hunt completed": "Job search finished",
    "Follow-up scan started": "Checking unanswered mail",
    "Follow-up scan completed": "Unanswered mail check finished",
    "Service started": "NEXUS started",
    "Service stopped": "NEXUS stopped",
    "Reminder created": "Task added",
    "Approval created": "Waiting for your OK",
    "Notification triggered": "Notification sent",
    "Follow-up scan failed": "Unanswered mail check failed",
    "Groq request completed": "AI request finished",
    "Email summary generated": "Mail summarized",
    "Email classified": "Mail sorted",
    "New email detected": "New mail found",
    "Reply draft created": "Reply draft ready",
    "Job match scored": "Job match scored"
  };
  return labels[title] || title;
}

function taskTypeLabel(type) {
  const labels = {
    gmail_poll: "Check inbox",
    productivity_cycle: "Update jobs and reminders",
    followup_scan: "Check unanswered mail",
    job_tracker_sync: "Update job tracker",
    job_hunt: "Find latest jobs",
    hunt_scan: "Find latest jobs",
    briefing: "Make daily briefing",
    calendar_sync: "Sync calendar"
  };
  return labels[type] || String(type || "Job").replaceAll("_", " ");
}

function categoryLabel(category) {
  const labels = {
    gmail: "Mail",
    jobs: "Jobs",
    productivity: "Tasks",
    approvals: "Approvals",
    system: "System"
  };
  return labels[category] || category;
}

function needsYouItems() {
  const approvals = (state.data.approvals && state.data.approvals.approvals) || [];
  const dueFollowups = followups().filter((item) => ["DETECTED", "DRAFTED"].includes(item.status));
  const items = [];
  if (approvals.length) items.push({ nav: "approvals", text: approvals.length === 1 ? "1 action needs your OK before anything is sent." : `${approvals.length} actions need your OK before anything is sent.` });
  if (pendingTasks().length) items.push({ nav: "tasks", text: pendingTasks().length === 1 ? "1 task is waiting." : `${pendingTasks().length} tasks are waiting.` });
  if (dueFollowups.length) items.push({ nav: "followups", text: dueFollowups.length === 1 ? "1 sent email still has no reply." : `${dueFollowups.length} sent emails still have no reply.` });
  if (failedEvents().length) items.push({ nav: "health", text: failedEvents().length === 1 ? "1 recent automation failed." : `${failedEvents().length} recent automations failed.` });
  const growth = state.data.growth;
  if (growth && growth.today && !growth.today.complete) {
    const left = [growth.today.dsa.status !== "done" ? "DSA" : "", growth.today.systemDesign.status !== "done" ? "system design" : ""].filter(Boolean).join(" and ");
    items.push({ nav: "growth", text: "Today's Growth practice is still open: " + left + "." });
  }
  return items;
}

function renderCommand() {
  const status = state.data.status || {};
  const stats = (state.data.health && state.data.health.stats) || {};
  const briefing = state.data.briefing && state.data.briefing.morning;
  const dueFollowups = followups().filter((item) => ["DETECTED", "DRAFTED"].includes(item.status));
  const important = emails().filter((item) => item.category === "important" || item.requiresResponse).slice(0, 5);
  const upcoming = calendarEvents().slice(0, 4);
  const needsYou = needsYouItems();
  return `
    <div class="page-head">
      <div class="page-kicker">Home</div>
      <h1>${greeting()}</h1>
      <p>${esc(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }))} · ${status.paused ? "Automatic work is paused" : "NEXUS is running on this computer"} · ${esc(activityCopy(status))}</p>
    </div>
    <div class="layout-2">
      <section class="panel explain-card">
        <h2>What NEXUS does</h2>
        <ul class="plain-list">
          <li>Checks your Gmail and shows a short summary of new mail.</li>
          <li>Finds recent jobs from alerts and public boards. You apply yourself.</li>
          <li>Keeps your tasks and reminds you when they are due.</li>
          <li>Asks you before any email is sent or any job is submitted.</li>
          <li>Gives one DSA question and one system design question each day on Growth.</li>
        </ul>
      </section>
      <section class="panel explain-card">
        <h2>Right now</h2>
        <p class="now-line">${esc(activityCopy(status))}</p>
        ${needsYou.length ? needsYou.map((item) => `<button class="need-item" data-nav="${item.nav}">${esc(item.text)}</button>`).join("") : `<p class="muted">Nothing needs you right now.</p>`}
      </section>
    </div>
    <div class="metric-rail">
      ${metric("Tasks waiting", pendingTasks().length, "Open Tasks to add or finish one")}
      ${metric("Mail checked", stats.processedEmails ?? 0, "Messages NEXUS has already read")}
      ${metric("Needs your OK", stats.pendingApprovals ?? 0, "Send or submit stays blocked until you approve")}
      ${metric("Follow-ups", dueFollowups.length, "Sent mail with no reply yet")}
      ${metric("Jobs to review", ((state.data.hunt && state.data.hunt.jobs) || []).length, "Recent posts from the latest job search")}
      ${metric("Problems", failedEvents().length, "Failed automations in recent activity")}
    </div>
    <div class="quick">
      <button class="btn primary" data-nav="assistant">Ask a question</button>
      <button class="btn" data-nav="tasks">Add a task</button>
      <button class="btn" data-action="poll">Check mail now</button>
      <button class="btn" data-nav="hunt">See latest jobs</button>
      <button class="btn" data-nav="growth">Open today's Growth</button>
      <button class="btn" data-action="briefing">Make today's briefing</button>
    </div>
    <div class="layout-2">
      <section class="panel">
        <h2>What just happened</h2>
        <div class="feed">${events().slice(0, 10).map((item) => `
          <button class="feed-item" data-event="${esc(item.id)}">
            <span class="dot ${item.status === "failed" ? "bad" : item.status === "started" ? "warn" : "ok"}"></span>
            <div><strong>${esc(prettyEventTitle(item.title))}</strong><div class="muted">${esc(item.description)}</div></div>
            <div>${pill(item.status)}<div class="muted">${esc(when(item.createdAt))}</div></div>
          </button>`).join("") || empty("NEXUS has not recorded any activity yet.")}</div>
      </section>
      <section class="panel">
        <h2>Today</h2>
        <div class="stack">
          <button class="intel-item" data-nav="briefing"><span></span><div><strong>Today's briefing</strong><div class="muted">${esc(briefing && briefing.content ? briefing.content.slice(0, 220) : "No briefing yet. Click Make today's briefing.")}</div></div></button>
          <button class="intel-item" data-nav="tasks"><span></span><div><strong>Your tasks</strong><div class="muted">${pendingTasks().slice(0, 3).map((item) => esc(item.title)).join(" · ") || "No tasks waiting."}</div></div></button>
          <button class="intel-item" data-nav="calendar"><span></span><div><strong>Coming up</strong><div class="muted">${upcoming[0] ? esc(upcoming[0].title + " · " + when(upcoming[0].startsAt)) : "No upcoming events."}</div></div></button>
          <button class="intel-item" data-nav="followups"><span></span><div><strong>Waiting for a reply</strong><div class="muted">${dueFollowups.length ? dueFollowups.length + " conversations" : "None waiting"}</div></div></button>
          <div><strong>Important mail</strong>${important.map((email) => `<button class="list-item" data-email="${esc(email.gmailId)}" data-nav="email"><div>${esc(email.subject)}</div><div class="muted">${esc(email.sender)}</div></button>`).join("") || '<div class="muted">No important mail in the latest check.</div>'}</div>
        </div>
      </section>
    </div>`;
}

function commandSteps() {
  const phase = state.commandPhase;
  const items = [
    ["planning", "Reading your question"],
    ["planned", "Choosing what to do"],
    ["awaiting", "Waiting if your OK is needed"],
    ["executing", "Doing the work"],
    ["done", "Showing the answer"]
  ];
  const order = ["idle", "planning", "planned", "awaiting", "executing", "done", "error"];
  const current = order.indexOf(phase);
  return items.map(([key, label]) => {
    const index = order.indexOf(key);
    const cls = phase === "error" && key === "done" ? "blocked"
      : phase === "awaiting" && key === "awaiting" ? "blocked"
      : phase === key ? "active"
      : current > index && phase !== "idle" ? "done" : "";
    return `<div class="step ${cls}">${esc(label)}</div>`;
  }).join("");
}

function renderAssistant() {
  const history = (state.data.commands && state.data.commands.commands) || [];
  const examples = [
    "Summarize my unread emails",
    "Show tasks due today",
    "Prepare follow-ups for unanswered emails",
    "Generate today's briefing",
    "Find failed automations",
    "Show my upcoming interviews"
  ];
  const answer = state.commandResult || "Ask something like “Summarize my unread emails”. The answer will show here.";
  return `
    <div class="page-head"><div class="page-kicker">Ask NEXUS</div><h1>Ask NEXUS</h1><p>Ask in normal language. NEXUS answers from your mail, tasks, jobs, and approvals. It will not send mail or submit a job unless you approve that first.</p></div>
    <section class="command-hero">
      <div class="muted">Type what you want, then press Enter. The answer appears below.</div>
      <input id="commandInput" placeholder="Summarize my unread emails" value="${esc(state.commandInput || "")}" />
      <div class="row">
        <button class="btn primary" data-action="run-command">Ask NEXUS</button>
        ${examples.map((item) => `<button class="btn ghost" data-example="${esc(item)}">${esc(item)}</button>`).join("")}
      </div>
    </section>
    <div class="steps">${commandSteps()}</div>
    <section class="panel assistant-answer-panel">
      <h2>Answer</h2>
      ${state.commandError ? `<div class="error-box">${esc(state.commandError)}</div>` : ""}
      <div class="assistant-answer">${esc(answer)}</div>
    </section>
    <section class="panel table-wrap">
      <h2>Recent commands</h2>
      <table><thead><tr><th>You asked</th><th>Answer</th><th>Status</th><th>When</th></tr></thead><tbody>
        ${history.slice(0, 12).map((item) => `<tr>
          <td><button class="btn ghost" data-command="${esc(item.id)}">${esc(item.userInput || item.input || "Command")}</button></td>
          <td class="muted">${esc((item.reply || item.resultSummary || item.intent || "").slice(0, 180))}</td>
          <td>${pill(item.status)}</td>
          <td>${esc(when(item.createdAt))}</td>
        </tr>`).join("") || `<tr><td colspan="4">${empty("No command history yet.")}</td></tr>`}
      </tbody></table>
    </section>`;
}

function timelineEvents() {
  return events().filter((item) => {
    if (state.timelineCategory !== "all" && item.category !== state.timelineCategory) return false;
    if (state.timelineStatus !== "all" && item.status !== state.timelineStatus) return false;
    const created = dayKey(item.createdAt);
    if (state.timelineFrom && created && created < state.timelineFrom) return false;
    if (state.timelineTo && created && created > state.timelineTo) return false;
    const q = state.timelineQuery.toLowerCase();
    return !q || `${item.title} ${item.description} ${item.eventType}`.toLowerCase().includes(q);
  });
}

function renderTimeline() {
  const items = timelineEvents();
  return `
    <div class="page-head"><div class="page-kicker">Activity</div><h1>What NEXUS did</h1><p>This is the history of automatic work: mail checks, job hunts, reminders, and approvals. Click a row to see the details.</p></div>
    <div class="row">
      <input class="field" id="timelineQuery" value="${esc(state.timelineQuery)}" placeholder="Search events" />
      <input class="field" id="timelineFrom" type="date" value="${esc(state.timelineFrom)}" />
      <input class="field" id="timelineTo" type="date" value="${esc(state.timelineTo)}" />
      <select id="timelineCategory"><option value="all">All types</option>${["gmail", "jobs", "productivity", "approvals", "system"].map((item) => `<option value="${item}" ${state.timelineCategory === item ? "selected" : ""}>${categoryLabel(item)}</option>`).join("")}</select>
      <select id="timelineStatus"><option value="all">All statuses</option>${["started", "succeeded", "failed", "skipped"].map((item) => `<option value="${item}" ${state.timelineStatus === item ? "selected" : ""}>${statusLabel(item)}</option>`).join("")}</select>
    </div>
    <section class="panel table-wrap">
      <table><thead><tr><th>Event</th><th>Category</th><th>Status</th><th>When</th></tr></thead><tbody>
        ${items.map((item) => `<tr data-event="${esc(item.id)}" style="cursor:pointer"><td><strong>${esc(prettyEventTitle(item.title))}</strong><div class="muted">${esc(item.description)}</div></td><td>${esc(categoryLabel(item.category))}</td><td>${pill(item.status)}</td><td>${esc(when(item.createdAt))}</td></tr>`).join("") || `<tr><td colspan="4">${empty("No activity matches these filters.")}</td></tr>`}
      </tbody></table>
    </section>`;
}

function renderWorkflows() {
  const selected = WORKFLOWS.find((node) => node.id === state.workflowSelected) || WORKFLOWS[0];
  const groups = [...new Set(WORKFLOWS.map((node) => node.group))];
  const wires = WIRES.map(([fromId, toId]) => {
    const from = workflowPos(WORKFLOWS.find((node) => node.id === fromId));
    const to = workflowPos(WORKFLOWS.find((node) => node.id === toId));
    const x1 = from.x + 176;
    const y1 = from.y + 28;
    const x2 = to.x;
    const y2 = to.y + 28;
    const mid = (x1 + x2) / 2;
    return `<path d="M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}" fill="none" stroke="currentColor" stroke-width="1.4"/>`;
  }).join("");
  return `
    <div class="page-head"><div class="page-kicker">Automations</div><h1>Jobs NEXUS runs for you</h1><p>These are the automatic jobs. Pick one to see what it does, or run it now. Sending mail and submitting jobs still need your approval.</p></div>
    <div class="layout-3">
      <section class="panel">
        <h2>Automatic jobs</h2>
        ${groups.map((group) => `<div class="muted" style="margin:8px 0 6px">${esc(group)}</div>${WORKFLOWS.filter((node) => node.group === group).map((node) => `<button class="btn lib-item ${state.workflowSelected === node.id ? "primary" : ""}" data-workflow="${node.id}">${esc(node.title)}</button>`).join("")}`).join("")}
      </section>
      <div>
        <div class="row" style="margin-bottom:8px">
          <button class="btn" data-canvas="in">Zoom in</button>
          <button class="btn" data-canvas="out">Zoom out</button>
          <button class="btn" data-canvas="reset">Reset view</button>
        </div>
        <div class="canvas-wrap" id="canvasWrap">
          <div class="canvas" id="workflowCanvas" style="transform: translate(${state.canvas.x}px, ${state.canvas.y}px) scale(${state.canvas.scale})">
            <svg class="wires" viewBox="0 0 900 420" style="color: var(--border)">${wires}</svg>
            ${WORKFLOWS.map((node) => {
              const pos = workflowPos(node);
              return `<button class="node ${state.workflowSelected === node.id ? "selected" : ""}" data-workflow="${node.id}" data-drag-node="${node.id}" style="left:${pos.x}px;top:${pos.y}px"><div class="kind">${esc(node.kind)}</div><strong>${esc(node.title)}</strong></button>`;
            }).join("")}
          </div>
        </div>
      </div>
      <section class="panel">
        <h2>What this job does</h2>
        <p><strong>${esc(selected.title)}</strong></p>
        <p class="muted">${esc(selected.does || "This job runs a registered NEXUS action.")}</p>
        <button class="btn primary" data-action="${selected.run}">Run this now</button>
        <h2 style="margin-top:18px">Last result</h2>
        <pre class="brief-block muted">${esc(state.commandResult || "Nothing has been run from this page yet.")}</pre>
      </section>
    </div>`;
}

function taskItems() {
  const q = (state.taskQuery || ($("globalSearch") && $("globalSearch").value) || "").toLowerCase();
  return reminders().filter((item) => !q || `${item.title} ${item.notes || ""}`.toLowerCase().includes(q));
}

function istYmd(date = new Date()) {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function addIstDays(ymd, days) {
  const date = new Date(`${ymd}T12:00:00+05:30`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function istWeekday(ymd) {
  return new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", weekday: "short" });
}

function istAt(ymd, hm) {
  return new Date(`${ymd}T${hm}:00+05:30`);
}

function nextMondayYmd(today = istYmd()) {
  let ymd = addIstDays(today, 1);
  while (istWeekday(ymd) !== "Mon") ymd = addIstDays(ymd, 1);
  return ymd;
}

function taskDueDate() {
  const today = istYmd();
  if (state.taskWhen === "hour") return new Date(Date.now() + 60 * 60 * 1000);
  if (state.taskWhen === "evening") {
    const evening = istAt(today, "18:00");
    return evening.getTime() > Date.now() + 5 * 60 * 1000 ? evening : istAt(addIstDays(today, 1), "18:00");
  }
  if (state.taskWhen === "tomorrow") return istAt(addIstDays(today, 1), "09:00");
  if (state.taskWhen === "week") return istAt(nextMondayYmd(today), "09:00");
  const date = state.taskDate || addIstDays(today, 1);
  const time = state.taskTime || "09:00";
  return istAt(date, time);
}

function taskWhenButtons() {
  const eveningToday = istAt(istYmd(), "18:00").getTime() > Date.now() + 5 * 60 * 1000;
  const options = [
    ["hour", "In 1 hour"],
    ["evening", eveningToday ? "This evening" : "Tomorrow evening"],
    ["tomorrow", "Tomorrow 9 AM"],
    ["week", "Next Monday"],
    ["custom", "Pick date"]
  ];
  return options.map(([id, label]) => `<button class="btn ${state.taskWhen === id ? "primary" : ""}" data-task-when="${id}">${label}</button>`).join("");
}

function renderTasks() {
  const items = taskItems();
  const pending = items.filter((item) => item.status === "pending");
  const done = items.filter((item) => item.status !== "pending");
  const due = taskDueDate();
  const dueLabel = Number.isNaN(due.getTime()) ? "Pick a valid date and time." : when(due.toISOString());
  if (!state.taskDate) state.taskDate = addIstDays(istYmd(), 1);
  return `
    <div class="page-head"><div class="page-kicker">Tasks</div><h1>Tasks</h1><p>Write what you need to do, pick when you want a reminder, then press Enter. If a task stays unfinished for 24 hours, NEXUS emails you. Delete removes a task you no longer need.</p></div>
    <section class="panel task-create">
      <div class="task-create-main">
        <input class="field" id="taskTitle" placeholder="What do you need to do?" value="${esc(state.taskDraft)}" autocomplete="off" />
        <button class="btn primary" data-action="create-task">Add task</button>
      </div>
      <div class="task-when">${taskWhenButtons()}</div>
      ${state.taskWhen === "custom" ? `<div class="task-custom">
        <label>Date <input class="field" id="taskDate" type="date" value="${esc(state.taskDate)}" /></label>
        <label>Time <input class="field" id="taskTime" type="time" value="${esc(state.taskTime || "09:00")}" /></label>
      </div>` : ""}
      <div class="task-due-hint">Reminder: ${esc(dueLabel)}</div>
      ${state.taskError ? `<div class="error-box">${esc(state.taskError)}</div>` : ""}
    </section>
    <div class="row">
      <button class="btn ${state.taskView === "list" ? "primary" : ""}" data-task-view="list">List</button>
      <button class="btn ${state.taskView === "kanban" ? "primary" : ""}" data-task-view="kanban">Kanban</button>
      <input class="field" id="taskQuery" value="${esc(state.taskQuery)}" placeholder="Search tasks" />
    </div>
    ${state.taskView === "kanban" ? `<div class="kanban">
      <div class="kanban-col"><h3>PENDING</h3>${pending.map((item) => `<div class="kanban-task"><button class="btn kanban-card" data-task="${esc(item.id)}">${esc(item.title)}<div class="muted">${esc(when(item.dueAt))}</div></button><button class="btn danger" data-delete-task="${esc(item.id)}">Delete</button></div>`).join("") || empty("None")}</div>
      <div class="kanban-col"><h3>DONE</h3>${done.map((item) => `<div class="kanban-task"><button class="btn kanban-card" data-task="${esc(item.id)}">${esc(item.title)}</button><button class="btn danger" data-delete-task="${esc(item.id)}">Delete</button></div>`).join("") || empty("None")}</div>
    </div>` : `<section class="panel table-wrap"><table><thead><tr><th>Task</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${items.map((item) => `<tr><td><button class="btn ghost" data-task="${esc(item.id)}">${esc(item.title)}</button><div class="muted">${esc(item.notes || "")}</div></td><td>${esc(when(item.dueAt))}</td><td>${pill(item.status)}</td><td class="row">${item.status === "pending" ? `<button class="btn" data-done="${esc(item.id)}">Done</button>` : ""}<button class="btn danger" data-delete-task="${esc(item.id)}">Delete</button></td></tr>`).join("") || `<tr><td colspan="4">${empty("No tasks yet. Add one above.")}</td></tr>`}
    </tbody></table></section>`}`;
}

async function createTask() {
  const title = (($("taskTitle") && $("taskTitle").value) || state.taskDraft || "").trim();
  state.taskDraft = title;
  if ($("taskDate")) state.taskDate = $("taskDate").value;
  if ($("taskTime")) state.taskTime = $("taskTime").value;
  if (!title) {
    state.taskError = "Write the task first.";
    renderPage();
    if ($("taskTitle")) $("taskTitle").focus();
    return;
  }
  const due = taskDueDate();
  if (Number.isNaN(due.getTime())) {
    state.taskError = "Pick a valid date and time.";
    renderPage();
    return;
  }
  await api("/reminders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, dueAt: due.toISOString() })
  });
  state.taskDraft = "";
  state.taskError = "";
  toast("Task added · " + when(due.toISOString()));
  await refresh();
  renderPage();
  if ($("taskTitle")) $("taskTitle").focus();
}

function renderEmail() {
  const all = emails();
  const inbox = all.filter((email) => {
    if (state.emailFilter === "important") return email.category === "important" || email.requiresResponse;
    if (state.emailFilter === "classified") return Boolean(email.category);
    if (state.emailFilter === "processed") return true;
    if (state.emailFilter === "followups") return false;
    if (!["inbox", "drafts", "all"].includes(state.emailFilter) && email.category !== state.emailFilter) return false;
    return true;
  });
  const selectedDraft = drafts().find((draft) => String(draft.id) === String(state.selectedDraft)) || null;
  const selected = inbox.find((email) => email.gmailId === state.selectedEmail) || inbox[0] || null;
  const counts = {};
  all.forEach((email) => { counts[email.category || "unclassified"] = (counts[email.category || "unclassified"] || 0) + 1; });
  return `
    <div class="page-head"><div class="page-kicker">Inbox</div><h1>Your mail</h1><p>NEXUS reads new mail and shows a short summary here. Full email text stays in Gmail. Open a message to see what it is about and whether a reply looks needed.</p></div>
    <div class="row">
      ${[["inbox", "Recent mail"], ["processed", "Already checked"], ["classified", "Mail types"], ["important", "Important"], ["drafts", "Drafts"], ["followups", "Follow-ups"]].map(([id, label]) => `<button class="btn ${state.emailFilter === id ? "primary" : ""}" data-email-filter="${id}">${label}</button>`).join("")}
    </div>
    ${state.emailFilter === "classified" ? `<section class="panel"><h2>How recent mail was sorted</h2><div class="row">${Object.entries(counts).map(([key, value]) => `<span class="pill info">${esc(key)} ${value}</span>`).join("") || empty("No mail has been sorted yet.")}</div></section>` : ""}
    ${state.emailFilter === "followups" ? `<section class="panel"><p>Follow-up work lives on the Follow-ups page.</p><button class="btn" data-nav="followups">Open Follow-ups</button></section>` : ""}
    ${state.emailFilter === "drafts" ? `<div class="split">
      <div class="list-pane">${drafts().map((draft) => `<button class="list-item ${String(state.selectedDraft) === String(draft.id) ? "active" : ""}" data-draft="${esc(draft.id)}"><strong>${esc(draft.subject)}</strong><div class="muted">${esc(draft.to_address)} · ${esc(draft.status)}</div></button>`).join("") || empty("No drafts.")}</div>
      <div class="detail-pane">${selectedDraft ? `
        <div class="pill warn">${esc(selectedDraft.status)}</div>
        <h2 style="margin:10px 0 4px;text-transform:none;letter-spacing:0;color:var(--text);font-size:20px">${esc(selectedDraft.subject)}</h2>
        <div class="muted">${esc(selectedDraft.to_address)}</div>
        <p class="muted">This is a saved reply draft. Nothing is sent until you approve it.</p>
        <textarea id="draftBody" rows="10" readonly>${esc(selectedDraft.body || "")}</textarea>
        <p class="muted">Review the draft here. To send it, open Approvals and approve that request.</p>
      ` : empty("Select a draft.")}</div>
    </div>` : state.emailFilter === "followups" ? "" : `
    <div class="split">
      <div class="list-pane">${inbox.map((email) => `<button class="list-item ${selected && selected.gmailId === email.gmailId ? "active" : ""}" data-email="${esc(email.gmailId)}"><strong>${esc(email.subject)}</strong><div class="muted">${esc(email.sender)}</div></button>`).join("") || empty("No emails in this view.")}</div>
      <div class="detail-pane">${selected ? `
        ${pill((selected.category || "unclassified").replaceAll("_", " "))}
        <h2 style="margin:10px 0 4px;text-transform:none;letter-spacing:0;color:var(--text);font-size:20px">${esc(selected.subject)}</h2>
        <div class="muted">${esc(selected.sender)} · ${esc(when(selected.receivedAt))}</div>
        <h2 style="margin-top:16px">Short summary</h2>
        <p>${esc(selected.summary || "No summary saved yet.")}</p>
        <h2>Opening lines</h2>
        <p class="muted">${esc(selected.snippet || "No preview saved.")}</p>
        <div class="muted">${selected.requiresResponse ? "This mail may need a reply. Check Drafts and Approvals before anything is sent." : "No reply looks needed."}</div>
        <p class="muted">The full email stays in Gmail. This page only shows the summary.</p>
      ` : empty("Select an email.")}</div>
    </div>`}`;
}

function renderFollowups() {
  const items = followups().filter((item) => {
    const now = Date.now();
    if (state.followupFilter === "due") return ["DETECTED", "DRAFTED"].includes(item.status) && new Date(item.suggestedAt).getTime() <= now;
    if (state.followupFilter === "upcoming") return ["DETECTED", "DRAFTED"].includes(item.status) && new Date(item.suggestedAt).getTime() > now;
    if (state.followupFilter === "snoozed") return item.status === "SNOOZED";
    if (state.followupFilter === "drafted") return item.status === "DRAFTED";
    return true;
  });
  const settings = (state.data.followups && state.data.followups.settings) || {};
  const detail = state.followupDetail;
  return `
    <div class="page-head"><div class="page-kicker">Follow-ups</div><h1>Mail waiting for a reply</h1><p>NEXUS watches mail you sent. If nobody replies, it can draft a follow-up. The draft is not sent until you approve it.</p></div>
    <div class="row">
      <button class="btn" data-action="followup-scan">Check sent mail now</button>
      ${[["all", "All"], ["due", "Due now"], ["upcoming", "Coming later"], ["snoozed", "Snoozed"], ["drafted", "Draft ready"]].map(([id, label]) => `<button class="btn ${state.followupFilter === id ? "primary" : ""}" data-followup-filter="${id}">${label}</button>`).join("")}
    </div>
    <section class="panel followup-settings">
      <h2>When to remind you</h2>
      <label>First reminder after <input class="field" id="followupFirstDays" type="number" value="${esc(settings.firstDays || 2)}" /> days</label>
      <label>Second reminder after <input class="field" id="followupSecondDays" type="number" value="${esc(settings.secondDays || 4)}" /> days</label>
      <label>Last reminder after <input class="field" id="followupFinalDays" type="number" value="${esc(settings.finalDays || 7)}" /> days</label>
      <label>Count <select id="followupDayMode"><option value="calendar">every day</option><option value="business" ${settings.dayMode === "business" ? "selected" : ""}>weekdays only</option></select></label>
      <label>Look back <input class="field" id="followupLookbackDays" type="number" value="${esc(settings.lookbackDays || 90)}" /> days</label>
      <button class="btn" data-action="save-followup-settings">Save reminder timing</button>
    </section>
    <section class="panel table-wrap"><table><thead><tr><th>Status</th><th>Subject</th><th>Due</th><th></th></tr></thead><tbody>
      ${items.map((item) => `<tr><td>${pill(item.status)}</td><td>${esc(item.subject)}<div class="muted">${esc(item.toAddress || "")}</div></td><td>${esc(when(item.suggestedAt))}</td><td class="row">
        <button class="btn" data-followup-view="${esc(item.id)}">View</button>
        <button class="btn" data-followup-draft="${esc(item.id)}">Draft</button>
        <button class="btn" data-followup-snooze="${esc(item.id)}">Snooze</button>
        <button class="btn danger" data-followup-dismiss="${esc(item.id)}">Dismiss</button>
      </td></tr>`).join("") || `<tr><td colspan="4">${empty("No follow-ups in this filter.")}</td></tr>`}
    </tbody></table></section>
    <section class="panel">
      <h2>Draft editor</h2>
      <pre class="brief-block muted" id="followupOriginal">${esc(detail && detail.original ? [detail.original.subject, detail.original.toAddress, detail.original.snippet].filter(Boolean).join("\n") : "Click View on a row to see the original sent mail.")}</pre>
      <input class="field" id="followupDraftSubject" placeholder="Draft subject" value="${esc(detail && detail.draft ? detail.draft.subject || "" : "")}" />
      <textarea id="followupDraftBody" rows="6" placeholder="Generated follow-up draft">${esc(detail && detail.draft ? detail.draft.body || "" : "")}</textarea>
      <button class="btn" data-action="save-followup-draft">Save draft edits</button>
    </section>`;
}

function jobItems() {
  const q = (state.jobQuery || ($("globalSearch") && $("globalSearch").value) || "").toLowerCase();
  const filter = state.jobFilter || "active";
  return trackerJobs().filter((job) => {
    if (filter === "active" && ["REJECTED", "WITHDRAWN", "GHOSTED", "OFFER"].includes(job.status)) return false;
    if (filter === "applied" && job.status !== "APPLIED") return false;
    if (filter === "interview" && !["ASSESSMENT", "INTERVIEW"].includes(job.status)) return false;
    if (filter === "closed" && !["REJECTED", "WITHDRAWN", "GHOSTED", "OFFER"].includes(job.status)) return false;
    return !q || `${job.title} ${job.company || ""} ${job.notes || ""} ${job.nextAction || ""}`.toLowerCase().includes(q);
  });
}

function daysSince(value) {
  if (!value) return "";
  const ms = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const days = Math.floor(ms / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "1 day ago";
  return days + " days ago";
}

function jobNextStep(job) {
  if (!job) return "";
  if (job.nextAction) return job.nextAction;
  if (job.status === "PREPARING" || job.status === "SAVED") return "Apply yourself, then mark Applied";
  if (job.status === "APPLIED") return "Wait for a reply, then update the status";
  if (job.status === "ASSESSMENT") return "Finish the assessment, then update the status";
  if (job.status === "INTERVIEW") return "Prepare for the interview";
  if (job.status === "OFFER") return "Decide on the offer";
  if (job.status === "REJECTED") return "Closed. No action needed";
  if (job.status === "GHOSTED") return "No reply yet. Follow up or close it";
  if (job.status === "WITHDRAWN") return "You withdrew this application";
  return "Update the status";
}

function jobStatusHelp(status) {
  const help = {
    SAVED: "Kept here, not applied yet",
    PREPARING: "Saved from Latest jobs, not applied yet",
    APPLIED: "You applied. Waiting for a reply",
    ASSESSMENT: "They sent a test or assignment",
    INTERVIEW: "They invited you to interview",
    OFFER: "They made an offer",
    REJECTED: "They said no",
    WITHDRAWN: "You stopped this application",
    GHOSTED: "No reply for a long time"
  };
  return help[status] || "";
}

function huntJobs() { return (state.data.hunt && state.data.hunt.jobs) || []; }

function sourceLabel(source) {
  const value = String(source || "job");
  const labels = {
    "linkedin-alert": "LinkedIn alert",
    "gmail-alert": "Job alert email",
    remotive: "Remotive",
    jobicy: "Jobicy",
    remoteok: "RemoteOK"
  };
  return labels[value] || value.replaceAll("-", " ");
}

function ageLabel(minutes, source) {
  const prefix = String(source || "").includes("alert") ? "alert " : "";
  if (minutes == null) return "time unknown";
  if (minutes < 60) return prefix + minutes + " min ago";
  const hours = Math.round(minutes / 60);
  if (hours < 48) return prefix + hours + "h ago";
  return prefix + Math.round(hours / 24) + "d ago";
}

function renderHunt() {
  const hunt = state.data.hunt || { jobs: [], lastRunAt: null, intervalMinutes: 5, maxAgeHours: 48 };
  const jobs = huntJobs();
  return `
    <div class="page-head"><div class="page-kicker">Latest jobs</div><h1>Latest jobs for you</h1><p>NEXUS looks for new jobs every ${esc(hunt.intervalMinutes || 5)} minutes from your alert emails and public boards. Only posts from the last ${esc(hunt.maxAgeHours || 48)} hours stay here. Open and apply yourself. After you click Apply, the job leaves this list and moves to the tracker as Applied.</p></div>
    <div class="metric-rail">
      ${metric("Ready to review", jobs.length, "Fresh jobs waiting for you")}
      ${metric("Last check", hunt.lastRunAt ? when(hunt.lastRunAt) : "Not yet")}
      ${metric("Checks every", (hunt.intervalMinutes || 5) + " min")}
    </div>
    <div class="row">
      <button class="btn primary" data-action="hunt-scan">Find jobs now</button>
      <button class="btn" data-nav="jobs">Open job tracker</button>
    </div>
    <section class="panel">
      ${jobs.map((job) => `<div class="hunt-item"><div class="hunt-score"><strong>${esc(job.score ?? 0)}%</strong><div class="muted">match</div></div><div>
        <strong>${esc(job.title)}</strong>
        <div class="muted">${esc(job.company || "")}${job.location ? " · " + esc(job.location) : ""} · ${esc(ageLabel(job.ageMinutes, job.source))} · ${esc(sourceLabel(job.source))}</div>
        <div class="row">
          ${job.applyUrl ? `<button class="btn primary" data-hunt-apply="${esc(job.id)}" data-apply-url="${esc(job.applyUrl)}">Open and apply</button>` : `<button class="btn primary" data-hunt-apply="${esc(job.id)}">Mark applied</button>`}
          <button class="btn" data-hunt-track="${esc(job.id)}">Save to tracker</button>
        </div>
      </div></div>`).join("") || empty("No fresh jobs yet. Click Find jobs now.")}
    </section>
    <p class="muted">Public listings credit Remotive, Jobicy, and RemoteOK and link back to the original post.</p>`;
}

function renderJobs() {
  const tracker = state.data.tracker || { jobs: [], stats: {}, statuses: [], suggestions: [] };
  const statuses = tracker.statuses || ["SAVED", "PREPARING", "APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN", "GHOSTED"];
  const allJobs = trackerJobs();
  const jobs = jobItems();
  const selected = allJobs.find((job) => job.id === state.selectedJob) || (state.jobDetail && state.jobDetail.job) || null;
  const suggestions = tracker.suggestions || [];
  const huntCount = huntJobs().length;
  const appliedCount = allJobs.filter((job) => job.status === "APPLIED").length;
  const interviewCount = allJobs.filter((job) => ["ASSESSMENT", "INTERVIEW"].includes(job.status)).length;
  const closedCount = allJobs.filter((job) => ["OFFER", "REJECTED", "WITHDRAWN", "GHOSTED"].includes(job.status)).length;
  const filters = [["active", "Still open"], ["applied", "Waiting for reply"], ["interview", "Interview"], ["closed", "Closed"], ["all", "All"]];
  const pipeline = ["PREPARING", "APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED"];
  const showForm = Boolean(selected) || state.jobFormOpen;
  return `
    <div class="page-head"><div class="page-kicker">Job tracker</div><h1>Your job applications</h1><p>This page is your application list. New openings stay on Latest jobs. After you apply, the job comes here so you can see where it stands and what to do next. NEXUS does not apply for you.</p></div>
    <section class="how-steps">
      <div class="how-step"><span>1</span><strong>Find a job</strong><p>Open Latest jobs. Those are fresh posts, not applications yet.</p></div>
      <div class="how-step"><span>2</span><strong>Apply yourself</strong><p>Click Open and apply. The job then leaves Latest jobs and lands here as Applied.</p></div>
      <div class="how-step"><span>3</span><strong>Track the reply</strong><p>When a company writes back, mark Interview, Offer, Rejected, or No reply.</p></div>
    </section>
    <div class="metric-rail">
      ${metric("Applications", allJobs.length, "Jobs you are following")}
      ${metric("Waiting for reply", appliedCount, "Applied, no update yet")}
      ${metric("Interviews", interviewCount, "Assessment or interview")}
      ${metric("Closed", closedCount, "Offer, rejected, or no reply")}
    </div>
    <section class="panel status-guide">
      <h2>What the statuses mean</h2>
      <div class="status-guide-grid">
        ${["PREPARING", "APPLIED", "INTERVIEW", "OFFER", "REJECTED", "GHOSTED"].map((status) => `<div><strong>${esc(statusLabel(status))}</strong><div class="muted">${esc(jobStatusHelp(status))}</div></div>`).join("")}
      </div>
    </section>
    ${suggestions.length ? `<section class="panel"><h2>Gmail found a possible update</h2><p class="muted">Confirm only if this matches what actually happened.</p>${suggestions.map((item) => `<div class="feed-item"><div><strong>${esc(item.jobTitle || "Job")}</strong><div class="muted">Suggested status: ${esc(statusLabel(item.suggestedStatus))}. ${esc(item.reason || "")}</div></div><div class="row"><button class="btn primary" data-job-suggest="${esc(item.id)}" data-suggest-action="confirm">Yes, update it</button><button class="btn" data-job-suggest="${esc(item.id)}" data-suggest-action="dismiss">Ignore</button></div></div>`).join("")}</section>` : ""}
    <div class="row">
      <button class="btn primary" data-nav="hunt">Open latest jobs${huntCount ? " · " + huntCount + " waiting" : ""}</button>
      <button class="btn" data-action="tracker-sync">Check Gmail for replies</button>
      <button class="btn" data-action="new-job">Add a job I applied to</button>
      <button class="btn ${state.jobView === "table" ? "primary" : ""}" data-job-view="table">List</button>
      <button class="btn ${state.jobView === "kanban" ? "primary" : ""}" data-job-view="kanban">Board</button>
      <input class="field" id="jobQuery" value="${esc(state.jobQuery)}" placeholder="Search company or role" />
    </div>
    ${allJobs.length ? `<div class="row">${filters.map(([id, label]) => `<button class="btn ${state.jobFilter === id ? "primary" : ""}" data-job-filter="${id}">${label}</button>`).join("")}</div>` : ""}
    ${!allJobs.length ? `<section class="panel tracker-empty">
      <h2>No applications yet</h2>
      <p>This list stays empty until you apply. Latest jobs currently has ${esc(huntCount)} opening${huntCount === 1 ? "" : "s"} waiting for you.</p>
      <div class="row"><button class="btn primary" data-nav="hunt">Go to latest jobs</button><button class="btn" data-action="new-job">I already applied somewhere else</button></div>
    </section>` : state.jobView === "kanban" ? `<div class="kanban">${pipeline.map((status) => `<div class="kanban-col"><h3>${esc(statusLabel(status))}</h3><div class="muted tracker-col-help">${esc(jobStatusHelp(status))}</div>${jobs.filter((job) => job.status === status).map((job) => `<button class="btn kanban-card" data-tracker-open="${esc(job.id)}"><strong>${esc(job.title)}</strong><div class="muted">${esc(job.company || "Company unknown")}</div><div class="muted">${esc(jobNextStep(job))}</div></button>`).join("") || '<div class="muted">None</div>'}</div>`).join("")}</div>` : `<section class="tracker-list">${jobs.map((job) => `<button class="tracker-job ${state.selectedJob === job.id ? "active" : ""}" data-tracker-open="${esc(job.id)}"><div><strong>${esc(job.title)}</strong><div class="muted">${esc(job.company || "Company unknown")}${job.location ? " · " + esc(job.location) : ""}</div></div><div>${pill(job.status)}<div class="muted">${esc(job.appliedAt ? "Applied " + daysSince(job.appliedAt) : "Not applied yet")}</div></div><div><strong>Next</strong><div class="muted">${esc(jobNextStep(job))}</div></div></button>`).join("") || empty("No jobs match this filter.")}</section>`}
    ${showForm ? `<div class="layout-2">
      <section class="panel stack">
        <h2>${selected ? "Update this application" : "Add a job you already applied to"}</h2>
        ${selected ? `<div class="muted">${esc(selected.company || "Company unknown")} · ${esc(jobStatusHelp(selected.status))}</div>` : `<p class="muted">Use this only if the job is not in Latest jobs.</p>`}
        ${selected ? `<div class="row">${["APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED", "GHOSTED"].map((status) => `<button class="btn ${selected.status === status ? "primary" : ""}" data-job-status="${status}">${esc(statusLabel(status))}</button>`).join("")}</div>` : ""}
        <input class="field" id="trackerTitle" placeholder="Job title" value="${esc(selected ? selected.title : "")}" />
        <input class="field" id="trackerCompany" placeholder="Company" value="${esc(selected ? selected.company || "" : "")}" />
        <input class="field" id="trackerUrl" placeholder="Job URL" value="${esc(selected ? selected.url || "" : "")}" />
        <input class="field" id="trackerLocation" placeholder="Location" value="${esc(selected ? selected.location || "" : "")}" />
        <input class="field" id="trackerDeadline" placeholder="Deadline, if you know it" value="${esc(selected ? selected.deadlineAt || "" : "")}" />
        <input class="field" id="trackerRecruiter" placeholder="Recruiter name" value="${esc(selected ? selected.recruiterName || "" : "")}" />
        <input class="field" id="trackerRecruiterEmail" placeholder="Recruiter email" value="${esc(selected ? selected.recruiterEmail || "" : "")}" />
        <select id="trackerPriority">${["high", "medium", "low"].map((item) => `<option ${selected && selected.priority === item ? "selected" : ""}>${item}</option>`).join("")}</select>
        <select id="trackerStatus">${statuses.map((status) => `<option value="${status}" ${selected && selected.status === status ? "selected" : ""}>${esc(statusLabel(status))}</option>`).join("")}</select>
        <textarea id="trackerNotes" placeholder="Notes, recruiter reply, interview time">${esc(selected ? selected.notes || "" : "")}</textarea>
        <div class="row">
          ${selected && selected.url ? `<a class="btn" href="${esc(selected.url)}" target="_blank" rel="noopener noreferrer">Open job post</a>` : ""}
          <button class="btn primary" data-action="save-job">Save details</button>
          ${selected ? `<button class="btn" data-action="job-status">Save status</button><button class="btn" data-action="job-note">Add note</button><button class="btn" data-action="job-followup">Draft a follow-up</button><button class="btn" data-cover="${esc(selected.id)}">Cover letter</button><button class="btn" data-resume="${esc(selected.id)}">Resume draft</button><button class="btn danger" data-action="job-delete">Remove</button>` : ""}
        </div>
      </section>
      <section class="panel">
        <h2>What happened</h2>
        <div class="stack">${((state.jobDetail && state.jobDetail.activity) || []).map((item) => `<div class="muted">${esc(when(item.createdAt))} · ${esc(item.title)}${item.details ? " · " + esc(item.details) : ""}</div>`).join("") || empty(selected ? "No history yet." : "Save the job first to start a history.")}</div>
        <pre class="brief-block muted" id="jobDocBox">Cover letter and resume drafts appear here.</pre>
        ${selected && selected.coverLetter ? `<h2>Stored cover letter</h2><pre class="brief-block muted">${esc(selected.coverLetter)}</pre>` : ""}
      </section>
    </div>` : allJobs.length ? `<p class="muted">Click an application to update its status, notes, or next step.</p>` : ""}`;
}

function monthMatrix(cursor) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const startDay = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  return { year, month, startDay, days };
}

function renderCalendar() {
  const eventsList = calendarEvents();
  const remindersList = pendingTasks();
  const cursor = state.calCursor instanceof Date ? state.calCursor : new Date(state.calCursor);
  const { year, month, startDay, days } = monthMatrix(cursor);
  const today = dayKey(new Date());
  const cells = [];
  for (let i = 0; i < startDay; i += 1) cells.push(`<div class="cal-cell muted-day"></div>`);
  for (let day = 1; day <= days; day += 1) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayEvents = eventsList.filter((event) => dayKey(event.startsAt) === key);
    cells.push(`<div class="cal-cell ${key === today ? "today" : ""}"><strong>${day}</strong>${dayEvents.map((event) => `<button class="list-item" data-cal-event="${esc(event.id)}">${esc(event.title)}</button>`).join("")}</div>`);
  }
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const visible = eventsList.filter((event) => {
    const startAt = new Date(event.startsAt);
    if (state.calView === "day") return startAt.toDateString() === new Date().toDateString();
    if (state.calView === "week") return startAt >= weekStart && startAt <= new Date(weekStart.getTime() + 7 * 86400000);
    return true;
  });
  return `
    <div class="page-head"><div class="page-kicker">Calendar</div><h1>Calendar</h1><p>${state.data.calendar && state.data.calendar.icsConfigured ? "Your Google Calendar is connected. NEXUS shows upcoming events here." : "Google Calendar is not connected yet. You can still add local events below."} Click an event to read it. Existing Google events cannot be edited here.</p></div>
    <div class="row">
      <button class="btn ${state.calView === "month" ? "primary" : ""}" data-cal-view="month">Month</button>
      <button class="btn ${state.calView === "week" ? "primary" : ""}" data-cal-view="week">Week</button>
      <button class="btn ${state.calView === "day" ? "primary" : ""}" data-cal-view="day">Day</button>
      <button class="btn" data-action="calendar-sync">Refresh from Google</button>
    </div>
    ${state.calView === "month" ? `<div class="cal-grid">${cells.join("")}</div>` : `<section class="panel">${visible.map((event) => `<button class="feed-item" data-cal-event="${esc(event.id)}"><span></span><div><strong>${esc(event.title)}</strong><div class="muted">${esc(when(event.startsAt))}${event.location ? " · " + esc(event.location) : ""}</div></div></button>`).join("") || empty("No events in this view.")}</section>`}
    <section class="panel row">
      <input class="field" id="eventTitle" placeholder="Interview with Acme" />
      <label class="muted">When <input class="field" id="eventStart" type="datetime-local" /></label>
      <button class="btn primary" data-action="create-event">Add event</button>
    </section>
    <section class="panel"><h2>Task reminders</h2>${remindersList.map((item) => `<div>${esc(item.title)} · ${esc(when(item.dueAt))}</div>`).join("") || empty("No task reminders waiting.")}</section>`;
}

function refList(items) {
  return (items || []).map((item) => `<div class="muted">${esc(item.title || item)}</div>`).join("") || empty("None stored.");
}

function renderBriefing() {
  const briefing = state.data.briefing || {};
  const morning = briefing.morning;
  const structured = morning && morning.structured ? morning.structured : null;
  return `
    <div class="page-head"><div class="page-kicker">Daily briefing</div><h1>Today's briefing</h1><p>This page shows the last saved summary of your mail, tasks, jobs, and calendar. Opening the page does not create a new one. Click a button when you want a fresh briefing.</p></div>
    <div class="row">
      <button class="btn primary" data-action="briefing">Make morning briefing</button>
      <button class="btn" data-action="evening">Make evening recap</button>
      <button class="btn" data-action="summary">Make daily summary</button>
    </div>
    <section class="panel"><h2>Morning</h2><pre class="brief-block">${esc(morning ? morning.content : "No morning briefing yet. Click Make morning briefing.")}</pre></section>
    ${structured ? `<div class="layout-2">
      <section class="panel"><h2>Important emails</h2>${refList(structured.email && structured.email.important)}</section>
      <section class="panel"><h2>Tasks</h2>${refList(structured.tasks && structured.tasks.today)}</section>
      <section class="panel"><h2>Upcoming events</h2>${refList(structured.calendar && structured.calendar.today)}</section>
      <section class="panel"><h2>Job updates</h2>${refList(structured.jobs && structured.jobs.newlyDiscovered)}</section>
      <section class="panel"><h2>Follow-ups</h2>${refList(structured.email && structured.email.dueFollowups)}</section>
      <section class="panel"><h2>Automation health</h2>${refList(structured.system && structured.system.failures)}</section>
    </div>` : ""}
    <section class="panel"><h2>Evening</h2><pre class="brief-block muted">${esc(briefing.evening ? briefing.evening.content : "No evening recap yet.")}</pre></section>
    <section class="panel"><h2>Daily summary</h2><pre class="brief-block muted">${esc((state.data.summary && state.data.summary.summary) || "No daily summary yet.")}</pre></section>`;
}

function rangedEvents() {
  if (state.analyticsRange === "all") return events();
  const days = Number(state.analyticsRange);
  const cutoff = Date.now() - days * 86400000;
  return events().filter((item) => new Date(item.createdAt).getTime() >= cutoff);
}

function renderAnalytics() {
  const slice = emails();
  const counts = {};
  slice.forEach((email) => { counts[email.category || "unclassified"] = (counts[email.category || "unclassified"] || 0) + 1; });
  const max = Math.max(1, ...Object.values(counts), 1);
  const analytics = (state.data.trackerAnalytics && state.data.trackerAnalytics.analytics) || {};
  const items = rangedEvents();
  const succeeded = items.filter((item) => item.status === "succeeded").length;
  const failed = items.filter((item) => item.status === "failed").length;
  const evening = state.data.briefing && state.data.briefing.evening && state.data.briefing.evening.structured;
  const morning = state.data.briefing && state.data.briefing.morning && state.data.briefing.morning.structured;
  const saved = (evening && evening.evening && evening.evening.estimatedTimeSavedMinutes)
    || (morning && morning.evening && morning.evening.estimatedTimeSavedMinutes);
  return `
    <div class="page-head"><div class="page-kicker">Numbers</div><h1>How things are going</h1><p>These numbers come from mail NEXUS has already checked, recent automation results, and jobs you are tracking. If a number cannot be calculated yet, it shows n/a.</p></div>
    <div class="row">
      ${[["7", "7 days"], ["30", "30 days"], ["all", "All loaded"]].map(([id, label]) => `<button class="btn ${state.analyticsRange === id ? "primary" : ""}" data-analytics-range="${id}">${label}</button>`).join("")}
    </div>
    <div class="metric-rail">
      ${metric("Recent mail", slice.length, "Messages in the latest inbox check")}
      ${metric("Finished OK", succeeded)}
      ${metric("Failed", failed)}
      ${metric("Success rate", succeeded + failed ? Math.round((succeeded / (succeeded + failed)) * 100) + "%" : "n/a")}
      ${metric("Applications", analytics.total ?? 0)}
      ${metric("Time saved", saved == null ? "n/a" : saved + " min", saved == null ? "Shown after a briefing estimates it" : "From the latest briefing")}
    </div>
    <section class="panel">
      <h2>Mail types in the latest check</h2>
      <div class="chart">${Object.entries(counts).map(([key, value]) => `<div class="bar" title="${esc(key)}: ${value}" style="height:${Math.round((value / max) * 100)}%"></div>`).join("") || empty("No email classifications yet.")}</div>
      <div class="row">${Object.entries(counts).map(([key, value]) => `<span class="muted">${esc(key)} ${value}</span>`).join("")}</div>
    </section>
    <section class="panel"><h2>Applications by source</h2><div class="muted">${Object.entries(analytics.applicationsBySource || {}).map(([key, value]) => `${esc(key)} ${value}`).join(" · ") || "n/a"}</div></section>
    <section class="panel"><h2>Interview conversion</h2><div class="muted">${analytics.missing && analytics.missing.applicationToInterview ? "n/a — no applied applications yet." : analytics.applicationToInterview}</div></section>`;
}

function renderHealth() {
  const health = state.data.health || {};
  const status = state.data.status || {};
  const failed = failedEvents();
  return `
    <div class="page-head"><div class="page-kicker">System status</div><h1>Is NEXUS working?</h1><p>This page shows whether mail, AI, and automatic jobs are running. If something failed, you can run that job again from here. Sending and submitting still need your approval.</p></div>
    <div class="metric-rail">
      ${metric("NEXUS", status.paused ? "Paused" : "Running")}
      ${metric("Auto check", status.paused ? "Paused" : "On a timer")}
      ${metric("Gmail", health.gmailReady ? "Connected" : "Not connected")}
      ${metric("AI uses today", health.groq && health.groq.dayRequests != null ? health.groq.dayRequests : "n/a")}
      ${metric("Saved mail", health.stats ? health.stats.storedEmails : "n/a")}
      ${metric("Last error", status.lastError ? "Yes" : "None")}
    </div>
    ${status.lastError ? `<div class="error-box">${esc(status.lastError)}</div>` : ""}
    <section class="panel"><h2>Recent problems</h2>${failed.map((item) => `<button class="feed-item" data-event="${esc(item.id)}"><span class="dot bad"></span><div><strong>${esc(prettyEventTitle(item.title))}</strong><div class="muted">${esc(item.description)}</div></div><div class="muted">${esc(when(item.createdAt))}</div></button>`).join("") || empty("No recent problems.")}</section>
    <section class="panel">
      <h2>Try again</h2>
      <p class="muted">These buttons rerun a safe automatic job. They do not send mail or submit a job by themselves.</p>
      <div class="row">
        <button class="btn" data-action="poll">Check mail again</button>
        <button class="btn" data-action="productivity">Update jobs and reminders</button>
        <button class="btn" data-action="followup-scan">Check unanswered mail</button>
        <button class="btn" data-action="tracker-sync">Update job tracker</button>
      </div>
    </section>
    <section class="panel table-wrap"><h2>Recent automatic jobs</h2><table><thead><tr><th>Job</th><th>Status</th><th>Started</th></tr></thead><tbody>
      ${((status.recentTasks) || []).map((task) => `<tr><td>${esc(taskTypeLabel(task.taskType))}</td><td>${pill(task.status)}</td><td>${esc(when(task.startedAt))}${task.errorText ? `<div class="muted">${esc(task.errorText)}</div>` : ""}</td></tr>`).join("") || `<tr><td colspan="3">${empty("No automatic job history yet.")}</td></tr>`}
    </tbody></table></section>`;
}

function renderApprovals() {
  const approvals = (state.data.approvals && state.data.approvals.approvals) || [];
  const status = state.data.status || {};
  return `
    <div class="page-head"><div class="page-kicker">Approvals</div><h1>Things waiting for your OK</h1><p>NEXUS asks here before sending mail or submitting a job. Nothing leaves this computer until you approve. Even after approve, sending stays off unless that permission is turned on in Settings.</p></div>
    <div class="muted" style="margin-bottom:12px">Sending mail is ${status.allowSend ? "allowed" : "blocked"} · Job submit is ${status.allowJobSubmit ? "allowed" : "blocked"}</div>
    <div class="stack">
      ${approvals.map((item) => `<section class="panel approval-card">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <div>
            <button class="btn ghost" data-approval="${esc(item.id)}">${esc(item.title || item.actionType)}</button>
            <p>${esc(item.description || item.actionSummary || "")}</p>
            <p><strong>Why is NEXUS asking?</strong> ${esc(item.why || item.riskExplanation || "This would send something outside NEXUS.")}</p>
            <p class="muted"><strong>If you approve:</strong> ${esc(item.ifApproved || "The action runs only if sending is allowed in Settings.")}</p>
            <p class="muted">Asked ${esc(when(item.requestedAt))}</p>
          </div>
          <div class="row"><button class="btn primary" data-approve="${esc(item.id)}">Yes, approve</button><button class="btn danger" data-reject="${esc(item.id)}">No, reject</button></div>
        </div>
      </section>`).join("") || `<section class="panel">${empty("Nothing is waiting. NEXUS will ask here before sending mail or submitting a job.")}</section>`}
    </div>`;
}

function renderSettings() {
  const profile = (state.data.profile && state.data.profile.profile) || {};
  const status = state.data.status || {};
  return `
    <div class="page-head"><div class="page-kicker">Settings</div><h1>Settings</h1><p>Start, pause, or stop NEXUS here. Your profile helps job matching. Passwords and keys stay on this computer, not on this page.</p></div>
    <div class="row">
      <button class="btn primary" data-action="resume">Start / Resume</button>
      <button class="btn" data-action="pause">Pause automatic work</button>
      <button class="btn danger" data-action="stop">Stop NEXUS</button>
      <button class="btn" data-action="poll">Check mail now</button>
    </div>
    <section class="panel stack">
      <div class="muted">NEXUS is ${status.paused ? "paused" : "running"}. Sending mail is ${status.allowSend ? "allowed" : "blocked"}. Job submit is ${status.allowJobSubmit ? "allowed" : "blocked"}.</div>
      <h2>Your profile</h2>
      <input class="field" id="profileName" placeholder="Full name" value="${esc(profile.fullName || "")}" />
      <input class="field" id="profileEmail" placeholder="Email" value="${esc(profile.email || "")}" />
      <input class="field" id="profilePhone" placeholder="Phone" value="${esc(profile.phone || "")}" />
      <input class="field" id="profileSkills" placeholder="Skills, comma separated" value="${esc((profile.skills || []).join(", "))}" />
      <textarea id="profileResume" rows="8" placeholder="Paste your resume text here">${esc(profile.resumeText || "")}</textarea>
      <button class="btn primary" data-action="save-profile">Save profile</button>
    </section>`;
}

function growthData() {
  return state.data.growth || { settings: { dsaDifficulty: "medium", systemDesignDifficulty: "medium" }, today: null, streak: 0, longestStreak: 0, completedDays: 0, progress: {}, history: [] };
}

function growthTrackCard(item, notesId) {
  if (!item) return "";
  const question = item.question || {};
  const done = item.status === "done";
  return `<section class="panel growth-card ${done ? "done" : ""}">
    <div class="row growth-card-head">
      <div>
        <div class="page-kicker">${esc(item.track === "dsa" ? "DSA" : "System design")}</div>
        <h2>${esc(question.title || "Question")}</h2>
      </div>
      ${pill(done ? "done" : "pending")}
    </div>
    <p class="muted">${esc((question.topic || "") + " · " + (item.difficulty || ""))}</p>
    <p class="growth-prompt">${esc(question.prompt || "")}</p>
    ${(question.hints || []).length ? `<details class="growth-hints"><summary>Hints</summary><ul class="plain-list">${question.hints.map((hint) => `<li>${esc(hint)}</li>`).join("")}</ul></details>` : ""}
    ${(question.checklist || []).length ? `<div><strong>Cover this</strong><ul class="plain-list">${question.checklist.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></div>` : ""}
    <label class="growth-notes">Your notes<textarea id="${notesId}" rows="4" placeholder="Write the approach, tradeoffs, or a dry run">${esc(item.notes || "")}</textarea></label>
    <div class="row">
      <button class="btn" data-growth-notes="${esc(item.track)}">Save notes</button>
      ${done ? `<span class="muted">Completed ${esc(when(item.completedAt))}</span>` : `<button class="btn primary" data-growth-complete="${esc(item.track)}">Mark done</button>`}
    </div>
  </section>`;
}

function renderGrowth() {
  const growth = growthData();
  const settings = growth.settings || {};
  const today = growth.today || {};
  const progress = growth.progress || {};
  const history = growth.history || [];
  return `
    <div class="page-head"><div class="page-kicker">Growth</div><h1>Daily DSA and system design</h1><p>NEXUS gives one DSA question and one system design question each day. Set the difficulty, solve both, and keep the streak. A streak day counts only when both tracks are done.</p></div>
    <div class="metric-rail">
      ${metric("Streak", growth.streak || 0, "Consecutive days with both done")}
      ${metric("Longest", growth.longestStreak || 0, "Best streak so far")}
      ${metric("Days done", growth.completedDays || 0, "Days you finished both")}
      ${metric("DSA sheet", (progress.dsaDone || 0) + " / " + (progress.dsaTotal || 0), "DSA questions completed")}
      ${metric("Design sheet", (progress.systemDesignDone || 0) + " / " + (progress.systemDesignTotal || 0), "System design questions completed")}
      ${metric("Today", today.complete ? "Done" : "Open", today.complete ? "Both tracks finished" : "Finish both to keep the streak")}
    </div>
    <section class="panel followup-settings">
      <h2>Difficulty</h2>
      <label>DSA<select id="growthDsaDifficulty">
        ${["easy", "medium", "hard"].map((level) => `<option value="${level}" ${settings.dsaDifficulty === level ? "selected" : ""}>${level}</option>`).join("")}
      </select></label>
      <label>System design<select id="growthSdDifficulty">
        ${["easy", "medium", "hard"].map((level) => `<option value="${level}" ${settings.systemDesignDifficulty === level ? "selected" : ""}>${level}</option>`).join("")}
      </select></label>
      <button class="btn primary" data-action="save-growth-settings">Save difficulty</button>
      <p class="muted">Changing difficulty replaces only today's unfinished question.</p>
    </section>
    <div class="growth-grid">
      ${growthTrackCard(today.dsa, "growthDsaNotes")}
      ${growthTrackCard(today.systemDesign, "growthSdNotes")}
    </div>
    <section class="panel">
      <h2>Recent days</h2>
      ${history.map((item) => `<div class="feed-item"><div><strong>${esc(item.dayKey)}</strong><div class="muted">DSA: ${esc(item.dsaTitle)} · Design: ${esc(item.systemDesignTitle)}</div></div><div>${pill(item.complete ? "done" : "pending")}<div class="muted">${item.dsaDone ? "DSA done" : "DSA open"} · ${item.systemDesignDone ? "Design done" : "Design open"}</div></div></div>`).join("") || empty("No Growth days yet.")}
    </section>`;
}

function renderPage() {
  if (state.loading && !state.data.health) {
    $("page").innerHTML = '<div class="skeleton"></div>';
    return;
  }
  if (state.error) {
    $("page").innerHTML = `<div class="error-box">${esc(state.error)}</div>`;
    return;
  }
  const renderers = {
    command: renderCommand,
    assistant: renderAssistant,
    timeline: renderTimeline,
    workflows: renderWorkflows,
    tasks: renderTasks,
    email: renderEmail,
    followups: renderFollowups,
    hunt: renderHunt,
    jobs: renderJobs,
    growth: renderGrowth,
    calendar: renderCalendar,
    briefing: renderBriefing,
    analytics: renderAnalytics,
    health: renderHealth,
    approvals: renderApprovals,
    settings: renderSettings
  };
  $("page").innerHTML = (renderers[state.page] || renderCommand)();
  bindCanvas();
}

async function refresh() {
  try {
    const [health, status, emailData, approvals, draftData, summary, reminderData, calendar, jobs, hunt, profile, followupData, tracker, trackerAnalytics, briefingHistory, activity, commands, notificationData, growth] = await Promise.all([
      api("/health"),
      api("/status"),
      api("/emails"),
      api("/approvals"),
      api("/drafts"),
      api("/summary"),
      api("/reminders"),
      api("/calendar"),
      api("/jobs"),
      api("/job-hunter"),
      api("/profile"),
      api("/followups"),
      api("/job-tracker"),
      api("/job-tracker/analytics"),
      api("/briefing/history?limit=10"),
      api("/activity?limit=100"),
      api("/commands/history"),
      api("/notifications"),
      api("/growth")
    ]);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const briefings = briefingHistory.briefings || [];
    const briefing = {
      morning: briefings.find((item) => item.briefingDate === today && item.briefingType === "morning") || null,
      evening: briefings.find((item) => item.briefingDate === today && item.briefingType === "evening") || null
    };
    state.data = { health, status, emails: emailData, approvals, drafts: draftData, summary, reminders: reminderData, calendar, jobs, hunt, profile, followups: followupData, tracker, trackerAnalytics, briefing, activity, commands, notifications: notificationData, growth };
    state.error = "";
  } catch (error) {
    state.error = error.message;
  } finally {
    state.loading = false;
    setChrome();
    const active = document.activeElement;
    const editing = Boolean(active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) && ($("page").contains(active) || active.id === "globalSearch" || active.id === "paletteInput" || active.id === "commandInput"));
    if (!editing) renderPage();
  }
}

function go(page) {
  location.hash = "#/" + page;
}

function closeMobileNav() {
  $("sidebar").classList.remove("open");
  $("sidebarScrim").classList.remove("open");
}

async function runAction(action) {
  try {
    if (action === "poll") {
      const result = await api("/jobs/gmail-poll", { method: "POST" });
      state.commandResult = "Checked mail. Processed " + result.processed + ", skipped " + result.skippedDuplicates;
      toast(state.commandResult);
    } else if (action === "productivity") {
      const result = await api("/productivity/run", { method: "POST" });
      state.commandResult = JSON.stringify(result);
      toast("Productivity cycle finished");
    } else if (action === "briefing") {
      await api("/briefing/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "morning", force: true }) });
      toast("Briefing generated");
    } else if (action === "evening") {
      await api("/briefing/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "evening", force: true }) });
      toast("Evening recap generated");
    } else if (action === "summary") {
      await api("/summary", { method: "POST" });
      toast("Daily summary updated");
    } else if (action === "followup-scan") {
      const result = await api("/followups/scan", { method: "POST" });
      toast("Follow-up scan: " + result.created + " new, " + result.replied + " replied");
    } else if (action === "hunt-scan") {
      const result = await api("/job-hunter/scan", { method: "POST" });
      toast("Hunt finished: " + result.created + " new jobs");
    } else if (action === "tracker-sync") {
      const result = await api("/job-tracker/sync", { method: "POST" });
      toast("Tracker sync: " + result.imported + " imported, " + result.suggestions + " suggestions, " + result.autoUpdated + " auto-updated");
    } else if (action === "calendar-sync") {
      const result = await api("/calendar/sync", { method: "POST" });
      toast("Synced " + result.count + " calendar events");
    } else if (action === "pause") {
      await api("/pause", { method: "POST" });
      toast("Automatic work paused");
    } else if (action === "resume") {
      await api("/resume", { method: "POST" });
      toast("Automatic work resumed");
    } else if (action === "stop") {
      if (!confirm("Stop the service? Restart from http://127.0.0.1:8786.")) return;
      try { await api("/stop", { method: "POST" }); } catch (error) {}
      toast("Service stopped");
    } else if (action === "create-task") {
      await createTask();
    } else if (action === "create-event") {
      await api("/calendar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: $("eventTitle").value, startsAt: $("eventStart").value }) });
      toast("Event added");
    } else if (action === "save-profile") {
      await api("/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        fullName: $("profileName").value,
        email: $("profileEmail").value,
        phone: $("profilePhone").value,
        skills: $("profileSkills").value.split(",").map((item) => item.trim()).filter(Boolean),
        resumeText: $("profileResume").value
      }) });
      toast("Profile saved");
    } else if (action === "save-followup-settings") {
      await api("/followups/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        firstDays: Number($("followupFirstDays").value),
        secondDays: Number($("followupSecondDays").value),
        finalDays: Number($("followupFinalDays").value),
        dayMode: $("followupDayMode").value,
        lookbackDays: Number($("followupLookbackDays").value)
      }) });
      toast("Follow-up intervals saved");
    } else if (action === "save-growth-settings") {
      await api("/growth/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        dsaDifficulty: $("growthDsaDifficulty").value,
        systemDesignDifficulty: $("growthSdDifficulty").value
      }) });
      toast("Growth difficulty saved");
    } else if (action === "save-followup-draft") {
      if (!state.selectedFollowup) throw new Error("View a drafted follow-up first");
      await api("/followups/" + state.selectedFollowup + "/draft", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject: $("followupDraftSubject").value, body: $("followupDraftBody").value }) });
      toast("Follow-up draft updated. Approval is still required before send.");
    } else if (action === "run-command") {
      await runCommand($("commandInput").value);
      return;
    } else if (action === "new-job") {
      state.selectedJob = null;
      state.jobDetail = null;
      state.jobFormOpen = true;
    } else if (action === "save-job") {
      const payload = {
        title: $("trackerTitle").value,
        company: $("trackerCompany").value || null,
        url: $("trackerUrl").value || null,
        location: $("trackerLocation").value || null,
        deadlineAt: $("trackerDeadline").value || null,
        recruiterName: $("trackerRecruiter").value || null,
        recruiterEmail: $("trackerRecruiterEmail").value || null,
        priority: $("trackerPriority").value,
        notes: $("trackerNotes").value || null
      };
      if (!payload.title) throw new Error("Job title is required");
      if (state.selectedJob) {
        await api("/job-tracker/" + state.selectedJob, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      } else {
        const created = await api("/job-tracker", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        state.selectedJob = created.job.id;
      }
      state.jobFormOpen = false;
      toast("Application saved");
    } else if (action === "job-status") {
      if (!state.selectedJob) throw new Error("Select a job first");
      await api("/job-tracker/" + state.selectedJob + "/status", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: $("trackerStatus").value }) });
      toast("Status updated");
    } else if (action === "job-note") {
      if (!state.selectedJob) throw new Error("Select a job first");
      await api("/job-tracker/" + state.selectedJob + "/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note: $("trackerNotes").value }) });
      toast("Note added");
    } else if (action === "job-followup") {
      if (!state.selectedJob) throw new Error("Select a job first");
      const result = await api("/job-tracker/" + state.selectedJob + "/followup-draft", { method: "POST" });
      toast("Follow-up draft saved. Open Approvals to review why send is blocked.");
    } else if (action === "job-delete") {
      if (!state.selectedJob) throw new Error("Select a job first");
      if (!confirm("Delete this application?")) return;
      await api("/job-tracker/" + state.selectedJob, { method: "DELETE" });
      state.selectedJob = null;
      state.jobDetail = null;
      state.jobFormOpen = false;
      toast("Application deleted");
    }
    await refresh();
  } catch (error) {
    toast(error.message);
  }
}

async function runCommand(input) {
  if (!input.trim()) return;
  state.commandInput = input.trim();
  state.commandPhase = "planning";
  state.commandError = "";
  state.commandResult = "Working on your request...";
  renderPage();
  try {
    const planned = await api("/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: state.commandInput }) });
    state.commandPlan = planned.plan || null;
    state.commandPhase = "planned";
    if (planned.requiresConfirmation) {
      state.commandPhase = "awaiting";
      state.commandResult = planned.message || "Confirmation required.";
      renderPage();
      if (!confirm(planned.message || "Confirm this command?")) {
        state.commandPhase = "done";
        state.commandResult = "Command was not confirmed, so it was not executed.";
        renderPage();
        return;
      }
      state.commandPhase = "executing";
      renderPage();
      const confirmed = await api("/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ commandId: planned.commandId, confirm: true }) });
      state.commandPhase = "done";
      state.commandResult = confirmed.message || "Done.";
    } else {
      state.commandPhase = "executing";
      renderPage();
      state.commandPhase = planned.status === "unknown" || planned.status === "failed" ? "error" : "done";
      state.commandResult = planned.message || "No answer came back.";
      if (state.commandPhase === "error") state.commandError = "";
    }
    await refresh();
  } catch (error) {
    state.commandPhase = "error";
    state.commandError = error.message;
    state.commandResult = error.message;
    renderPage();
    toast(error.message);
  }
}

function paletteItems(query) {
  const q = query.toLowerCase();
  const items = PAGES.map(([id, label]) => ({ label: "Go to " + label, run: () => go(id) }));
  items.push({ label: "Check inbox", run: () => runAction("poll") });
  items.push({ label: "Generate briefing", run: () => runAction("briefing") });
  items.push({ label: "Create task", run: () => go("tasks") });
  WORKFLOWS.forEach((node) => items.push({ label: "Workflow: " + node.title, run: () => { state.workflowSelected = node.id; go("workflows"); } }));
  reminders().forEach((item) => items.push({ label: "Task: " + item.title, run: () => { state.selectedTask = item.id; go("tasks"); openTask(item.id); } }));
  emails().forEach((email) => items.push({ label: "Email: " + email.subject, run: () => { state.selectedEmail = email.gmailId; go("email"); } }));
  trackerJobs().forEach((job) => items.push({ label: "Job: " + job.title, run: () => { state.selectedJob = job.id; go("jobs"); } }));
  ((state.data.commands && state.data.commands.commands) || []).forEach((item) => items.push({
    label: "Command: " + (item.userInput || item.intent || "History"),
    run: () => { state.commandInput = item.userInput || ""; state.commandResult = item.reply || item.resultSummary || item.status; state.commandPhase = "done"; go("assistant"); }
  }));
  return items.filter((item) => !q || item.label.toLowerCase().includes(q)).slice(0, 14);
}

function renderPalette() {
  const items = paletteItems($("paletteInput").value);
  $("paletteList").innerHTML = items.map((item, index) => `<button class="palette-item" data-palette="${index}">${esc(item.label)}</button>`).join("") || empty("No matches");
  $("paletteList")._items = items;
}

function openPalette() {
  $("paletteOverlay").hidden = false;
  $("paletteOverlay").classList.add("open");
  $("paletteInput").value = "";
  renderPalette();
  $("paletteInput").focus();
}

function closePalette() {
  $("paletteOverlay").classList.remove("open");
  $("paletteOverlay").hidden = true;
}

function openDrawer(html) {
  $("drawer").innerHTML = html;
  $("drawer").classList.add("open");
}

function openTask(id) {
  const item = reminders().find((row) => row.id === id);
  if (!item) return;
  state.selectedTask = id;
  openDrawer(`<h2>${esc(item.title)}</h2><p class="muted">${esc(item.status)} · ${esc(when(item.dueAt))}</p><p>${esc(item.notes || "No notes stored.")}</p>${item.relatedId ? `<p class="muted">Related record: ${esc(item.relatedId)}</p>` : ""}<div class="row">${item.status === "pending" ? `<button class="btn" data-done="${esc(item.id)}">Mark done</button>` : ""}<button class="btn danger" data-delete-task="${esc(item.id)}">Delete</button></div>`);
}

function bindCanvas() {
  const wrap = $("canvasWrap");
  if (!wrap) return;
  let mode = null;
  let start = null;
  wrap.onmousedown = (event) => {
    const node = event.target.closest("[data-drag-node]");
    if (node) {
      mode = "node";
      start = { id: node.dataset.dragNode, x: event.clientX, y: event.clientY, pos: { ...workflowPos(WORKFLOWS.find((item) => item.id === node.dataset.dragNode)) } };
    } else {
      mode = "pan";
      wrap.classList.add("panning");
      start = { x: event.clientX, y: event.clientY, canvas: { ...state.canvas } };
    }
  };
  window.onmousemove = (event) => {
    if (!mode || !start) return;
    if (mode === "pan") {
      state.canvas.x = start.canvas.x + (event.clientX - start.x);
      state.canvas.y = start.canvas.y + (event.clientY - start.y);
      const canvas = $("workflowCanvas");
      if (canvas) canvas.style.transform = `translate(${state.canvas.x}px, ${state.canvas.y}px) scale(${state.canvas.scale})`;
    } else {
      state.nodePos[start.id] = {
        x: start.pos.x + (event.clientX - start.x) / state.canvas.scale,
        y: start.pos.y + (event.clientY - start.y) / state.canvas.scale
      };
      const node = document.querySelector(`[data-drag-node="${start.id}"]`);
      if (node) {
        node.style.left = state.nodePos[start.id].x + "px";
        node.style.top = state.nodePos[start.id].y + "px";
      }
    }
  };
  window.onmouseup = () => {
    if (mode === "node") renderPage();
    mode = null;
    start = null;
    wrap.classList.remove("panning");
  };
  wrap.onwheel = (event) => {
    event.preventDefault();
    state.canvas.scale = Math.min(1.6, Math.max(0.6, state.canvas.scale + (event.deltaY > 0 ? -0.08 : 0.08)));
    renderPage();
  };
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-nav],[data-action],[data-email],[data-email-filter],[data-followup-filter],[data-followup-view],[data-followup-draft],[data-followup-snooze],[data-followup-dismiss],[data-tracker-open],[data-hunt-track],[data-hunt-apply],[data-job-view],[data-job-filter],[data-job-status],[data-job-suggest],[data-task-view],[data-task-when],[data-cal-view],[data-done],[data-delete-task],[data-approve],[data-reject],[data-cover],[data-resume],[data-apply],[data-event],[data-approval],[data-note],[data-command],[data-workflow],[data-canvas],[data-palette],[data-example],[data-draft],[data-task],[data-cal-event],[data-analytics-range],[data-growth-complete],[data-growth-notes],#paletteBtn,#themeBtn,#collapseBtn,#mobileNavBtn,#notifyBtn,#sidebarScrim");
  if (!target) {
    if (event.target.id === "paletteOverlay") closePalette();
    if (!$("drawer").contains(event.target) && event.target.id !== "notifyBtn") $("drawer").classList.remove("open");
    return;
  }
  if (target.dataset.nav) {
    if (target.dataset.email) state.selectedEmail = target.dataset.email;
    go(target.dataset.nav);
    closeMobileNav();
    return;
  }
  if (target.dataset.action) { await runAction(target.dataset.action); return; }
  if (target.dataset.email) { state.selectedEmail = target.dataset.email; renderPage(); return; }
  if (target.dataset.draft) { state.selectedDraft = target.dataset.draft; renderPage(); return; }
  if (target.dataset.emailFilter) { state.emailFilter = target.dataset.emailFilter; renderPage(); return; }
  if (target.dataset.followupFilter) { state.followupFilter = target.dataset.followupFilter; renderPage(); return; }
    if (target.dataset.jobView) { state.jobView = target.dataset.jobView; renderPage(); return; }
    if (target.dataset.jobFilter) { state.jobFilter = target.dataset.jobFilter; renderPage(); return; }
  if (target.dataset.taskView) { state.taskView = target.dataset.taskView; renderPage(); return; }
  if (target.dataset.taskWhen) {
    state.taskWhen = target.dataset.taskWhen;
    state.taskError = "";
    if (state.taskWhen === "custom" && !state.taskDate) state.taskDate = addIstDays(istYmd(), 1);
    renderPage();
    if ($("taskTitle")) $("taskTitle").focus();
    return;
  }
  if (target.dataset.calView) { state.calView = target.dataset.calView; renderPage(); return; }
  if (target.dataset.analyticsRange) { state.analyticsRange = target.dataset.analyticsRange; renderPage(); return; }
  if (target.dataset.workflow) { state.workflowSelected = target.dataset.workflow; renderPage(); return; }
  if (target.dataset.example) { go("assistant"); runCommand(target.dataset.example); return; }
  if (target.dataset.command) {
    const item = ((state.data.commands && state.data.commands.commands) || []).find((row) => row.id === target.dataset.command);
    if (item) {
      state.commandInput = item.userInput || "";
      state.commandResult = item.reply || item.resultSummary || item.status;
      state.commandPhase = item.status === "unknown" || item.status === "failed" ? "error" : "done";
      state.commandError = "";
      go("assistant");
      renderPage();
    }
    return;
  }
  if (target.dataset.task) { openTask(target.dataset.task); return; }
  if (target.dataset.canvas) {
    if (target.dataset.canvas === "in") state.canvas.scale = Math.min(1.6, state.canvas.scale + 0.1);
    if (target.dataset.canvas === "out") state.canvas.scale = Math.max(0.6, state.canvas.scale - 0.1);
    if (target.dataset.canvas === "reset") { state.canvas = { x: 24, y: 24, scale: 1 }; state.nodePos = {}; }
    renderPage();
    return;
  }
  if (target.id === "paletteBtn") { openPalette(); return; }
  if (target.id === "themeBtn") { document.documentElement.dataset.theme = document.documentElement.dataset.theme === "light" ? "dark" : "light"; persist(); return; }
  if (target.id === "collapseBtn") { $("app").classList.toggle("collapsed"); persist(); return; }
  if (target.id === "mobileNavBtn") { $("sidebar").classList.toggle("open"); $("sidebarScrim").classList.toggle("open"); return; }
  if (target.id === "sidebarScrim") { closeMobileNav(); return; }
  if (target.id === "notifyBtn") {
    const approvals = (state.data.approvals && state.data.approvals.approvals) || [];
    const due = followups().filter((item) => ["DETECTED", "DRAFTED"].includes(item.status));
    const notes = recentNotifications().slice(0, 12);
    openDrawer(`<h2>What needs you</h2>
      <p class="muted">${approvals.length} waiting for your OK · ${due.length} follow-up${due.length === 1 ? "" : "s"} · ${failedEvents().length} problem${failedEvents().length === 1 ? "" : "s"}</p>
      ${approvals.slice(0, 3).map((item) => `<button class="note-item" data-nav="approvals"><strong>${esc(item.title)}</strong><div class="muted">${esc(item.description || item.why || "")}</div></button>`).join("")}
      ${notes.map((item) => `<button class="note-item" data-note="${esc(item.id)}" data-nav="${notificationNav(item)}"><strong>${esc(item.title)}</strong><div>${esc(item.body)}</div><div class="muted">${esc(when(item.createdAt))}</div></button>`).join("") || `<p class="muted">No recent notifications.</p>`}
      <div class="row"><button class="btn" data-nav="approvals">Open approvals</button><button class="btn" data-nav="tasks">Open tasks</button></div>`);
    return;
  }
  if (target.dataset.palette) {
    const item = $("paletteList")._items[Number(target.dataset.palette)];
    closePalette();
    if (item) item.run();
    return;
  }
  try {
    if (target.dataset.done) { await api("/reminders/" + target.dataset.done + "/done", { method: "POST" }); $("drawer").classList.remove("open"); await refresh(); }
    if (target.dataset.deleteTask) {
      if (!confirm("Delete this task?")) return;
      await api("/reminders/" + target.dataset.deleteTask, { method: "DELETE" });
      $("drawer").classList.remove("open");
      toast("Task deleted");
      await refresh();
    }
    if (target.dataset.approve) {
      const item = ((state.data.approvals && state.data.approvals.approvals) || []).find((row) => row.id === target.dataset.approve) || {};
      const question = [item.title || "Approve this action?", item.description || "", item.why || "", item.ifApproved || "Send and submit still depend on settings."].filter(Boolean).join("\n\n");
      if (!confirm(question)) return;
      const result = await api("/approvals/" + target.dataset.approve + "/approve", { method: "POST" });
      if (result.result && result.result.sent) toast("Email sent");
      else if (result.result && result.result.submitted) toast("Application submitted");
      else toast("Approved. Nothing was sent because send/submit is still off in settings.");
      await refresh();
    }
    if (target.dataset.reject) { await api("/approvals/" + target.dataset.reject + "/reject", { method: "POST" }); toast("Rejected"); await refresh(); }
    if (target.dataset.cover) { const data = await api("/jobs/" + encodeURIComponent(target.dataset.cover) + "/cover-letter", { method: "POST" }); toast("Cover letter drafted"); await refresh(); const box = $("jobDocBox"); if (box) box.textContent = data.content; }
    if (target.dataset.resume) { const data = await api("/jobs/" + encodeURIComponent(target.dataset.resume) + "/resume", { method: "POST" }); toast("Resume draft created"); await refresh(); const box = $("jobDocBox"); if (box) box.textContent = data.content; }
    if (target.dataset.apply) {
      const url = $("applyUrl") && $("applyUrl").value;
      if (!url) throw new Error("Paste an application URL first");
      const data = await api("/jobs/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, jobId: target.dataset.apply }) });
      toast("Form filled. Open Approvals to review why submit is blocked.");
      await refresh();
    }
    if (target.dataset.huntApply) {
      if (target.dataset.applyUrl) window.open(target.dataset.applyUrl, "_blank", "noopener,noreferrer");
      await api("/job-hunter/" + encodeURIComponent(target.dataset.huntApply) + "/applied", { method: "POST" });
      toast("Moved to job tracker as Applied");
      await refresh();
    }
    if (target.dataset.huntTrack) {
      const detail = await api("/job-hunter/" + encodeURIComponent(target.dataset.huntTrack) + "/track", { method: "POST" });
      state.selectedJob = target.dataset.huntTrack;
      state.jobDetail = detail;
      toast("Saved to job tracker");
      await refresh();
      go("jobs");
    }
    if (target.dataset.trackerOpen) {
      state.selectedJob = target.dataset.trackerOpen;
      state.jobFormOpen = false;
      state.jobDetail = await api("/job-tracker/" + target.dataset.trackerOpen);
      renderPage();
    }
    if (target.dataset.jobStatus) {
      if (!state.selectedJob) throw new Error("Select a job first");
      await api("/job-tracker/" + state.selectedJob + "/status", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: target.dataset.jobStatus }) });
      state.jobDetail = await api("/job-tracker/" + state.selectedJob);
      toast("Status updated to " + statusLabel(target.dataset.jobStatus));
      await refresh();
    }
    if (target.dataset.jobSuggest) {
      const action = target.dataset.suggestAction === "dismiss" ? "dismiss" : "confirm";
      await api("/job-tracker/suggestions/" + target.dataset.jobSuggest + "/" + action, { method: "POST" });
      toast(action === "confirm" ? "Tracker updated" : "Suggestion ignored");
      await refresh();
    }
    if (target.dataset.followupView) {
      state.selectedFollowup = target.dataset.followupView;
      state.followupDetail = await api("/followups/" + target.dataset.followupView);
      renderPage();
    }
    if (target.dataset.followupDraft) {
      const data = await api("/followups/" + target.dataset.followupDraft + "/draft", { method: "POST" });
      state.selectedFollowup = target.dataset.followupDraft;
      toast("Follow-up draft saved. Open Approvals to review why send is blocked.");
      await refresh();
    }
    if (target.dataset.followupSnooze) {
      await api("/followups/" + target.dataset.followupSnooze + "/snooze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ until: new Date(Date.now() + 2 * 86400000).toISOString() }) });
      toast("Follow-up snoozed for 2 days");
      await refresh();
    }
    if (target.dataset.growthComplete) {
      const notesId = target.dataset.growthComplete === "dsa" ? "growthDsaNotes" : "growthSdNotes";
      await api("/growth/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ track: target.dataset.growthComplete, notes: ($(notesId) && $(notesId).value) || "" }) });
      toast(target.dataset.growthComplete === "dsa" ? "DSA marked done" : "System design marked done");
      await refresh();
      return;
    }
    if (target.dataset.growthNotes) {
      const notesId = target.dataset.growthNotes === "dsa" ? "growthDsaNotes" : "growthSdNotes";
      await api("/growth/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ track: target.dataset.growthNotes, notes: ($(notesId) && $(notesId).value) || "" }) });
      toast("Growth notes saved");
      await refresh();
      return;
    }
    if (target.dataset.followupDismiss) {
      await api("/followups/" + target.dataset.followupDismiss + "/dismiss", { method: "POST" });
      toast("Follow-up dismissed");
      await refresh();
    }
    if (target.dataset.event) {
      const data = await api("/activity/" + target.dataset.event);
      const item = data.event;
      openDrawer(`<h2>${esc(prettyEventTitle(item.title))}</h2><p>${esc(item.description)}</p><p>${pill(item.status)} · ${esc(when(item.createdAt))}</p><button class="btn" data-nav="${eventNav(item)}">Open related page</button>`);
    }
    if (target.dataset.calEvent) {
      const item = calendarEvents().find((row) => row.id === target.dataset.calEvent);
      if (item) openDrawer(`<h2>${esc(item.title)}</h2><p class="muted">${esc(when(item.startsAt))}</p><p>${esc(item.location || "No location")}</p><p>${esc(item.notes || "No notes stored.")}</p><p class="muted">Source ${esc(item.source)}</p>`);
    }
    if (target.dataset.approval) {
      const data = await api("/approvals/" + target.dataset.approval);
      const history = await api("/approvals/" + target.dataset.approval + "/history");
      const approval = data.approval;
      openDrawer(`<h2>${esc(approval.title || approval.actionType)}</h2><p>${esc(approval.description || "")}</p><p><strong>Why is NEXUS asking?</strong> ${esc(approval.why || approval.riskExplanation || "")}</p><p class="muted"><strong>If you approve:</strong> ${esc(approval.ifApproved || "")}</p><pre class="brief-block muted">${esc((history.history || []).map((item) => item.summary).join("\n"))}</pre><div class="row"><button class="btn primary" data-approve="${esc(approval.id)}">Yes, approve</button><button class="btn danger" data-reject="${esc(approval.id)}">No, reject</button></div>`);
    }
  } catch (error) {
    toast(error.message);
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "timelineQuery") { state.timelineQuery = event.target.value; renderPage(); }
  if (event.target.id === "paletteInput") renderPalette();
  if (event.target.id === "taskQuery") { state.taskQuery = event.target.value; renderPage(); }
  if (event.target.id === "taskTitle") { state.taskDraft = event.target.value; state.taskError = ""; }
  if (event.target.id === "taskDate" || event.target.id === "taskTime") {
    if (event.target.id === "taskDate") state.taskDate = event.target.value;
    if (event.target.id === "taskTime") state.taskTime = event.target.value;
    const hint = document.querySelector(".task-due-hint");
    const due = taskDueDate();
    if (hint) hint.textContent = "Reminder: " + (Number.isNaN(due.getTime()) ? "Pick a valid date and time." : when(due.toISOString()));
  }
  if (event.target.id === "jobQuery") { state.jobQuery = event.target.value; renderPage(); }
  if (event.target.id === "globalSearch" && ["email", "jobs", "tasks", "command"].includes(state.page)) {
    if (state.page === "email") state.emailFilter = "inbox";
    renderPage();
  }
});
document.addEventListener("change", (event) => {
  if (event.target.id === "timelineCategory") { state.timelineCategory = event.target.value; renderPage(); }
  if (event.target.id === "timelineStatus") { state.timelineStatus = event.target.value; renderPage(); }
  if (event.target.id === "timelineFrom") { state.timelineFrom = event.target.value; renderPage(); }
  if (event.target.id === "timelineTo") { state.timelineTo = event.target.value; renderPage(); }
});
document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openPalette();
  }
  if (event.key === "Escape") {
    closePalette();
    $("drawer").classList.remove("open");
    closeMobileNav();
  }
  if (event.key === "Enter" && event.target.id === "commandInput") runCommand(event.target.value);
  if (event.key === "Enter" && ["taskTitle", "taskDate", "taskTime"].includes(event.target.id)) {
    event.preventDefault();
    createTask().catch((error) => {
      state.taskError = error.message;
      renderPage();
    });
  }
  if (event.key === "Enter" && event.target.id === "paletteInput") {
    const item = ($("paletteList")._items || [])[0];
    closePalette();
    if (item) item.run();
  }
  if ((event.key === "n" || event.key === "N") && state.page === "tasks" && !["INPUT", "TEXTAREA"].includes(event.target.tagName)) {
    event.preventDefault();
    if ($("taskTitle")) $("taskTitle").focus();
  }
});
window.addEventListener("hashchange", () => {
  state.page = currentPage();
  setChrome();
  renderPage();
  if (state.page === "tasks" && $("taskTitle")) $("taskTitle").focus();
});

restorePrefs();
state.page = currentPage();
setInterval(() => { $("clock").textContent = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }); }, 1000);
refresh();
setInterval(() => refresh(), 8000);
