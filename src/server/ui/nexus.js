const PAGES = [
  ["command", "Command Center", "home", "Operate"],
  ["assistant", "AI Assistant", "spark", "Operate"],
  ["timeline", "Automation Timeline", "pulse", "Operate"],
  ["workflows", "Workflows", "flow", "Operate"],
  ["tasks", "Tasks", "check", "Work"],
  ["email", "Email Intelligence", "mail", "Work"],
  ["followups", "Follow-ups", "reply", "Work"],
  ["hunt", "Job Hunt", "brief", "Work"],
  ["jobs", "Job Tracker", "brief", "Work"],
  ["calendar", "Calendar", "cal", "Work"],
  ["briefing", "Daily Briefing", "book", "Insight"],
  ["analytics", "Analytics", "chart", "Insight"],
  ["health", "Automation Health", "heart", "Insight"],
  ["approvals", "Approvals", "shield", "Control"],
  ["settings", "Settings", "gear", "Control"]
];

const WORKFLOWS = [
  { id: "gmail_poll", kind: "Trigger", group: "Triggers", title: "Gmail poll", run: "poll", x: 48, y: 72 },
  { id: "calendar_sync", kind: "Integration", group: "Integrations", title: "Calendar ICS sync", run: "calendar-sync", x: 48, y: 248 },
  { id: "productivity_cycle", kind: "Productivity", group: "Productivity actions", title: "Jobs and reminders", run: "productivity", x: 280, y: 72 },
  { id: "followup_scan", kind: "Email", group: "Email actions", title: "Follow-up scan", run: "followup-scan", x: 512, y: 72 },
  { id: "job_tracker_sync", kind: "Jobs", group: "Job actions", title: "Job tracker sync", run: "tracker-sync", x: 280, y: 248 },
  { id: "job_hunt", kind: "Jobs", group: "Job actions", title: "Latest job hunt", run: "hunt-scan", x: 512, y: 320 },
  { id: "briefing", kind: "AI", group: "AI operations", title: "Daily briefing", run: "briefing", x: 512, y: 248 }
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
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>'
};

