/* Autopilot dashboard — plain JS + Supabase. */
const db = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { user: null, profile: null, accounts: [], automations: [], posts: [], activity: [], keys: {}, view: "dashboard", filter: "all", weekOffset: 0 };

const ICON = {
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12 31 31 0 0 0 1 16.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15V9l5.7 3-5.7 3z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  automations: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>',
  accounts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6"/></svg>',
  content: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="m10 8 5 3-5 3z" fill="currentColor"/><path d="M7 21h10"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z"/></svg>'
};
const FORMATS = { video: "Long video", short: "YouTube Short", reel: "Instagram Reel", post: "Instagram post" };
const FORMATS_FOR = { youtube: ["short", "video"], instagram: ["reel", "post"] };
const SOURCES = { drive: "Google Drive folder", ai: "AI video generator", manual: "I add the video link" };
const STATUS = {
  pending_generation: ["Queued", "info"], generating: ["Writing", "info"], rendering: ["Making video", "info"],
  needs_video: ["Needs video", "warn"], review: ["Needs approval", "warn"], scheduled: ["Scheduled", "info"],
  publishing: ["Publishing", "info"], published: ["Published", "ok"], failed: ["Failed", "bad"]
};
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

const plat = (p, sm) => `<span class="plat ${p} ${sm ? "sm" : ""}" title="${p === "youtube" ? "YouTube" : "Instagram"}">${ICON[p] || ""}</span>`;
const pill = s => { const [l, c] = STATUS[s] || [s, ""]; return `<span class="pill ${c}">${esc(l)}</span>`; };
const acct = id => S.accounts.find(a => a.id === id) || {};
const fmtDate = d => d ? new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
const ago = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago"; return Math.floor(s / 86400) + " d ago"; };

function toast(msg, bad) {
  const t = document.createElement("div"); t.className = "toast" + (bad ? " bad" : ""); t.textContent = msg;
  $("#toasts").appendChild(t); setTimeout(() => t.remove(), bad ? 6000 : 3200);
}
const fail = e => { console.error(e); toast(e?.message || String(e), true); };
const kick = () => fetch("/api/kick", { method: "POST" }).catch(() => {});

/* ---------- theme ---------- */
function applyTheme() { try { const t = localStorage.getItem("theme"); if (t) document.documentElement.dataset.theme = t; } catch (_) {} }
applyTheme();
$("#theme").onclick = () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("theme", document.documentElement.dataset.theme); } catch (_) {}
};

