export const CONTROL_HTML = `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>NEXUS Control</title>
  <style>
    :root { --bg:#090b0e; --surface:#12161c; --border:#252d38; --text:#f1f4f8; --muted:#8994a3; --accent:#c6f36b; --error:#f07878; }
    body { margin:0; font-family:"Segoe UI", sans-serif; background:var(--bg); color:var(--text); }
    main { max-width: 560px; margin: 72px auto; padding: 24px; }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:24px; }
    h1 { margin:8px 0 0; font-size:28px; letter-spacing:-0.03em; }
    .muted { color:var(--muted); }
    .row { display:flex; gap:10px; flex-wrap:wrap; margin-top:18px; }
    button, a.button { border:1px solid var(--border); border-radius:6px; padding:10px 14px; cursor:pointer; font-weight:600; text-decoration:none; color:#10140a; background:var(--accent); }
    button.stop { background:transparent; color:var(--error); border-color:var(--error); }
    a.button { background:transparent; color:var(--text); }
    #status { font-size:20px; margin:12px 0; }
  </style>
</head>
<body>
  <main>
    <div class="card">
      <div class="muted">NEXUS</div>
      <h1>Service control</h1>
      <p class="muted">Start or stop the local automation service. This page stays available after the dashboard stops.</p>
      <div id="status">Checking...</div>
      <div id="detail" class="muted"></div>
      <div class="row">
        <button id="startBtn">Start</button>
        <button id="stopBtn" class="stop">Stop</button>
        <a class="button" href="http://127.0.0.1:8787">Open dashboard</a>
      </div>
    </div>
  </main>
  <script>
    async function refresh() {
      const data = await fetch("/status").then((res) => res.json());
      document.getElementById("status").textContent = data.running ? "Service is running" : "Service is stopped";
      document.getElementById("detail").textContent = data.running
        ? "Dashboard: http://127.0.0.1:8787"
        : "Start the service, then open the dashboard.";
    }
    document.getElementById("startBtn").onclick = async () => {
      document.getElementById("status").textContent = "Starting...";
      const data = await fetch("/start", { method: "POST" }).then((res) => res.json());
      if (data.error) document.getElementById("detail").textContent = data.error;
      await refresh();
    };
    document.getElementById("stopBtn").onclick = async () => {
      if (!confirm("Stop the service?")) return;
      document.getElementById("status").textContent = "Stopping...";
      await fetch("/stop", { method: "POST" });
      await refresh();
    };
    refresh();
    setInterval(refresh, 3000);
  </script>
</body>
</html>
`;