const ACTIVITY_COPY = {
  starting: "Service is starting",
  idle: "Waiting for the next automatic mail check",
  checking_mail: "Checking Gmail",
  updating_jobs: "Updating jobs, reminders, and calendar",
  paused: "Automatic work is paused",
  stopping: "Service is stopping"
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
  jobView: "kanban",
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

function pill(status) {
  const value = String(status || "").toLowerCase();
  const tone = value.includes("fail") || value === "rejected" || value === "critical" ? "bad"
    : value.includes("pend") || value.includes("start") || value.includes("draft") || value === "high" ? "warn"
    : value.includes("succeed") || value === "done" || value === "approved" || value === "executed" ? "ok"
    : "info";
  return `<span class="pill ${tone}">${esc(status || "unknown")}</span>`;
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
  $("crumb").innerHTML = `NEXUS / <strong>${page ? page[1] : "Command Center"}</strong>`;
  const health = state.data.health || {};
  const status = state.data.status || {};
  const profile = (state.data.profile && state.data.profile.profile) || {};
  $("sysDot").className = "dot " + (status.paused ? "warn" : "ok");
  $("sysStatus").textContent = status.paused ? "Paused" : "Operational";
  $("aiDot").className = "dot " + (health.groq ? "ok" : "warn");
  $("aiStatus").textContent = health.groq ? "AI ready" : "AI usage unavailable";
  $("gmailDot").className = "dot " + (health.gmailReady ? "ok" : "bad");
  $("gmailStatus").textContent = health.gmailReady ? "Gmail online" : "Gmail offline";
  $("healthDot").className = "dot " + (status.lastError ? "bad" : status.paused ? "warn" : "ok");
  $("healthLabel").textContent = status.lastError ? "Attention" : status.paused ? "Paused" : "Healthy";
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

function renderCommand() {
  const status = state.data.status || {};
  const stats = (state.data.health && state.data.health.stats) || {};
  const briefing = state.data.briefing && state.data.briefing.morning;
  const dueFollowups = followups().filter((item) => ["DETECTED", "DRAFTED"].includes(item.status));
  const important = emails().filter((item) => item.category === "important" || item.requiresResponse).slice(0, 5);
  const upcoming = calendarEvents().slice(0, 4);
  const active = status.paused ? 0 : WORKFLOWS.length;
  return `
    <div class="page-head">
      <div class="page-kicker">Command Center</div>
      <h1>${greeting()}</h1>
      <p>${esc(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }))} · ${status.paused ? "Automation is paused" : "System operational"} · ${esc(activityCopy(status))}</p>
    </div>
    <div class="metric-rail">
      ${metric("Active automations", active, status.paused ? "Paused" : "Registered workflows")}
      ${metric("Tasks pending", pendingTasks().length, "From reminders")}
      ${metric("Emails processed", stats.processedEmails ?? 0, "Stored mailbox records")}
      ${metric("Pending approvals", stats.pendingApprovals ?? 0, "Gated actions")}
      ${metric("Upcoming reminders", stats.reminders ?? pendingTasks().length, "Pending reminders")}
      ${metric("Failed executions", failedEvents().length, "Latest activity page")}
    </div>
    <div class="quick">
      <button class="btn" data-nav="assistant">Ask NEXUS</button>
      <button class="btn" data-nav="tasks">Create task</button>
      <button class="btn" data-action="productivity">Run workflow</button>
      <button class="btn" data-action="poll">Check inbox</button>
      <button class="btn" data-nav="hunt">Latest jobs</button>
      <button class="btn primary" data-action="briefing">Generate briefing</button>
    </div>
    <div class="layout-2">
      <section class="panel">
        <h2>Activity stream</h2>
        <div class="feed">${events().slice(0, 10).map((item) => `
          <button class="feed-item" data-event="${esc(item.id)}">
            <span class="dot ${item.status === "failed" ? "bad" : item.status === "started" ? "warn" : "ok"}"></span>
            <div><strong>${esc(item.title)}</strong><div class="muted">${esc(item.description)}</div></div>
            <div>${pill(item.status)}<div class="muted">${esc(when(item.createdAt))}</div></div>
          </button>`).join("") || empty("No automation events recorded yet.")}</div>
      </section>
      <section class="panel">
        <h2>Intelligence</h2>
        <div class="stack">
          <button class="intel-item" data-nav="briefing"><span></span><div><strong>Today's briefing</strong><div class="muted">${esc(briefing && briefing.content ? briefing.content.slice(0, 220) : "No morning briefing stored yet.")}</div></div></button>
          <button class="intel-item" data-nav="tasks"><span></span><div><strong>Important tasks</strong><div class="muted">${pendingTasks().slice(0, 3).map((item) => esc(item.title)).join(" · ") || "No pending tasks."}</div></div></button>
          <button class="intel-item" data-nav="calendar"><span></span><div><strong>Upcoming calendar</strong><div class="muted">${upcoming[0] ? esc(upcoming[0].title + " · " + when(upcoming[0].startsAt)) : "No upcoming events."}</div></div></button>
          <button class="intel-item" data-nav="followups"><span></span><div><strong>Follow-ups</strong><div class="muted">${dueFollowups.length ? dueFollowups.length + " waiting" : "None waiting"}</div></div></button>
          <div><strong>Important mail</strong>${important.map((email) => `<button class="list-item" data-email="${esc(email.gmailId)}" data-nav="email"><div>${esc(email.subject)}</div><div class="muted">${esc(email.sender)}</div></button>`).join("") || '<div class="muted">No important emails in the latest inbox slice.</div>'}</div>
        </div>
      </section>
    </div>`;
}

function commandSteps() {
  const phase = state.commandPhase;
  const items = [
    ["planning", "Understanding request"],
    ["planned", "Planning actions"],
    ["awaiting", "Awaiting approval if necessary"],
    ["executing", "Executing"],
    ["done", "Showing results"]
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
    <div class="page-head"><div class="page-kicker">AI Assistant</div><h1>Ask NEXUS</h1><p>Ask in plain language. NEXUS will answer from your stored mail, tasks, jobs, and approvals. Nothing is sent or submitted without approval.</p></div>
    <section class="command-hero">
      <div class="muted">Type a command and press Enter</div>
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
    <div class="page-head"><div class="page-kicker">Operations</div><h1>Automation Timeline</h1><p>Structured events from the local activity store. Open a row for execution metadata.</p></div>
    <div class="row">
      <input class="field" id="timelineQuery" value="${esc(state.timelineQuery)}" placeholder="Search events" />
      <input class="field" id="timelineFrom" type="date" value="${esc(state.timelineFrom)}" />
      <input class="field" id="timelineTo" type="date" value="${esc(state.timelineTo)}" />
      <select id="timelineCategory"><option value="all">All categories</option>${["gmail", "jobs", "productivity", "approvals", "system"].map((item) => `<option value="${item}" ${state.timelineCategory === item ? "selected" : ""}>${item}</option>`).join("")}</select>
      <select id="timelineStatus"><option value="all">All statuses</option>${["started", "succeeded", "failed", "skipped"].map((item) => `<option value="${item}" ${state.timelineStatus === item ? "selected" : ""}>${item}</option>`).join("")}</select>
    </div>
    <section class="panel table-wrap">
      <table><thead><tr><th>Event</th><th>Category</th><th>Status</th><th>When</th></tr></thead><tbody>
        ${items.map((item) => `<tr data-event="${esc(item.id)}" style="cursor:pointer"><td><strong>${esc(item.title)}</strong><div class="muted">${esc(item.description)}</div></td><td>${esc(item.category)}</td><td>${pill(item.status)}</td><td>${esc(when(item.createdAt))}</td></tr>`).join("") || `<tr><td colspan="4">${empty("No events match these filters.")}</td></tr>`}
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
    <div class="page-head"><div class="page-kicker">Workflows</div><h1>Registered automations</h1><p>This canvas shows the automations that actually run in NEXUS. There is no separate visual programming runtime, so the graph is a live map of registered handlers.</p></div>
    <div class="layout-3">
      <section class="panel">
        <h2>Node library</h2>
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
        <h2>Node configuration</h2>
        <p><strong>${esc(selected.title)}</strong></p>
        <p class="muted">Runs through the existing backend handler for ${esc(selected.id)}.</p>
        <button class="btn primary" data-action="${selected.run}">Run this workflow</button>
        <h2 style="margin-top:18px">Execution console</h2>
        <pre class="brief-block muted">${esc(state.commandResult || "No workflow run in this session.")}</pre>
      </section>
    </div>`;
}

function taskItems() {
  const q = (state.taskQuery || ($("globalSearch") && $("globalSearch").value) || "").toLowerCase();
  return reminders().filter((item) => !q || `${item.title} ${item.notes || ""}`.toLowerCase().includes(q));
}

function renderTasks() {
  const items = taskItems();
  const pending = items.filter((item) => item.status === "pending");
  const done = items.filter((item) => item.status !== "pending");
  return `
    <div class="page-head"><div class="page-kicker">Tasks</div><h1>Task manager</h1><p>Reminders are the task records stored by NEXUS. Create a task to schedule a local notification. Press N to focus the create field.</p></div>
    <div class="row">
      <button class="btn ${state.taskView === "list" ? "primary" : ""}" data-task-view="list">List</button>
      <button class="btn ${state.taskView === "kanban" ? "primary" : ""}" data-task-view="kanban">Kanban</button>
      <input class="field" id="taskQuery" value="${esc(state.taskQuery)}" placeholder="Filter tasks" />
    </div>
    <section class="panel">
      <div class="row">
        <input class="field" id="taskTitle" placeholder="Follow up with recruiter" />
        <input class="field" id="taskDue" type="datetime-local" />
        <button class="btn primary" data-action="create-task">Create task</button>
      </div>
    </section>
    ${state.taskView === "kanban" ? `<div class="kanban">
      <div class="kanban-col"><h3>PENDING</h3>${pending.map((item) => `<button class="btn kanban-card" data-task="${esc(item.id)}">${esc(item.title)}<div class="muted">${esc(when(item.dueAt))}</div></button>`).join("") || empty("None")}</div>
      <div class="kanban-col"><h3>DONE</h3>${done.map((item) => `<button class="btn kanban-card" data-task="${esc(item.id)}">${esc(item.title)}</button>`).join("") || empty("None")}</div>
    </div>` : `<section class="panel table-wrap"><table><thead><tr><th>Task</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${items.map((item) => `<tr><td><button class="btn ghost" data-task="${esc(item.id)}">${esc(item.title)}</button><div class="muted">${esc(item.notes || "")}</div></td><td>${esc(when(item.dueAt))}</td><td>${pill(item.status)}</td><td>${item.status === "pending" ? `<button class="btn" data-done="${esc(item.id)}">Done</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="4">${empty("No tasks yet.")}</td></tr>`}
    </tbody></table></section>`}`;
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
    <div class="page-head"><div class="page-kicker">Email Intelligence</div><h1>Inbox intelligence</h1><p>Inbox records show classification and summaries. Full message bodies stay off this screen.</p></div>
    <div class="row">
      ${[["inbox", "Inbox"], ["processed", "Processed"], ["classified", "Classifications"], ["important", "Important"], ["drafts", "Drafts"], ["followups", "Follow-ups"]].map(([id, label]) => `<button class="btn ${state.emailFilter === id ? "primary" : ""}" data-email-filter="${id}">${label}</button>`).join("")}
    </div>
    ${state.emailFilter === "classified" ? `<section class="panel"><h2>AI classifications in the latest inbox slice</h2><div class="row">${Object.entries(counts).map(([key, value]) => `<span class="pill info">${esc(key)} ${value}</span>`).join("") || empty("No classifications yet.")}</div></section>` : ""}
    ${state.emailFilter === "followups" ? `<section class="panel"><p>Follow-up work lives on the Follow-ups page.</p><button class="btn" data-nav="followups">Open Follow-ups</button></section>` : ""}
    ${state.emailFilter === "drafts" ? `<div class="split">
      <div class="list-pane">${drafts().map((draft) => `<button class="list-item ${String(state.selectedDraft) === String(draft.id) ? "active" : ""}" data-draft="${esc(draft.id)}"><strong>${esc(draft.subject)}</strong><div class="muted">${esc(draft.to_address)} · ${esc(draft.status)}</div></button>`).join("") || empty("No drafts.")}</div>
      <div class="detail-pane">${selectedDraft ? `
        <div class="pill warn">${esc(selectedDraft.status)}</div>
        <h2 style="margin:10px 0 4px;text-transform:none;letter-spacing:0;color:var(--text);font-size:20px">${esc(selectedDraft.subject)}</h2>
        <div class="muted">${esc(selectedDraft.to_address)}</div>
        <p class="muted">Reply draft editor. Sending still requires approval.</p>
        <textarea id="draftBody" rows="10" readonly>${esc(selectedDraft.body || "")}</textarea>
        <p class="muted">This build exposes draft content for review. There is no draft-edit API on /drafts, so edits stay in the Approvals flow after a follow-up or job draft is created.</p>
      ` : empty("Select a draft.")}</div>
    </div>` : state.emailFilter === "followups" ? "" : `
    <div class="split">
      <div class="list-pane">${inbox.map((email) => `<button class="list-item ${selected && selected.gmailId === email.gmailId ? "active" : ""}" data-email="${esc(email.gmailId)}"><strong>${esc(email.subject)}</strong><div class="muted">${esc(email.sender)}</div></button>`).join("") || empty("No emails in this view.")}</div>
      <div class="detail-pane">${selected ? `
        ${pill(selected.category || "unclassified")}
        <h2 style="margin:10px 0 4px;text-transform:none;letter-spacing:0;color:var(--text);font-size:20px">${esc(selected.subject)}</h2>
        <div class="muted">${esc(selected.sender)} · ${esc(when(selected.receivedAt))}</div>
        <h2 style="margin-top:16px">AI summary</h2>
        <p>${esc(selected.summary || "No AI summary stored.")}</p>
        <h2>Snippet</h2>
        <p class="muted">${esc(selected.snippet || "Snippet not stored.")}</p>
        <div class="muted">Suggested action: ${selected.requiresResponse ? "Review stored drafts and Approvals before any send." : "No reply required."}</div>
        <p class="muted">Original mailbox bodies are not returned by GET /emails.</p>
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
    <div class="page-head"><div class="page-kicker">Follow-ups</div><h1>Follow-ups</h1><p>Unanswered sent mail. Drafts still require approval before send.</p></div>
    <div class="row">
      <button class="btn" data-action="followup-scan">Scan sent mail</button>
      ${["all", "due", "upcoming", "snoozed", "drafted"].map((id) => `<button class="btn ${state.followupFilter === id ? "primary" : ""}" data-followup-filter="${id}">${id}</button>`).join("")}
    </div>
    <section class="panel row">
      <input class="field" id="followupFirstDays" type="number" value="${esc(settings.firstDays || 2)}" />
      <input class="field" id="followupSecondDays" type="number" value="${esc(settings.secondDays || 4)}" />
      <input class="field" id="followupFinalDays" type="number" value="${esc(settings.finalDays || 7)}" />
      <select id="followupDayMode"><option value="calendar">Calendar days</option><option value="business" ${settings.dayMode === "business" ? "selected" : ""}>Business days</option></select>
      <input class="field" id="followupLookbackDays" type="number" value="${esc(settings.lookbackDays || 90)}" />
      <button class="btn" data-action="save-followup-settings">Save intervals</button>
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
      <pre class="brief-block muted" id="followupOriginal">${esc(detail && detail.original ? [detail.original.subject, detail.original.toAddress, detail.original.snippet].filter(Boolean).join("\n") : "Select View to inspect the original sent-mail snippet.")}</pre>
      <input class="field" id="followupDraftSubject" placeholder="Draft subject" value="${esc(detail && detail.draft ? detail.draft.subject || "" : "")}" />
      <textarea id="followupDraftBody" rows="6" placeholder="Generated follow-up draft">${esc(detail && detail.draft ? detail.draft.body || "" : "")}</textarea>
      <button class="btn" data-action="save-followup-draft">Save draft edits</button>
    </section>`;
}

function jobItems() {
  const q = (state.jobQuery || ($("globalSearch") && $("globalSearch").value) || "").toLowerCase();
  return trackerJobs().filter((job) => !q || `${job.title} ${job.company || ""} ${job.notes || ""}`.toLowerCase().includes(q));
}

function huntJobs() { return (state.data.hunt && state.data.hunt.jobs) || []; }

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
    <div class="page-head"><div class="page-kicker">Job Hunt</div><h1>Latest jobs for you</h1><p>NEXUS checks your job alerts and public boards every ${esc(hunt.intervalMinutes || 5)} minutes. Only recent posts from the last ${esc(hunt.maxAgeHours || 48)} hours stay here. You apply yourself.</p></div>
    <div class="metric-rail">
      ${metric("Ready to review", jobs.length)}
      ${metric("Last hunt", hunt.lastRunAt ? when(hunt.lastRunAt) : "Not yet")}
      ${metric("Check every", (hunt.intervalMinutes || 5) + " min")}
    </div>
    <div class="row">
      <button class="btn primary" data-action="hunt-scan">Hunt now</button>
      <button class="btn" data-nav="jobs">Open tracker</button>
    </div>
    <section class="panel">
      ${jobs.map((job) => `<div class="hunt-item"><span class="hunt-score">${esc(job.score ?? 0)}%</span><div>
        <strong>${esc(job.title)}</strong>
        <div class="muted">${esc(job.company || "")}${job.location ? " · " + esc(job.location) : ""} · ${esc(ageLabel(job.ageMinutes, job.source))} · ${esc(job.source || "job")}</div>
        <div class="row">
          ${job.applyUrl ? `<a class="btn primary" href="${esc(job.applyUrl)}" target="_blank" rel="noopener noreferrer">Apply</a>` : `<span class="muted">No apply link</span>`}
          <button class="btn" data-hunt-track="${esc(job.id)}">Save / track</button>
        </div>
      </div></div>`).join("") || empty("No fresh jobs yet. Click Hunt now.")}
    </section>
    <p class="muted">Public listings credit Remotive, Jobicy, and RemoteOK and link back to the original post.</p>`;
}

function renderJobs() {
  const tracker = state.data.tracker || { jobs: [], stats: {}, statuses: [], suggestions: [] };
  const analytics = (state.data.trackerAnalytics && state.data.trackerAnalytics.analytics) || {};
  const scored = (state.data.jobs && state.data.jobs.jobs) || [];
  const statuses = tracker.statuses || ["SAVED", "PREPARING", "APPLIED", "ASSESSMENT", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN", "GHOSTED"];
  const jobs = jobItems();
  const selected = jobs.find((job) => job.id === state.selectedJob) || (state.jobDetail && state.jobDetail.job) || null;
  const interviews = calendarEvents().filter((event) => /interview|assessment/i.test(event.title));
  const deadlines = jobs.filter((job) => job.deadlineAt);
  return `
    <div class="page-head"><div class="page-kicker">Recruiting</div><h1>Job Tracker CRM</h1><p>Applications come from stored job records. Submit remains approval-gated.</p></div>
    <div class="metric-rail">
      ${metric("Total", tracker.stats.total || jobs.length)}
      ${metric("In progress", tracker.stats.inProgress || 0)}
      ${metric("Interviews", tracker.stats.interviews || 0)}
      ${metric("Offers", tracker.stats.offers || 0)}
      ${metric("Rejections", tracker.stats.rejections || 0)}
      ${metric("Deadlines", tracker.stats.upcomingDeadlines || 0)}
    </div>
    <div class="muted">Application-to-interview: ${analytics.missing && analytics.missing.applicationToInterview ? "n/a" : analytics.applicationToInterview} · Response rate: ${analytics.missing && analytics.missing.responseRate ? "n/a" : analytics.responseRate}</div>
    <div class="row">
      <button class="btn" data-action="tracker-sync">Sync Gmail</button>
      <button class="btn ${state.jobView === "kanban" ? "primary" : ""}" data-job-view="kanban">Kanban</button>
      <button class="btn ${state.jobView === "table" ? "primary" : ""}" data-job-view="table">Table</button>
      <button class="btn" data-action="new-job">New application</button>
      <input class="field" id="jobQuery" value="${esc(state.jobQuery)}" placeholder="Search company, role, notes" />
    </div>
    ${state.jobView === "kanban" ? `<div class="kanban">${statuses.map((status) => `<div class="kanban-col"><h3>${status}</h3>${jobs.filter((job) => job.status === status).map((job) => `<button class="btn kanban-card" data-tracker-open="${esc(job.id)}">${esc(job.title)}<div class="muted">${esc(job.company || "")} · ${esc(job.priority || "")}</div></button>`).join("") || '<div class="muted">None</div>'}</div>`).join("")}</div>` : `<section class="panel table-wrap"><table><thead><tr><th>Role</th><th>Company</th><th>Status</th><th>Priority</th><th>Deadline</th></tr></thead><tbody>${jobs.map((job) => `<tr><td><button class="btn ghost" data-tracker-open="${esc(job.id)}">${esc(job.title)}</button></td><td>${esc(job.company || "")}</td><td>${pill(job.status)}</td><td>${esc(job.priority || "")}</td><td>${esc(job.deadlineAt ? when(job.deadlineAt) : "—")}</td></tr>`).join("") || `<tr><td colspan="5">${empty("No applications yet.")}</td></tr>`}</tbody></table></section>`}
    <div class="layout-2">
      <section class="panel stack">
        <input class="field" id="trackerTitle" placeholder="Job title" value="${esc(selected ? selected.title : "")}" />
        <input class="field" id="trackerCompany" placeholder="Company" value="${esc(selected ? selected.company || "" : "")}" />
        <input class="field" id="trackerUrl" placeholder="Job URL" value="${esc(selected ? selected.url || "" : "")}" />
        <input class="field" id="trackerLocation" placeholder="Location" value="${esc(selected ? selected.location || "" : "")}" />
        <input class="field" id="trackerDeadline" placeholder="Deadline ISO date, if known" value="${esc(selected ? selected.deadlineAt || "" : "")}" />
        <input class="field" id="trackerRecruiter" placeholder="Recruiter name" value="${esc(selected ? selected.recruiterName || "" : "")}" />
        <input class="field" id="trackerRecruiterEmail" placeholder="Recruiter email" value="${esc(selected ? selected.recruiterEmail || "" : "")}" />
        <input class="field" id="applyUrl" placeholder="Application form URL" />
        <select id="trackerPriority">${["high", "medium", "low"].map((item) => `<option ${selected && selected.priority === item ? "selected" : ""}>${item}</option>`).join("")}</select>
        <select id="trackerStatus">${statuses.map((status) => `<option ${selected && selected.status === status ? "selected" : ""}>${status}</option>`).join("")}</select>
        <textarea id="trackerNotes" placeholder="Notes">${esc(selected ? selected.notes || "" : "")}</textarea>
        <div class="row">
          <button class="btn primary" data-action="save-job">Save application</button>
          <button class="btn" data-action="job-status">Update status</button>
          <button class="btn" data-action="job-note">Add note</button>
          <button class="btn" data-action="job-followup">Follow-up draft</button>
          <button class="btn danger" data-action="job-delete">Delete</button>
        </div>
      </section>
      <section class="panel">
        <h2>Match scores</h2>
        ${scored.map((job) => `<div class="feed-item"><span>${esc(job.score ?? 0)}%</span><div><strong>${esc(job.title)}</strong><div class="row">
          <button class="btn" data-cover="${esc(job.id)}">Cover letter</button>
          <button class="btn" data-resume="${esc(job.id)}">Resume draft</button>
          <button class="btn" data-apply="${esc(job.id)}">Fill form</button>
        </div></div></div>`).join("") || empty("No scored jobs yet.")}
        <h2>Interview calendar</h2>
        ${interviews.map((event) => `<div class="muted">${esc(event.title)} · ${esc(when(event.startsAt))}</div>`).join("") || empty("No interview events stored.")}
        <h2>Deadlines</h2>
        ${deadlines.map((job) => `<div class="muted">${esc(job.title)} · ${esc(when(job.deadlineAt))}</div>`).join("") || empty("No deadlines stored.")}
        <pre class="brief-block muted" id="jobDocBox">Cover letter and resume drafts appear here.</pre>
        <pre class="brief-block muted" id="trackerActivity">${esc((state.jobDetail && state.jobDetail.activity || []).map((item) => item.createdAt + " · " + item.title).join("\n") || "Select an application to view history.")}</pre>
        ${selected && selected.coverLetter ? `<h2>Stored cover letter</h2><pre class="brief-block muted">${esc(selected.coverLetter)}</pre>` : ""}
        ${selected && selected.resumeVersion ? `<div class="muted">Resume version: ${esc(selected.resumeVersion)}</div>` : ""}
      </section>
    </div>`;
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
    <div class="page-head"><div class="page-kicker">Calendar</div><h1>Calendar</h1><p>${state.data.calendar && state.data.calendar.icsConfigured ? "Google Calendar ICS is configured." : "Add GOOGLE_CALENDAR_ICS_URL in .env to sync Google Calendar."} The API currently returns upcoming events. There is no event-edit endpoint, so existing events can be inspected but not patched.</p></div>
    <div class="row">
      <button class="btn ${state.calView === "month" ? "primary" : ""}" data-cal-view="month">Month</button>
      <button class="btn ${state.calView === "week" ? "primary" : ""}" data-cal-view="week">Week</button>
      <button class="btn ${state.calView === "day" ? "primary" : ""}" data-cal-view="day">Day</button>
      <button class="btn" data-action="calendar-sync">Sync Google ICS</button>
    </div>
    ${state.calView === "month" ? `<div class="cal-grid">${cells.join("")}</div>` : `<section class="panel">${visible.map((event) => `<button class="feed-item" data-cal-event="${esc(event.id)}"><span></span><div><strong>${esc(event.title)}</strong><div class="muted">${esc(when(event.startsAt))}${event.location ? " · " + esc(event.location) : ""}</div></div></button>`).join("") || empty("No events in this view.")}</section>`}
    <section class="panel row">
      <input class="field" id="eventTitle" placeholder="Interview with Acme" />
      <input class="field" id="eventStart" type="datetime-local" />
      <button class="btn primary" data-action="create-event">Add event</button>
    </section>
    <section class="panel"><h2>Upcoming reminders</h2>${remindersList.map((item) => `<div>${esc(item.title)} · ${esc(when(item.dueAt))}</div>`).join("") || empty("No pending reminders.")}</section>`;
}

function refList(items) {
  return (items || []).map((item) => `<div class="muted">${esc(item.title || item)}</div>`).join("") || empty("None stored.");
}

function renderBriefing() {
  const briefing = state.data.briefing || {};
  const morning = briefing.morning;
  const structured = morning && morning.structured ? morning.structured : null;
  return `
    <div class="page-head"><div class="page-kicker">Daily Briefing</div><h1>Executive briefing</h1><p>Loaded from stored briefing history. Opening this page does not auto-generate a new briefing.</p></div>
    <div class="row">
      <button class="btn primary" data-action="briefing">Generate briefing</button>
      <button class="btn" data-action="evening">Generate evening recap</button>
      <button class="btn" data-action="summary">Generate summary</button>
    </div>
    <section class="panel"><h2>Morning</h2><pre class="brief-block">${esc(morning ? morning.content : "No morning briefing stored yet.")}</pre></section>
    ${structured ? `<div class="layout-2">
      <section class="panel"><h2>Important emails</h2>${refList(structured.email && structured.email.important)}</section>
      <section class="panel"><h2>Tasks</h2>${refList(structured.tasks && structured.tasks.today)}</section>
      <section class="panel"><h2>Upcoming events</h2>${refList(structured.calendar && structured.calendar.today)}</section>
      <section class="panel"><h2>Job updates</h2>${refList(structured.jobs && structured.jobs.newlyDiscovered)}</section>
      <section class="panel"><h2>Follow-ups</h2>${refList(structured.email && structured.email.dueFollowups)}</section>
      <section class="panel"><h2>Automation health</h2>${refList(structured.system && structured.system.failures)}</section>
    </div>` : ""}
    <section class="panel"><h2>Evening</h2><pre class="brief-block muted">${esc(briefing.evening ? briefing.evening.content : "No evening recap stored yet.")}</pre></section>
    <section class="panel"><h2>Daily summary</h2><pre class="brief-block muted">${esc((state.data.summary && state.data.summary.summary) || "No summary yet.")}</pre></section>`;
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
    <div class="page-head"><div class="page-kicker">Analytics</div><h1>Analytics</h1><p>Values are computed from the latest API payloads. Missing denominators stay n/a. Time saved appears only when a stored briefing snapshot includes the estimate.</p></div>
    <div class="row">
      ${[["7", "7 days"], ["30", "30 days"], ["all", "All loaded"]].map(([id, label]) => `<button class="btn ${state.analyticsRange === id ? "primary" : ""}" data-analytics-range="${id}">${label}</button>`).join("")}
    </div>
    <div class="metric-rail">
      ${metric("Inbox slice", slice.length, "GET /emails latest records")}
      ${metric("Succeeded events", succeeded)}
      ${metric("Failed events", failed)}
      ${metric("Success rate", succeeded + failed ? Math.round((succeeded / (succeeded + failed)) * 100) + "%" : "n/a")}
      ${metric("Applications", analytics.total ?? 0)}
      ${metric("Time saved", saved == null ? "n/a" : saved + " min", saved == null ? "No stored briefing estimate" : "From stored briefing snapshot")}
    </div>
    <section class="panel">
      <h2>Email classifications in the latest inbox slice</h2>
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
    <div class="page-head"><div class="page-kicker">Automation Health</div><h1>Operations monitor</h1><p>Live runtime and stored activity. Dedicated retry APIs are not part of this build, so recovery re-runs registered safe workflows only.</p></div>
    <div class="metric-rail">
      ${metric("System", status.paused ? "Paused" : "Running")}
      ${metric("Scheduler", status.paused ? "Paused" : "Every 15 min")}
      ${metric("Gmail", health.gmailReady ? "Online" : "Offline")}
      ${metric("AI requests today", health.groq && health.groq.dayRequests != null ? health.groq.dayRequests : "n/a")}
      ${metric("Database emails", health.stats ? health.stats.storedEmails : "n/a")}
      ${metric("Last error", status.lastError ? "Present" : "None")}
    </div>
    ${status.lastError ? `<div class="error-box">${esc(status.lastError)}</div>` : ""}
    <section class="panel"><h2>Recent failures</h2>${failed.map((item) => `<button class="feed-item" data-event="${esc(item.id)}"><span class="dot bad"></span><div><strong>${esc(item.title)}</strong><div class="muted">${esc(item.description)}</div></div><div class="muted">${esc(when(item.createdAt))}</div></button>`).join("") || empty("No failed events in the latest activity page.")}</section>
    <section class="panel">
      <h2>Safe recovery</h2>
      <p class="muted">These retries call existing workflow handlers. Send and submit stay behind approval and environment flags.</p>
      <div class="row">
        <button class="btn" data-action="poll">Retry Gmail poll</button>
        <button class="btn" data-action="productivity">Retry productivity cycle</button>
        <button class="btn" data-action="followup-scan">Retry follow-up scan</button>
        <button class="btn" data-action="tracker-sync">Retry job tracker sync</button>
      </div>
    </section>
    <section class="panel table-wrap"><h2>Recent tasks</h2><table><thead><tr><th>Task</th><th>Status</th><th>Started</th></tr></thead><tbody>
      ${((status.recentTasks) || []).map((task) => `<tr><td>${esc(task.taskType)}</td><td>${pill(task.status)}</td><td>${esc(when(task.startedAt))}${task.errorText ? `<div class="muted">${esc(task.errorText)}</div>` : ""}</td></tr>`).join("") || `<tr><td colspan="3">${empty("No task history.")}</td></tr>`}
    </tbody></table></section>`;
}

function renderApprovals() {
  const approvals = (state.data.approvals && state.data.approvals.approvals) || [];
  const status = state.data.status || {};
  return `
    <div class="page-head"><div class="page-kicker">Approvals</div><h1>Approval Center</h1><p>NEXUS asks here before sending mail or submitting a job. Nothing leaves this machine until you approve, and even then send/submit stays off unless you enabled it in settings.</p></div>
    <div class="muted" style="margin-bottom:12px">Send allowed: ${status.allowSend ? "yes" : "no"} · Job submit allowed: ${status.allowJobSubmit ? "yes" : "no"}</div>
    <div class="stack">
      ${approvals.map((item) => `<section class="panel approval-card">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <div>
            <button class="btn ghost" data-approval="${esc(item.id)}">${esc(item.title || item.actionType)}</button>
            <p>${esc(item.description || item.actionSummary || "")}</p>
            <p><strong>Why approval?</strong> ${esc(item.why || item.riskExplanation || "This action can leave your mailbox or submit something outside NEXUS.")}</p>
            <p class="muted"><strong>If you approve:</strong> ${esc(item.ifApproved || "The action runs only if the matching safety flag is enabled.")}</p>
            <p class="muted">Asked ${esc(when(item.requestedAt))}</p>
          </div>
          <div class="row"><button class="btn primary" data-approve="${esc(item.id)}">Approve</button><button class="btn danger" data-reject="${esc(item.id)}">Reject</button></div>
        </div>
      </section>`).join("") || `<section class="panel">${empty("No pending approvals. NEXUS will ask here before sending mail or submitting a job.")}</section>`}
    </div>`;
}

function renderSettings() {
  const profile = (state.data.profile && state.data.profile.profile) || {};
  const status = state.data.status || {};
  return `
    <div class="page-head"><div class="page-kicker">Settings</div><h1>Settings</h1><p>Local profile, service controls, and safety gates. Credentials stay in .env.</p></div>
    <div class="row">
      <button class="btn primary" data-action="resume">Start / Resume</button>
      <button class="btn" data-action="pause">Pause</button>
      <button class="btn danger" data-action="stop">Stop</button>
      <button class="btn" data-action="poll">Check mail now</button>
    </div>
    <section class="panel stack">
      <div class="muted">Send allowed: ${status.allowSend ? "yes" : "no"} · Job submit allowed: ${status.allowJobSubmit ? "yes" : "no"}</div>
      <input class="field" id="profileName" placeholder="Full name" value="${esc(profile.fullName || "")}" />
      <input class="field" id="profileEmail" placeholder="Email" value="${esc(profile.email || "")}" />
      <input class="field" id="profilePhone" placeholder="Phone" value="${esc(profile.phone || "")}" />
      <input class="field" id="profileSkills" placeholder="Skills, comma separated" value="${esc((profile.skills || []).join(", "))}" />
      <textarea id="profileResume" rows="8" placeholder="Paste your resume text here">${esc(profile.resumeText || "")}</textarea>
      <button class="btn primary" data-action="save-profile">Save profile</button>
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
    const [health, status, emailData, approvals, draftData, summary, reminderData, calendar, jobs, hunt, profile, followupData, tracker, trackerAnalytics, briefingHistory, activity, commands, notificationData] = await Promise.all([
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
      api("/notifications")
    ]);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const briefings = briefingHistory.briefings || [];
    const briefing = {
      morning: briefings.find((item) => item.briefingDate === today && item.briefingType === "morning") || null,
      evening: briefings.find((item) => item.briefingDate === today && item.briefingType === "evening") || null
    };
    state.data = { health, status, emails: emailData, approvals, drafts: draftData, summary, reminders: reminderData, calendar, jobs, hunt, profile, followups: followupData, tracker, trackerAnalytics, briefing, activity, commands, notifications: notificationData };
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
      await api("/reminders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: $("taskTitle").value, dueAt: new Date($("taskDue").value).toISOString() }) });
      toast("Task created");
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
  openDrawer(`<h2>${esc(item.title)}</h2><p class="muted">${esc(item.status)} · ${esc(when(item.dueAt))}</p><p>${esc(item.notes || "No notes stored.")}</p>${item.relatedId ? `<p class="muted">Related record: ${esc(item.relatedId)}</p>` : ""}${item.status === "pending" ? `<button class="btn" data-done="${esc(item.id)}">Mark done</button>` : ""}`);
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
  const target = event.target.closest("[data-nav],[data-action],[data-email],[data-email-filter],[data-followup-filter],[data-followup-view],[data-followup-draft],[data-followup-snooze],[data-followup-dismiss],[data-tracker-open],[data-hunt-track],[data-job-view],[data-task-view],[data-cal-view],[data-done],[data-approve],[data-reject],[data-cover],[data-resume],[data-apply],[data-event],[data-approval],[data-note],[data-command],[data-workflow],[data-canvas],[data-palette],[data-example],[data-draft],[data-task],[data-cal-event],[data-analytics-range],#paletteBtn,#themeBtn,#collapseBtn,#mobileNavBtn,#notifyBtn,#sidebarScrim");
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
  if (target.dataset.taskView) { state.taskView = target.dataset.taskView; renderPage(); return; }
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
    openDrawer(`<h2>Notifications</h2>
      <p class="muted">${approvals.length} approval${approvals.length === 1 ? "" : "s"} waiting · ${due.length} follow-up${due.length === 1 ? "" : "s"} · ${failedEvents().length} failed event${failedEvents().length === 1 ? "" : "s"}</p>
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
    if (target.dataset.huntTrack) {
      state.selectedJob = target.dataset.huntTrack;
      state.jobDetail = await api("/job-tracker/" + target.dataset.huntTrack);
      go("jobs");
    }
    if (target.dataset.trackerOpen) {
      state.selectedJob = target.dataset.trackerOpen;
      state.jobDetail = await api("/job-tracker/" + target.dataset.trackerOpen);
      renderPage();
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
    if (target.dataset.followupDismiss) {
      await api("/followups/" + target.dataset.followupDismiss + "/dismiss", { method: "POST" });
      toast("Follow-up dismissed");
      await refresh();
    }
    if (target.dataset.event) {
      const data = await api("/activity/" + target.dataset.event);
      const item = data.event;
      openDrawer(`<h2>${esc(item.title)}</h2><p>${esc(item.description)}</p><p>${pill(item.status)} · ${esc(when(item.createdAt))}</p><p class="muted">Source ${esc(item.sourceModule || "—")}</p><p class="muted">Execution ${esc(item.executionId || "none")}</p><p class="muted">Related ${esc(item.relatedId || "none")}</p><pre class="brief-block muted">${esc(JSON.stringify(item.metadata || {}, null, 2))}</pre><button class="btn" data-nav="${eventNav(item)}">Open related page</button>`);
    }
    if (target.dataset.calEvent) {
      const item = calendarEvents().find((row) => row.id === target.dataset.calEvent);
      if (item) openDrawer(`<h2>${esc(item.title)}</h2><p class="muted">${esc(when(item.startsAt))}</p><p>${esc(item.location || "No location")}</p><p>${esc(item.notes || "No notes stored.")}</p><p class="muted">Source ${esc(item.source)}</p>`);
    }
    if (target.dataset.approval) {
      const data = await api("/approvals/" + target.dataset.approval);
      const history = await api("/approvals/" + target.dataset.approval + "/history");
      const approval = data.approval;
      openDrawer(`<h2>${esc(approval.title || approval.actionType)}</h2><p>${esc(approval.description || "")}</p><p><strong>Why approval?</strong> ${esc(approval.why || approval.riskExplanation || "")}</p><p class="muted"><strong>If you approve:</strong> ${esc(approval.ifApproved || "")}</p><pre class="brief-block muted">${esc((history.history || []).map((item) => item.summary).join("\n"))}</pre><div class="row"><button class="btn primary" data-approve="${esc(approval.id)}">Approve</button><button class="btn danger" data-reject="${esc(approval.id)}">Reject</button></div>`);
    }
  } catch (error) {
    toast(error.message);
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "timelineQuery") { state.timelineQuery = event.target.value; renderPage(); }
  if (event.target.id === "paletteInput") renderPalette();
  if (event.target.id === "taskQuery") { state.taskQuery = event.target.value; renderPage(); }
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
});

restorePrefs();
state.page = currentPage();
setInterval(() => { $("clock").textContent = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }); }, 1000);
refresh();
setInterval(() => refresh(), 8000);