/* ---------- auth ---------- */
let mode = "in";
function setMode(m) {
  mode = m;
  $("#tab-in").classList.toggle("on", m === "in"); $("#tab-up").classList.toggle("on", m === "up");
  $("#auth-title").textContent = m === "in" ? "Sign in" : "Create your account";
  $("#auth-sub").textContent = m === "in" ? "Welcome back. Your automations are waiting." : "Free to set up. You bring your Claude key and Zapier.";
  $("#auth-btn").textContent = m === "in" ? "Sign in" : "Create account";
  $("#pw").autocomplete = m === "in" ? "current-password" : "new-password";
  $("#auth-msg").textContent = "";
}
$("#tab-in").onclick = () => setMode("in");
$("#tab-up").onclick = () => setMode("up");
$("#auth-form").onsubmit = async e => {
  e.preventDefault();
  const email = $("#em").value.trim(), password = $("#pw").value, btn = $("#auth-btn");
  btn.disabled = true; $("#auth-msg").textContent = "";
  try {
    if (mode === "in") { const { error } = await db.auth.signInWithPassword({ email, password }); if (error) throw error; }
    else {
      const { data, error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      if (!data.session) $("#auth-msg").textContent = "Check your inbox and click the confirmation link, then sign in.";
    }
  } catch (err) { $("#auth-msg").textContent = err.message; }
  btn.disabled = false;
};
$("#forgot").onclick = async e => {
  e.preventDefault();
  const email = $("#em").value.trim();
  if (!email) { $("#auth-msg").textContent = "Type your email above first."; return; }
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/#reset" });
  $("#auth-msg").textContent = error ? error.message : "Password reset link sent to " + email + ".";
};
$("#logout").onclick = () => db.auth.signOut();
$("#menu").onclick = () => $("#side").classList.toggle("open");

db.auth.onAuthStateChange(async (ev, session) => {
  if (ev === "PASSWORD_RECOVERY") return resetPasswordModal();
  if (session?.user && S.user?.id === session.user.id) return;
  S.user = session?.user || null;
  if (!S.user) { $("#app").classList.add("hide"); $("#landing").classList.remove("hide"); return; }
  $("#landing").classList.add("hide"); $("#app").classList.remove("hide");
  $("#who").textContent = S.user.email;
  await loadAll(); route();
});

/* ---------- data ---------- */
async function loadAll() {
  const [p, a, au, po, ac, k] = await Promise.all([
    db.from("profiles").select("*").eq("id", S.user.id).maybeSingle(),
    db.from("accounts").select("*").eq("user_id", S.user.id).order("created_at"),
    db.from("automations").select("*").eq("user_id", S.user.id).order("created_at"),
    db.from("posts").select("*").eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(300),
    db.from("activity").select("*").eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(60),
    db.rpc("settings_status")
  ]);
  const err = [a, au, po].find(r => r.error);
  if (err) { S.schemaError = err.error.message; }
  else S.schemaError = null;
  S.profile = p.data; S.accounts = a.data || []; S.automations = au.data || []; S.posts = po.data || []; S.activity = ac.data || []; S.keys = k.data || {};
  renderNav();
}
setInterval(async () => {
  if (!S.user || document.hidden || $(".modal-bg")) return;
  await loadAll(); render();
}, 15000);

/* ---------- routing ---------- */
const VIEWS = ["dashboard", "automations", "accounts", "content", "calendar", "activity", "settings", "admin"];
const LABEL = { dashboard: "Dashboard", automations: "Automations", accounts: "Accounts", content: "Content", calendar: "Calendar", activity: "Activity", settings: "Settings & setup", admin: "Admin" };
window.addEventListener("hashchange", route);
function route() {
  const h = location.hash.slice(1);
  S.view = VIEWS.includes(h) ? h : "dashboard";
  if (S.view === "admin" && S.profile?.role !== "admin") S.view = "dashboard";
  $("#side").classList.remove("open");
  renderNav(); render(); window.scrollTo(0, 0);
}
function renderNav() {
  const attention = S.posts.filter(p => ["review", "needs_video", "failed"].includes(p.status)).length;
  const counts = { automations: S.automations.filter(a => a.active).length, accounts: S.accounts.length, content: attention };
  $("#nav").innerHTML = VIEWS.filter(v => v !== "admin" || S.profile?.role === "admin").map(v =>
    `<a href="#${v}" class="${S.view === v ? "on" : ""}">${ICON[v]}${LABEL[v]}${counts[v] ? `<span class="count ${v === "content" ? "alert" : ""}">${counts[v]}</span>` : ""}</a>`).join("");
}
function render() {
  const fn = { dashboard: vDashboard, automations: vAutomations, accounts: vAccounts, content: vContent, calendar: vCalendar, activity: vActivity, settings: vSettings, admin: vAdmin }[S.view];
  $("#main").innerHTML = (S.schemaError ? `<div class="notice warn"><b>Database not ready.</b> Run <code>schema.sql</code> in Supabase → SQL Editor, then reload. (${esc(S.schemaError)})</div>` : "") + fn();
  bind();
}
const head = (title, sub, actions = "") => `<div class="page-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div><div class="row">${actions}</div></div>`;

/* ---------- dashboard ---------- */
function vDashboard() {
  const today = new Date().toDateString();
  const active = S.automations.filter(a => a.active);
  const pubToday = S.posts.filter(p => p.status === "published" && new Date(p.updated_at || p.created_at).toDateString() === today).length;
  const inFlight = S.posts.filter(p => ["pending_generation", "generating", "rendering", "scheduled", "publishing"].includes(p.status)).length;
  const attention = S.posts.filter(p => ["review", "needs_video", "failed"].includes(p.status));
  const next = active.filter(a => a.next_run_at).sort((a, b) => new Date(a.next_run_at) - new Date(b.next_run_at)).slice(0, 5);
  const setup = [
    [S.keys.claude, "Add your Claude API key", "#settings"],
    [S.accounts.length, "Add a YouTube channel or Instagram account", "#accounts"],
    [S.keys.zapier || S.accounts.some(a => a.zapier_hook), "Connect the Zapier publish webhook", "#settings"],
    [S.automations.length, "Create your first automation", "#automations"]
  ];
  const todo = setup.filter(s => !s[0]);
  return head(`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}`, new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })) + `
  ${todo.length ? `<div class="panel pad" style="margin-bottom:18px"><h3>Finish setting up</h3><p class="muted small" style="margin:4px 0 12px">${4 - todo.length} of 4 done</p>
    <div class="list">${setup.map(([done, t, href]) => `<a href="${href}" class="row" style="padding:7px 0;color:inherit;text-decoration:none"><span class="pill ${done ? "ok" : ""}">${done ? "Done" : "To do"}</span> ${t}</a>`).join("")}</div></div>` : ""}
  <section class="onair">
    <button class="tally" id="run-today" ${active.length ? "" : "disabled"} aria-label="Run all active automations now"><span class="big">${active.length}</span>Run today</button>
    <div><h2 style="color:#fff">One press runs everything</h2>
      <p>Starts all ${active.length} active automation${active.length === 1 ? "" : "s"} right now across ${new Set(active.map(a => a.account_id)).size} account${new Set(active.map(a => a.account_id)).size === 1 ? "" : "s"}. They also run on their own every scheduled day, so you only need this to post extra.</p></div>
  </section>
  <div class="grid g4" style="margin-bottom:18px">
    <div class="panel stat"><div class="n">${S.accounts.length}</div><div class="l">Accounts connected</div></div>
    <div class="panel stat"><div class="n">${active.length}</div><div class="l">Automations running</div></div>
    <div class="panel stat"><div class="n">${inFlight}</div><div class="l">Posts in progress</div></div>
    <div class="panel stat"><div class="n">${pubToday}</div><div class="l">Published today</div></div>
  </div>
  <div class="grid g2">
    <div class="panel"><div class="panel-h"><h3>Needs you</h3><a href="#content" class="small">Open content</a></div>
      <div class="list">${attention.slice(0, 6).map(postRow).join("") || `<div class="empty"><b>Nothing waiting</b>Posts that need approval, a video, or a retry show up here.</div>`}</div></div>
    <div class="panel"><div class="panel-h"><h3>Next scheduled runs</h3><a href="#automations" class="small">All automations</a></div>
      <div class="list">${next.map(a => { const ac = acct(a.account_id); return `<div class="item">${plat(ac.platform)}<div style="min-width:0"><div class="t">${esc(a.name)}</div><div class="s">${esc(ac.name)} · ${FORMATS[a.format]}</div></div><div class="small">${fmtDate(a.next_run_at)}</div></div>`; }).join("") || `<div class="empty"><b>No runs scheduled</b>Create an automation and its next run appears here within a minute.</div>`}</div></div>
  </div>
  <div class="panel" style="margin-top:16px"><div class="panel-h"><h3>Latest activity</h3><a href="#activity" class="small">See all</a></div><div class="list feed">${feed(S.activity.slice(0, 6))}</div></div>`;
}
function feed(rows) {
  return rows.map(r => `<div class="item"><span class="dot ${r.level}"></span><div>${esc(r.message)}</div><div class="small muted">${ago(r.created_at)}</div></div>`).join("")
    || `<div class="empty"><b>No activity yet</b>Every step the robot takes is logged here.</div>`;
}
function postRow(p) {
  const a = acct(p.account_id);
  return `<div class="item clickable" data-post="${p.id}">${plat(a.platform || "youtube")}<div style="min-width:0"><div class="t">${esc(p.title || p.prompt || "Untitled")}</div><div class="s">${esc(a.name || "No account")} · ${FORMATS[p.format] || p.format} · ${fmtDate(p.publish_at || p.created_at)}${p.error ? ` · <span class="bad-txt">${esc(p.error.slice(0, 80))}</span>` : ""}</div></div><div class="actions row">${pill(p.status)}</div></div>`;
}

/* ---------- automations ---------- */
function vAutomations() {
  return head("Automations", "Each automation posts one kind of content to one account on a schedule. Make as many as you like.",
    `<button class="btn" data-act="new-auto">New automation</button>`) +
    (S.accounts.length ? "" : `<div class="notice">Add an account first, then create automations for it. <a href="#accounts">Add account</a></div>`) +
    `<div class="grid g2">${S.automations.map(autoCard).join("") || `<div class="panel empty" style="grid-column:1/-1"><b>No automations yet</b>Example: “Daily finance Short at 6 pm on my YouTube channel”.<br><br><button class="btn" data-act="new-auto">Create automation</button></div>`}</div>`;
}
function autoCard(a) {
  const ac = acct(a.account_id);
  const made = S.posts.filter(p => p.automation_id === a.id);
  const pub = made.filter(p => p.status === "published").length;
  return `<div class="panel auto ${ac.platform} ${a.active ? "" : "off"}">
    <div class="spread"><div class="row" style="min-width:0">${plat(ac.platform)}<div style="min-width:0"><h3>${esc(a.name)}</h3><div class="small muted">${esc(ac.name || "Missing account")} · ${FORMATS[a.format]}</div></div></div>
      <label class="switch" title="${a.active ? "Pause" : "Resume"}"><input type="checkbox" data-toggle="${a.id}" ${a.active ? "checked" : ""}><span></span></label></div>
    <div class="small">${esc(a.topic).slice(0, 180)}</div>
    <div class="row small muted">
      <span>${a.days.length === 7 ? "Every day" : a.days.map(d => DAYS[d]).join(", ")} at ${esc(a.run_time)} (${esc(a.timezone)})</span>
    </div>
    <div class="row small"><span class="tag">${a.per_run} per run</span><span class="tag">Video: ${SOURCES[a.video_source]}</span><span class="tag">${a.approval === "review" ? "I approve first" : "Posts automatically"}</span></div>
    <div class="spread small"><span class="muted">${a.active ? (a.next_run_at ? "Next run " + fmtDate(a.next_run_at) : "Scheduling…") : "Paused"} · ${made.length} made, ${pub} published</span>
      <span class="row"><button class="btn sm" data-run="${a.id}">Run now</button><button class="btn ghost sm" data-edit-auto="${a.id}">Edit</button><button class="btn danger sm" data-del-auto="${a.id}">Delete</button></span></div>
  </div>`;
}
function autoForm(a = {}) {
  if (!S.accounts.length) { toast("Add an account first.", true); location.hash = "accounts"; return; }
  const ac = acct(a.account_id) || S.accounts[0];
  const days = a.days || [0, 1, 2, 3, 4, 5, 6];
  modal(a.id ? "Edit automation" : "New automation", `
    <div class="field"><label for="f-name">Name</label><input id="f-name" required value="${esc(a.name || "")}" placeholder="Daily finance Short"></div>
    <div class="grid g2">
      <div class="field"><label for="f-acc">Account</label><select id="f-acc">${S.accounts.map(x => `<option value="${x.id}" ${x.id === (a.account_id || ac.id) ? "selected" : ""}>${x.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(x.name)}</option>`).join("")}</select></div>
      <div class="field"><label for="f-fmt">Post type</label><select id="f-fmt"></select></div>
    </div>
    <div class="field"><label for="f-topic">What should it post about?</label><textarea id="f-topic" required placeholder="One money tip for young Indians earning their first salary. Use real numbers in rupees.">${esc(a.topic || "")}</textarea><div class="hint">Claude picks a fresh angle on this every run.</div></div>
    <div class="grid g2">
      <div class="field"><label for="f-style">Style and tone <span class="muted">(optional)</span></label><input id="f-style" value="${esc(a.style || "")}" placeholder="Energetic, Hinglish, fast cuts"></div>
      <div class="field"><label for="f-cta">Call to action <span class="muted">(optional)</span></label><input id="f-cta" value="${esc(a.cta || "")}" placeholder="Follow for daily tips"></div>
    </div>
    <div class="field"><label>Where does the video come from?</label><div class="seg">
      ${Object.entries(SOURCES).map(([k, v]) => `<label><input type="radio" name="f-src" value="${k}" ${(a.video_source || "drive") === k ? "checked" : ""}>${v}</label>`).join("")}</div>
      <div class="hint" id="src-hint"></div></div>
    <div class="field"><label>Days</label><div class="days">${DAYS.map((d, i) => `<label><input type="checkbox" name="f-day" value="${i}" ${days.includes(i) ? "checked" : ""}>${d}</label>`).join("")}</div></div>
    <div class="grid g3">
      <div class="field"><label for="f-time">Time</label><input id="f-time" type="time" value="${esc(a.run_time || "09:00")}"></div>
      <div class="field"><label for="f-tz">Time zone</label><input id="f-tz" value="${esc(a.timezone || TZ)}" list="tzs"><datalist id="tzs">${(Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : [TZ]).map(z => `<option value="${z}">`).join("")}</datalist></div>
      <div class="field"><label for="f-per">Posts per run</label><input id="f-per" type="number" min="1" max="10" value="${a.per_run || 1}"></div>
    </div>
    <div class="field"><label>Before publishing</label><div class="seg">
      <label><input type="radio" name="f-appr" value="auto" ${(a.approval || "auto") === "auto" ? "checked" : ""}>Post automatically</label>
      <label><input type="radio" name="f-appr" value="review" ${a.approval === "review" ? "checked" : ""}>Let me approve first</label></div></div>`,
    async () => {
      const row = {
        name: $("#f-name").value.trim(), account_id: $("#f-acc").value, format: $("#f-fmt").value, topic: $("#f-topic").value.trim(),
        style: $("#f-style").value.trim() || null, cta: $("#f-cta").value.trim() || null,
        video_source: document.querySelector("[name=f-src]:checked").value, approval: document.querySelector("[name=f-appr]:checked").value,
        days: [...document.querySelectorAll("[name=f-day]:checked")].map(x => +x.value), run_time: $("#f-time").value || "09:00",
        timezone: $("#f-tz").value.trim() || TZ, per_run: Math.min(10, Math.max(1, +$("#f-per").value || 1)), next_run_at: null
      };
      if (!row.name || !row.topic) throw new Error("Give it a name and a topic.");
      if (!row.days.length) throw new Error("Pick at least one day.");
      try { new Intl.DateTimeFormat("en", { timeZone: row.timezone }); } catch { throw new Error("Unknown time zone: " + row.timezone); }
      const { error } = a.id ? await db.from("automations").update(row).eq("id", a.id) : await db.from("automations").insert(row);
      if (error) throw error;
      toast(a.id ? "Automation saved" : "Automation created"); kick();
    }, a.id ? "Save automation" : "Create automation");
  const setFormats = () => {
    const p = acct($("#f-acc").value).platform || "youtube";
    $("#f-fmt").innerHTML = FORMATS_FOR[p].map(f => `<option value="${f}" ${f === a.format ? "selected" : ""}>${FORMATS[f]}</option>`).join("");
  };
  const srcHint = () => {
    const v = document.querySelector("[name=f-src]:checked").value;
    $("#src-hint").innerHTML = { drive: "Zapier takes the next video from the account's Google Drive folder and uploads it.", ai: "Claude's video prompt is sent to your AI video tool; it calls back with the finished video.", manual: "Claude writes everything; you paste the video link and it publishes." }[v];
  };
  $("#f-acc").onchange = setFormats; setFormats();
  document.querySelectorAll("[name=f-src]").forEach(r => r.onchange = srcHint); srcHint();
}
async function runAutomation(a, silent) {
  const rows = Array.from({ length: a.per_run || 1 }, () => ({
    account_id: a.account_id, automation_id: a.id, format: a.format, prompt: a.topic, video_source: a.video_source,
    needs_review: a.approval === "review", publish_at: new Date().toISOString(), status: "pending_generation"
  }));
  const { error } = await db.from("posts").insert(rows);
  if (error) throw error;
  await db.from("automations").update({ last_run_at: new Date().toISOString() }).eq("id", a.id);
  if (!silent) toast(`“${a.name}” started — Claude is writing now`);
}

/* ---------- accounts ---------- */
function vAccounts() {
  return head("Accounts", "Your YouTube channels and Instagram accounts. Each one can have its own upload webhook and Drive folder.",
    `<button class="btn ghost" data-act="new-acc" data-p="instagram">Add Instagram</button><button class="btn" data-act="new-acc" data-p="youtube">Add YouTube channel</button>`) +
    `<div class="grid g3">${S.accounts.map(a => {
      const n = S.automations.filter(x => x.account_id === a.id).length, pub = S.posts.filter(p => p.account_id === a.id && p.status === "published").length;
      return `<div class="panel acct"><div class="acct-top">${plat(a.platform)}<div style="min-width:0"><div class="t">${esc(a.name)}</div><div class="small muted">${esc(a.handle || (a.platform === "youtube" ? "YouTube channel" : "Instagram account"))}</div></div></div>
      <dl><dt>Login email</dt><dd>${esc(a.email || "—")}</dd><dt>Niche</dt><dd>${esc(a.niche || "—")}</dd><dt>Language</dt><dd>${esc(a.language || "English")}</dd>
      <dt>Uploads via</dt><dd>${a.zapier_hook ? '<span class="ok-txt">Own webhook</span>' : S.keys.zapier ? "Default webhook" : '<span class="bad-txt">Not connected</span>'}</dd>
      <dt>Drive folder</dt><dd>${a.drive_folder ? `<a href="${esc(a.drive_folder)}" target="_blank" rel="noopener">Open folder</a>` : "—"}</dd>
      <dt>Activity</dt><dd>${n} automation${n === 1 ? "" : "s"}, ${pub} published</dd></dl>
      <div class="row"><button class="btn ghost sm" data-edit-acc="${a.id}">Edit</button><button class="btn sm" data-auto-for="${a.id}">New automation</button><button class="btn danger sm" data-del-acc="${a.id}">Remove</button></div></div>`;
    }).join("") || `<div class="panel empty" style="grid-column:1/-1"><b>No accounts yet</b>Add each YouTube channel and Instagram account you want to run.<br><br><button class="btn" data-act="new-acc" data-p="youtube">Add YouTube channel</button></div>`}</div>`;
}
function accForm(a = {}, platform) {
  const p = a.platform || platform || "youtube", yt = p === "youtube";
  modal(a.id ? "Edit account" : yt ? "Add YouTube channel" : "Add Instagram account", `
    <div class="notice">Autopilot never asks for your ${yt ? "Google" : "Instagram"} password. You sign in to ${yt ? "YouTube" : "Instagram"} once inside Zapier; the webhook below tells Zapier which account to upload to.</div>
    <div class="grid g2">
      <div class="field"><label for="a-name">${yt ? "Channel name" : "Account name"}</label><input id="a-name" required value="${esc(a.name || "")}" placeholder="${yt ? "Money Minutes" : "moneyminutes.in"}"></div>
      <div class="field"><label for="a-handle">Handle</label><input id="a-handle" value="${esc(a.handle || "")}" placeholder="@moneyminutes"></div>
    </div>
    <div class="grid g2">
      <div class="field"><label for="a-email">Login email</label><input id="a-email" type="email" value="${esc(a.email || "")}" placeholder="channel@gmail.com"><div class="hint">For your reference — which login Zapier uses.</div></div>
      <div class="field"><label for="a-lang">Language</label><input id="a-lang" value="${esc(a.language || "English")}" placeholder="English, Hindi, Telugu…"></div>
    </div>
    <div class="field"><label for="a-niche">Niche</label><input id="a-niche" value="${esc(a.niche || "")}" placeholder="Personal finance for India"></div>
    <div class="field"><label for="a-aud">Audience <span class="muted">(optional)</span></label><input id="a-aud" value="${esc(a.audience || "")}" placeholder="18–30, first job, mobile viewers"></div>
    <div class="field"><label for="a-hook">Zapier webhook for this account</label><input id="a-hook" value="${esc(a.zapier_hook || "")}" placeholder="https://hooks.zapier.com/hooks/catch/…"><div class="hint">Leave empty to use the default webhook from Settings. One Zap per account keeps channels separate.</div></div>
    <div class="field"><label for="a-drive">Google Drive folder with ready videos <span class="muted">(optional)</span></label><input id="a-drive" value="${esc(a.drive_folder || "")}" placeholder="https://drive.google.com/drive/folders/…"></div>
    <label class="check"><input type="checkbox" id="a-notify" ${a.notify !== false ? "checked" : ""}> Email me when this account publishes or fails</label>`,
    async () => {
      const row = { platform: p, name: $("#a-name").value.trim(), handle: $("#a-handle").value.trim() || null, email: $("#a-email").value.trim() || null,
        language: $("#a-lang").value.trim() || "English", niche: $("#a-niche").value.trim() || null, audience: $("#a-aud").value.trim() || null,
        zapier_hook: $("#a-hook").value.trim() || null, drive_folder: $("#a-drive").value.trim() || null, notify: $("#a-notify").checked };
      if (!row.name) throw new Error("Give the account a name.");
      if (row.zapier_hook && !/^https:\/\//.test(row.zapier_hook)) throw new Error("The webhook must start with https://");
      const { error } = a.id ? await db.from("accounts").update(row).eq("id", a.id) : await db.from("accounts").insert(row);
      if (error) throw error;
      toast(a.id ? "Account saved" : "Account added");
    }, a.id ? "Save account" : "Add account");
}

/* ---------- content ---------- */
function vContent() {
  const groups = { all: () => true, attention: p => ["review", "needs_video", "failed"].includes(p.status), progress: p => ["pending_generation", "generating", "rendering", "scheduled", "publishing"].includes(p.status), published: p => p.status === "published" };
  const names = { all: "All", attention: "Needs you", progress: "In progress", published: "Published" };
  const list = S.posts.filter(groups[S.filter] || groups.all);
  return head("Content", "Everything Claude has written, from idea to published.", `<button class="btn" data-act="new-post">Write one post</button>`) +
    `<div class="filters">${Object.keys(names).map(k => `<button data-filter="${k}" class="${S.filter === k ? "on" : ""}">${names[k]} (${S.posts.filter(groups[k]).length})</button>`).join("")}</div>
    <div class="panel"><div class="list">${list.map(postRow).join("") || `<div class="empty"><b>Nothing here</b>Run an automation or write one post to fill this list.</div>`}</div></div>`;
}
function newPostForm() {
  if (!S.accounts.length) { toast("Add an account first.", true); location.hash = "accounts"; return; }
  modal("Write one post", `
    <div class="field"><label for="n-acc">Account</label><select id="n-acc">${S.accounts.map(x => `<option value="${x.id}">${x.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(x.name)}</option>`).join("")}</select></div>
    <div class="field"><label for="n-fmt">Post type</label><select id="n-fmt"></select></div>
    <div class="field"><label for="n-prompt">Idea</label><textarea id="n-prompt" required placeholder="Why SIPs beat FDs over 10 years, with a simple ₹5,000/month example"></textarea></div>
    <div class="field"><label for="n-src">Video</label><select id="n-src">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
    <div class="field"><label for="n-url">Video link <span class="muted">(if you have it)</span></label><input id="n-url" placeholder="https://drive.google.com/file/d/…"></div>
    <div class="grid g2"><div class="field"><label for="n-when">Publish at</label><input id="n-when" type="datetime-local"><div class="hint">Empty = as soon as it's ready.</div></div>
    <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" id="n-rev"> Let me approve first</label></div></div>`,
    async () => {
      const when = $("#n-when").value;
      const row = { account_id: $("#n-acc").value, format: $("#n-fmt").value, prompt: $("#n-prompt").value.trim(), video_source: $("#n-src").value,
        video_url: $("#n-url").value.trim() || null, needs_review: $("#n-rev").checked, publish_at: when ? new Date(when).toISOString() : null, status: "pending_generation" };
      if (!row.prompt) throw new Error("Write the idea first.");
      const { error } = await db.from("posts").insert(row); if (error) throw error;
      toast("Queued — Claude is writing it"); kick();
    }, "Write it");
  const setF = () => { const p = acct($("#n-acc").value).platform; $("#n-fmt").innerHTML = FORMATS_FOR[p].map(f => `<option value="${f}">${FORMATS[f]}</option>`).join(""); };
  $("#n-acc").onchange = setF; setF();
}
function postDetail(id) {
  const p = S.posts.find(x => x.id === id); if (!p) return;
  const a = acct(p.account_id), editable = !["generating", "publishing"].includes(p.status);
  const local = p.publish_at ? new Date(new Date(p.publish_at) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
  const actions = [];
  if (p.status === "review") actions.push(`<button class="btn" data-pa="approve">Approve and schedule</button>`);
  if (p.status === "failed") actions.push(`<button class="btn" data-pa="retry">Retry</button>`);
  if (["review", "scheduled", "failed", "needs_video", "published"].includes(p.status) && p.prompt) actions.push(`<button class="btn ghost" data-pa="rewrite">Rewrite with Claude</button>`);
  if (["scheduled", "review", "needs_video"].includes(p.status)) actions.push(`<button class="btn ghost" data-pa="now">Publish now</button>`);
  modal(`${a.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(a.name || "")}`, `
    <div class="spread" style="margin-bottom:14px"><div class="row">${pill(p.status)}<span class="small muted">${FORMATS[p.format] || p.format} · ${SOURCES[p.video_source] || ""}</span></div>
      ${p.published_url ? `<a href="${esc(p.published_url)}" target="_blank" rel="noopener">View live post</a>` : ""}</div>
    ${p.error ? `<div class="notice warn">${esc(p.error)}</div>` : ""}
    <div class="field"><label>Idea</label><div class="small">${esc(p.prompt || "—")}</div></div>
    <div class="field"><label for="p-title">Title</label><input id="p-title" value="${esc(p.title || "")}" ${editable ? "" : "disabled"}></div>
    <div class="field"><label for="p-desc">Description / caption</label><textarea id="p-desc" rows="6" ${editable ? "" : "disabled"}>${esc(p.description || "")}</textarea></div>
    <div class="grid g2">
      <div class="field"><label for="p-tags">Tags</label><input id="p-tags" value="${esc((p.tags || []).join(", "))}" ${editable ? "" : "disabled"}></div>
      <div class="field"><label for="p-hash">Hashtags</label><input id="p-hash" value="${esc((p.hashtags || []).join(" "))}" ${editable ? "" : "disabled"}></div>
    </div>
    <div class="field"><label for="p-pin">Pinned comment</label><input id="p-pin" value="${esc(p.pinned_comment || "")}" ${editable ? "" : "disabled"}></div>
    <div class="grid g2">
      <div class="field"><label for="p-url">Video link</label><input id="p-url" value="${esc(p.video_url || "")}" placeholder="https://…" ${editable ? "" : "disabled"}></div>
      <div class="field"><label for="p-when">Publish at</label><input id="p-when" type="datetime-local" value="${local}" ${editable ? "" : "disabled"}></div>
    </div>
    ${p.thumbnail_text ? `<div class="field"><label>Thumbnail text</label><div class="display" style="font-size:22px">${esc(p.thumbnail_text)}</div></div>` : ""}
    ${p.script ? `<div class="field"><label>Script</label><pre class="script">${esc(p.script)}</pre></div>` : ""}
    ${p.video_prompt ? `<div class="field"><label>Video prompt <button class="btn ghost sm" data-copy="${esc(p.video_prompt)}">Copy</button></label><pre class="script">${esc(p.video_prompt)}</pre></div>` : ""}
    ${actions.length ? `<div class="row" style="margin-top:6px">${actions.join("")}</div>` : ""}`,
    editable ? async () => {
      const when = $("#p-when").value, url = $("#p-url").value.trim() || null;
      const row = { title: $("#p-title").value.trim(), description: $("#p-desc").value, pinned_comment: $("#p-pin").value.trim() || null,
        tags: $("#p-tags").value.split(",").map(s => s.trim()).filter(Boolean), hashtags: $("#p-hash").value.split(/\s+/).filter(Boolean),
        video_url: url, publish_at: when ? new Date(when).toISOString() : null };
      if (p.status === "needs_video" && url) row.status = p.needs_review ? "review" : "scheduled";
      const { error } = await db.from("posts").update(row).eq("id", p.id); if (error) throw error;
      toast(row.status === "scheduled" ? "Saved and scheduled" : "Saved"); kick();
    } : null, "Save changes", true,
    `<button class="btn danger" id="p-del" style="margin-right:auto">Delete</button>`);
  $("#p-del").onclick = async () => { if (!confirm("Delete this post?")) return; const { error } = await db.from("posts").delete().eq("id", p.id); if (error) return fail(error); closeModal(); toast("Post deleted"); await loadAll(); render(); };
  document.querySelectorAll("[data-pa]").forEach(b => b.onclick = async () => {
    const act = b.dataset.pa, now = new Date().toISOString();
    const upd = { approve: { status: p.video_source === "manual" && !p.video_url ? "needs_video" : "scheduled" },
      retry: { status: p.title ? (p.video_source === "manual" && !p.video_url ? "needs_video" : "scheduled") : "pending_generation", error: null },
      rewrite: { status: "pending_generation", error: null }, now: { status: p.status === "needs_video" && !$("#p-url").value.trim() ? "needs_video" : "scheduled", publish_at: now } }[act];
    if (act === "retry" && /writ|Claude/i.test(p.error || "")) upd.status = "pending_generation";
    if (act === "now" && $("#p-url").value.trim()) upd.video_url = $("#p-url").value.trim();
    if (act === "now" && upd.status === "needs_video") return toast("Add the video link first.", true);
    const { error } = await db.from("posts").update(upd).eq("id", p.id); if (error) return fail(error);
    closeModal(); toast({ approve: "Approved", retry: "Retrying", rewrite: "Claude is rewriting it", now: "Publishing now" }[act]); kick(); await loadAll(); render();
  });
}

/* ---------- calendar ---------- */
function vCalendar() {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - start.getDay() + S.weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86400000));
  const events = [];
  S.posts.forEach(p => { const d = new Date(p.publish_at || p.created_at); events.push({ d, t: p.title || p.prompt, p: acct(p.account_id).platform, id: p.id, s: p.status }); });
  // projected automation runs for this week
  S.automations.filter(a => a.active).forEach(a => days.forEach(day => {
    if (!a.days.includes(day.getDay())) return;
    const [h, m] = a.run_time.split(":").map(Number); const d = new Date(day); d.setHours(h, m);
    if (d > new Date() && !events.some(e => e.auto === a.id && e.d.toDateString() === d.toDateString())) events.push({ d, t: "⟳ " + a.name, p: acct(a.account_id).platform, auto: a.id });
  }));
  const label = `${days[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  return head("Calendar", "Posts by publish time. Upcoming automation runs show with ⟳ (times shown in your browser's time zone are approximate for other zones).",
    `<button class="btn ghost sm" data-week="-1">Previous</button><button class="btn ghost sm" data-week="0">This week</button><button class="btn ghost sm" data-week="1">Next</button>`) +
    `<div class="panel"><div class="panel-h"><h3>${label}</h3></div><div class="cal">${days.map(day => {
      const ev = events.filter(e => e.d.toDateString() === day.toDateString()).sort((a, b) => a.d - b.d);
      return `<div class="cal-day ${day.toDateString() === new Date().toDateString() ? "today" : ""}"><div class="d">${day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</div>
        ${ev.map(e => `<div class="cal-ev ${e.p || ""}" ${e.id ? `data-post="${e.id}"` : `data-edit-auto="${e.auto}"`} title="${esc(e.t)}">${e.d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} ${esc(e.t)}</div>`).join("")}</div>`;
    }).join("")}</div></div>`;
}

/* ---------- activity ---------- */
function vActivity() { return head("Activity", "Every step the robot took, newest first.") + `<div class="panel"><div class="list feed">${feed(S.activity)}</div></div>`; }

/* ---------- settings ---------- */
function vSettings() {
  const cb = location.origin + "/api/callback";
  const k = S.keys;
  const st = ok => ok ? '<span class="pill ok">Saved</span>' : '<span class="pill">Not set</span>';
  return head("Settings & setup", "Your keys are write-only: once saved, nobody can read them from the browser — only the background worker uses them.") + `
  <div class="grid g2">
    <div class="panel pad">
      <div class="spread"><h3>Claude</h3>${st(k.claude)}</div>
      <p class="small muted">Writes every script, title, caption and video prompt. Needs an API key from <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> — a claude.ai chat subscription can't be used by automations.</p>
      <div class="field"><label for="s-k">Claude API key</label><input id="s-k" type="password" placeholder="${k.claude ? "•••••••• saved — type to replace" : "sk-ant-…"}" autocomplete="off"></div>
      <div class="spread small" style="margin-bottom:22px">${k.claude ? '<button class="btn danger sm" data-clear="k">Remove key</button>' : "<span></span>"}</div>
      <div class="spread"><h3>Default publish webhook</h3>${st(k.zapier)}</div>
      <p class="small muted">Used for accounts that don't have their own webhook.</p>
      <div class="field"><label for="s-z">Zapier "Catch Hook" URL</label><input id="s-z" type="password" placeholder="${k.zapier ? "•••••••• saved — type to replace" : "https://hooks.zapier.com/hooks/catch/…"}" autocomplete="off"></div>
      <div class="spread small" style="margin-bottom:22px">${k.zapier ? '<button class="btn danger sm" data-clear="z">Remove</button>' : "<span></span>"}</div>
      <div class="spread"><h3>AI video generator</h3>${st(k.video)}</div>
      <p class="small muted">For automations that make the video with AI. Autopilot posts the script and video prompt here; your tool calls back with the video link.</p>
      <div class="field"><label for="s-v">Video generator webhook</label><input id="s-v" type="password" placeholder="${k.video ? "•••••••• saved — type to replace" : "https://hooks.zapier.com/… or your video API"}" autocomplete="off"></div>
      <div class="spread small" style="margin-bottom:16px">${k.video ? '<button class="btn danger sm" data-clear="v">Remove</button>' : "<span></span>"}</div>
      <button class="btn" data-act="save-keys">Save settings</button>
    </div>
    <div class="panel pad">
      <h3>Callback address</h3>
      <p class="small muted">Zapier and your video tool send results back here. Use it in the last step of each Zap.</p>
      <div class="copy"><input readonly value="${esc(cb)}"><button class="btn ghost sm" data-copy="${esc(cb)}">Copy</button></div>
      <p class="small muted">Send JSON: <code>{"post_id":"{{post_id}}","token":"{{token}}","video_url":"…"}</code> when a video is ready, or <code>"published_url"</code> once it's live, or <code>"error"</code> if something failed.</p>
      <h3 style="margin-top:20px">Health</h3>
      <div id="health" class="small muted">Checking the background worker…</div>
    </div>
  </div>
  <div class="panel pad" style="margin-top:16px">
    <h3>Connect YouTube with Zapier (one Zap per channel)</h3>
    <ol class="steps small" style="margin-top:14px">
      <li><b>Trigger: Webhooks by Zapier → Catch Hook.</b> Copy the hook URL into the account's “Zapier webhook” field in Autopilot.</li>
      <li><b>Google Drive → Find a File</b> in the channel's ready-videos folder (skip if your automation uses AI video or links — then use <code>video_url</code> from the hook).</li>
      <li><b>YouTube → Upload Video.</b> Sign in with the channel's Google account. Map Title → <code>title</code>, Description → <code>description</code>, Tags → <code>tags</code>, Video → the Drive file or <code>video_url</code>, Privacy → <code>privacy</code>. For Shorts the title already contains #shorts and the video is vertical.</li>
      <li><b>Google Drive → Move File</b> to a “Posted” folder, so the next run picks a new video.</li>
      <li><b>Webhooks by Zapier → POST</b> to the callback address above with <code>post_id</code>, <code>token</code> and <code>published_url</code> = the YouTube link. Turn the Zap on.</li>
    </ol>
    <h3 style="margin-top:8px">Connect Instagram with Zapier</h3>
    <ol class="steps small" style="margin-top:14px">
      <li>Your Instagram must be a Business or Creator account linked to a Facebook Page.</li>
      <li><b>Catch Hook</b> → paste URL into the Instagram account in Autopilot.</li>
      <li><b>Google Drive → Find a File</b> (or use <code>video_url</code>) and make sure the file is shared “Anyone with the link”.</li>
      <li><b>Instagram for Business → Publish Video/Reel</b> (or Publish Photo for posts). Caption → <code>caption</code> (already includes hashtags).</li>
      <li><b>POST</b> back to the callback with <code>published_url</code>, then move the Drive file to “Posted”.</li>
    </ol>
    <p class="small muted">Prefer not to use Zapier? Any tool that accepts a webhook works the same way — Make, n8n, Pipedream or your own server.</p>
  </div>`;
}
async function checkHealth() {
  const el = $("#health"); if (!el) return;
  try {
    const r = await fetch("/api/health"); const j = await r.json();
    const last = S.automations.map(a => a.next_run_at).filter(Boolean).length;
    el.innerHTML = `<div>Worker: <b class="${j.supabase ? "ok-txt" : "bad-txt"}">${j.supabase ? "running" : "missing SUPABASE_SECRET_KEY"}</b></div><div>Email notifications: <b>${j.email ? "on" : "off (add BREVO_API_KEY)"}</b></div><div>Scheduler: ${S.automations.length ? (last ? '<b class="ok-txt">picking up automations</b>' : "waiting for its first minute") : "no automations yet"}</div>`;
  } catch { el.innerHTML = '<b class="bad-txt">Worker not reachable.</b> When the site is opened on Cloudflare the /api routes come alive.'; }
}

/* ---------- admin ---------- */
function vAdmin() {
  return head("Admin", "All users on this Autopilot.") + `<div class="panel"><div class="list" id="admin-list"><div class="empty">Loading…</div></div></div>`;
}
async function loadAdmin() {
  const [u, a, p] = await Promise.all([db.from("profiles").select("*").order("created_at", { ascending: false }), db.from("accounts").select("user_id"), db.from("posts").select("user_id,status")]);
  if (u.error) return fail(u.error);
  $("#admin-list").innerHTML = u.data.map(x => `<div class="item"><span class="plat youtube sm">${ICON.accounts}</span><div><div class="t">${esc(x.email)}</div><div class="s">Joined ${fmtDate(x.created_at)} · ${a.data.filter(y => y.user_id === x.id).length} accounts · ${p.data.filter(y => y.user_id === x.id && y.status === "published").length} published</div></div><span class="pill ${x.role === "admin" ? "info" : ""}">${esc(x.role)}</span></div>`).join("");
}

/* ---------- modal ---------- */
function modal(title, body, onSave, saveLabel = "Save", wide, extraFoot = "") {
  $("#modal-root").innerHTML = `<div class="modal-bg"><div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-h"><h3>${title}</h3><button class="icon-btn" id="m-x" aria-label="Close">✕</button></div>
    <form id="m-form"><div class="modal-b">${body}</div>
    <div class="modal-f">${extraFoot}<button type="button" class="btn ghost" id="m-cancel">${onSave ? "Cancel" : "Close"}</button>${onSave ? `<button class="btn" id="m-save">${saveLabel}</button>` : ""}</div></form></div></div>`;
  const close = closeModal;
  $("#m-x").onclick = close; $("#m-cancel").onclick = close;
  $(".modal-bg").onclick = e => { if (e.target.classList.contains("modal-bg")) close(); };
  document.onkeydown = e => { if (e.key === "Escape") close(); };
  $("#m-form").onsubmit = async e => {
    e.preventDefault(); if (!onSave) return close();
    const b = $("#m-save"); b.disabled = true;
    try { await onSave(); close(); await loadAll(); render(); } catch (err) { fail(err); b.disabled = false; }
  };
  bindCopy($("#modal-root"));
  setTimeout(() => $(".modal input:not([disabled]),.modal textarea,.modal select")?.focus(), 30);
}
function closeModal() { $("#modal-root").innerHTML = ""; document.onkeydown = null; }
function resetPasswordModal() {
  modal("Set a new password", `<div class="field"><label for="np">New password</label><input id="np" type="password" minlength="6" required autocomplete="new-password"></div>`,
    async () => { const { error } = await db.auth.updateUser({ password: $("#np").value }); if (error) throw error; toast("Password updated"); history.replaceState(null, "", "/"); }, "Update password");
}
function bindCopy(root) {
  root.querySelectorAll("[data-copy]").forEach(b => b.onclick = e => { e.preventDefault(); navigator.clipboard.writeText(b.dataset.copy).then(() => toast("Copied")); });
}

/* ---------- event wiring ---------- */
function bind() {
  const m = $("#main");
  bindCopy(m);
  m.querySelectorAll("[data-post]").forEach(el => el.onclick = () => postDetail(el.dataset.post));
  m.querySelectorAll("[data-act]").forEach(el => el.onclick = async () => {
    const a = el.dataset.act;
    if (a === "new-auto") autoForm();
    if (a === "new-acc") accForm({}, el.dataset.p);
    if (a === "new-post") newPostForm();
    if (a === "save-keys") {
      el.disabled = true;
      const { error } = await db.rpc("save_settings", { k: $("#s-k").value.trim(), z: $("#s-z").value.trim(), v: $("#s-v").value.trim() });
      el.disabled = false; if (error) return fail(error);
      toast("Settings saved"); await loadAll(); render();
    }
  });
  m.querySelectorAll("[data-clear]").forEach(el => el.onclick = async () => {
    const args = { k: "", z: "", v: "" }; args[el.dataset.clear] = "-";
    const { error } = await db.rpc("save_settings", args); if (error) return fail(error);
    toast("Removed"); await loadAll(); render();
  });
  const runBtn = $("#run-today");
  if (runBtn) runBtn.onclick = async () => {
    const active = S.automations.filter(a => a.active);
    if (!S.keys.claude && !confirm("No Claude API key is saved, so writing will fail unless the server has one. Run anyway?")) return;
    runBtn.disabled = true; runBtn.classList.add("busy");
    try { for (const a of active) await runAutomation(a, true); toast(`Started ${active.length} automation${active.length === 1 ? "" : "s"} — Claude is writing now`); kick(); }
    catch (e) { fail(e); }
    runBtn.classList.remove("busy"); await loadAll(); render();
  };
  m.querySelectorAll("[data-run]").forEach(el => el.onclick = async () => {
    el.disabled = true;
    try { await runAutomation(S.automations.find(a => a.id === el.dataset.run)); kick(); await loadAll(); render(); } catch (e) { fail(e); el.disabled = false; }
  });
  m.querySelectorAll("[data-toggle]").forEach(el => el.onchange = async () => {
    const { error } = await db.from("automations").update({ active: el.checked, next_run_at: null }).eq("id", el.dataset.toggle);
    if (error) return fail(error); toast(el.checked ? "Automation resumed" : "Automation paused"); kick(); await loadAll(); render();
  });
  m.querySelectorAll("[data-edit-auto]").forEach(el => el.onclick = () => autoForm(S.automations.find(a => a.id === el.dataset.editAuto)));
  m.querySelectorAll("[data-del-auto]").forEach(el => el.onclick = async () => {
    if (!confirm("Delete this automation? Posts it already made stay.")) return;
    const { error } = await db.from("automations").delete().eq("id", el.dataset.delAuto); if (error) return fail(error);
    toast("Automation deleted"); await loadAll(); render();
  });
  m.querySelectorAll("[data-edit-acc]").forEach(el => el.onclick = () => accForm(S.accounts.find(a => a.id === el.dataset.editAcc)));
  m.querySelectorAll("[data-auto-for]").forEach(el => el.onclick = () => autoForm({ account_id: el.dataset.autoFor }));
  m.querySelectorAll("[data-del-acc]").forEach(el => el.onclick = async () => {
    if (!confirm("Remove this account? Its automations and posts are deleted too.")) return;
    const { error } = await db.from("accounts").delete().eq("id", el.dataset.delAcc); if (error) return fail(error);
    toast("Account removed"); await loadAll(); render();
  });
  m.querySelectorAll("[data-filter]").forEach(el => el.onclick = () => { S.filter = el.dataset.filter; render(); });
  m.querySelectorAll("[data-week]").forEach(el => el.onclick = () => { S.weekOffset = +el.dataset.week === 0 ? 0 : S.weekOffset + +el.dataset.week; render(); });
  if (S.view === "settings") checkHealth();
  if (S.view === "admin") loadAdmin();
}

/* ---------- start ---------- */
(async () => {
  const { data } = await db.auth.getSession();
  if (!data.session) { $("#landing").classList.remove("hide"); if (location.hash === "#signup") setMode("up"); }
})();
