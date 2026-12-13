/* Autopilot dashboard — plain JS + Supabase. */
if (!window.supabase) {
  const m = document.getElementById("auth-msg");
  if (m) m.textContent = "The sign-in service could not load. Check your connection, then reload this page.";
  throw new Error("Supabase library did not load");
}
const db = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { library: [], user: null, profile: null, accounts: [], automations: [], posts: [], activity: [], keys: {}, health: {}, view: "dashboard", filter: "all", weekOffset: 0, watch: new Set(), rendering: false };
const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };

const ICON = {
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12 31 31 0 0 0 1 16.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15V9l5.7 3-5.7 3z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>',
  automations: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>',
  accounts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6"/></svg>',
  content: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v16H4z"/><path d="M4 9h16M9 4v16"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/></svg>',
  quick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  create: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  studio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z"/></svg>'
};
const FORMATS = { video: "Long video", short: "YouTube Short", reel: "Instagram Reel", post: "Instagram video post" };
const FORMATS_FOR = { youtube: ["short", "video"], instagram: ["reel", "post"] };
const SOURCES = {
  studio: ["Built-in 2D studio", "Free. Animated text video with music, made in your browser and uploaded for you."],
  library: ["My video library", "Videos you uploaded (made in Claude, Canva, CapCut…). Each run uses the next unused one."],
  drive: ["Google Drive folder", "Zapier takes the next ready video from the account's Drive folder."],
  ai: ["AI video tool", "The video prompt goes to your AI video tool's webhook; it sends the video back."],
  manual: ["I paste a link", "Everything is written for you; you add the video link before it posts."]
};
const WRITERS = {
  auto: ["Automatic", "Your Claude API key if saved, otherwise the free AI. Fully hands-off."],
  chat: ["My Claude chat", "Opens claude.ai with the prompt ready. You press Send and paste the reply back."]
};
const STATUS = {
  pending_generation: ["Queued", "info"], generating: ["Writing", "info"], waiting_chat: ["Write in Claude", "warn"],
  written: ["Written", "info"], routing: ["Written", "info"], ready_to_render: ["Ready to render", "warn"], rendering_video: ["Rendering video", "info"],
  rendering: ["AI making video", "info"], needs_video: ["Needs video", "warn"], review: ["Needs approval", "warn"], scheduled: ["Scheduled", "info"],
  publishing: ["Publishing", "info"], published: ["Published", "ok"], failed: ["Failed", "bad"]
};
const STAGES = [
  ["Writing", ["pending_generation", "generating", "written", "routing"], "progress"],
  ["Write in Claude", ["waiting_chat"], "attention"],
  ["Making video", ["ready_to_render", "rendering_video", "rendering", "needs_video"], "progress"],
  ["Needs approval", ["review"], "attention"],
  ["Scheduled", ["scheduled", "publishing"], "progress"],
  ["Published", ["published"], "published"]
];
const ATTENTION = ["waiting_chat", "needs_video", "review", "failed"];
const IN_PROGRESS = ["pending_generation", "generating", "written", "routing", "ready_to_render", "rendering_video", "rendering", "scheduled", "publishing"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
const SAMPLE = {
  post: { format: "short", title: "₹5,000 a month for 10 years #shorts", thumbnail_text: "SIP vs FD",
    scenes: [{ heading: "Most people pick the FD", body: "It feels safe. But inflation quietly eats around 6% a year." },
      { heading: "₹5,000 a month in an SIP", body: "At a 12% average return, 10 years grows to about ₹11.6 lakh." },
      { heading: "The same money in an FD", body: "At 7% you end near ₹8.7 lakh, and that's before tax." },
      { heading: "Start small, start today", body: "Time in the market beats timing the market." }] },
  account: { platform: "youtube", name: "Money Minutes", handle: "@moneyminutes" }
};

const plat = (p, sm) => `<span class="plat ${p || "youtube"} ${sm ? "sm" : ""}" title="${p === "instagram" ? "Instagram" : "YouTube"}">${ICON[p] || ICON.youtube}</span>`;
const pill = s => { const [l, c] = STATUS[s] || [s, ""]; return `<span class="pill ${c}">${esc(l)}</span>`; };
const acct = id => S.accounts.find(a => a.id === id) || {};
const autoOf = id => S.automations.find(a => a.id === id) || {};
const fmtDate = d => d ? new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
const ago = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago"; return Math.floor(s / 86400) + " d ago"; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const writerReady = () => S.keys.claude || S.health.free_ai || S.health.claude_fallback;

function toast(msg, bad) {
  const t = document.createElement("div"); t.className = "toast" + (bad ? " bad" : ""); t.textContent = msg;
  $("#toasts").appendChild(t); setTimeout(() => t.remove(), bad ? 6500 : 3400);
}
const fail = e => { console.error(e); toast(e?.message || String(e), true); };
const kick = () => fetch("/api/kick", { method: "POST" }).catch(() => {});

/* ---------- theme ---------- */
try { const t = localStorage.getItem("theme"); if (t) document.documentElement.dataset.theme = t; } catch (_) {}
$("#theme").onclick = () => {
  const d = document.documentElement.dataset.theme, dark = d ? d === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("theme", document.documentElement.dataset.theme); } catch (_) {}
};

/* ---------- auth ---------- */
let mode = "in", heroPreview;
function setMode(m) {
  mode = m;
  $("#tab-in").classList.toggle("on", m === "in"); $("#tab-up").classList.toggle("on", m === "up");
  $("#auth-title").textContent = m === "in" ? "Sign in" : "Create your account";
  $("#auth-sub").textContent = m === "in" ? "Welcome back. Your automations are waiting." : "Free to set up. Works without any API key.";
  $("#auth-btn").textContent = m === "in" ? "Sign in" : "Create account";
  $("#pw").autocomplete = m === "in" ? "current-password" : "new-password";
  $("#auth-msg").textContent = "";
}
$("#tab-in").onclick = () => setMode("in");
$("#tab-up").onclick = () => setMode("up");
$$(".cta-up").forEach(b => b.addEventListener("click", () => setMode("up")));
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
document.addEventListener("click", e => { const s = $("#side"); if (s.classList.contains("open") && !s.contains(e.target) && !e.target.closest("#menu,#tab-more")) s.classList.remove("open"); });

function showLanding() {
  document.documentElement.classList.remove("has-session");
  $("#app").classList.add("hide"); $("#landing").classList.remove("hide");
  window.startLanding && window.startLanding();
}
db.auth.onAuthStateChange(async (ev, session) => {
  if (ev === "PASSWORD_RECOVERY") return resetPasswordModal();
  if (session?.user && S.user?.id === session.user.id) return;
  S.user = session?.user || null;
  if (!S.user) return showLanding();
  window.stopLanding && window.stopLanding();
  $("#landing").classList.add("hide"); $("#app").classList.remove("hide");
  $("#who").textContent = S.user.email;
  renderNav();
  fetch("/api/health").then(r => r.json()).then(h => { S.health = h; if (S.view === "dashboard" || S.view === "settings") render(); }).catch(() => {});
  try { await loadAll(); } catch (e) { S.schemaError = e.message || String(e); }
  route();
});

/* ---------- data ---------- */
async function loadAll() {
  const [p, a, au, po, ac, k, lib] = await Promise.all([
    db.from("profiles").select("*").eq("id", S.user.id).maybeSingle(),
    db.from("accounts").select("*").eq("user_id", S.user.id).order("created_at"),
    db.from("automations").select("*").eq("user_id", S.user.id).order("created_at"),
    db.from("posts").select("*").eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(300),
    db.from("activity").select("*").eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(80),
    db.rpc("settings_status"),
    db.from("library_videos").select("*").eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(500)
  ]);
  const err = [a, au, po].find(r => r.error);
  S.schemaError = err ? err.error.message : null;
  S.profile = p.data; S.accounts = a.data || []; S.automations = au.data || []; S.posts = po.data || []; S.activity = ac.data || []; S.keys = k.data || {}; S.library = lib.data || [];
  if (lib.error && !S.schemaError) S.schemaError = lib.error.message;
  renderNav();
  pumpRender();
}
let lastPoll = 0;
setInterval(async () => {
  if (!S.user || document.hidden || $(".modal-bg")) return;
  const watching = [...S.watch].some(id => IN_PROGRESS.includes(S.posts.find(p => p.id === id)?.status));
  if (!watching && Date.now() - lastPoll < 15000) return;
  lastPoll = Date.now();
  await loadAll(); if (!$("#studio-stage,#create-page")) render();
}, 4000);

/* ---------- routing ---------- */
const VIEWS = ["dashboard", "quick", "create", "automations", "accounts", "content", "studio", "library", "calendar", "activity", "guide", "settings", "admin"];
const LABEL = { dashboard: "Dashboard", automations: "Automations", accounts: "Accounts", content: "Content", quick: "Quick video", create: "Create video", studio: "Render queue", library: "Video library", calendar: "Calendar", activity: "Activity", guide: "How it works", settings: "Settings", admin: "Admin" };
window.addEventListener("hashchange", route);
function route() {
  if (!S.user) return;
  const h = location.hash.slice(1);
  S.view = VIEWS.includes(h) ? h : "dashboard";
  if (S.view === "admin" && S.profile?.role !== "admin") S.view = "dashboard";
  $("#side").classList.remove("open");
  if (!location.hash.startsWith("#reset")) closeModal();
  stopPreview(); renderNav(); render(); window.scrollTo(0, 0);
}
function renderNav() {
  const attention = S.posts.filter(p => ATTENTION.includes(p.status)).length;
  const toRender = S.posts.filter(p => p.status === "ready_to_render").length;
  const counts = { automations: [S.automations.filter(a => a.active).length], accounts: [S.accounts.length], content: [attention, "alert"], studio: [toRender, "alert"] };
  $("#nav").innerHTML = VIEWS.filter(v => v !== "admin" || S.profile?.role === "admin").map(v => {
    const [n, cls] = counts[v] || [];
    return `${v === "guide" ? '<div style="height:10px"></div>' : ""}<a href="#${v}" class="${S.view === v ? "on" : ""}" title="${LABEL[v]}">${ICON[v]}${LABEL[v]}${n ? `<span class="count ${cls || ""}">${n}</span>` : ""}</a>`;
  }).join("");
  const tabs = [["dashboard", "Home"], ["quick", "Quick"], ["create", "Create"], ["content", "Content"]];
  const more = !tabs.some(([v]) => v === S.view);
  $("#tabbar").innerHTML = tabs.map(([v, l]) => { const [n] = counts[v] || []; return `<a href="#${v}" class="${S.view === v ? "on" : ""}">${ICON[v]}${l}${n && v !== "automations" ? `<span class="count">${n}</span>` : ""}</a>`; }).join("") +
    `<button type="button" id="tab-more" class="${more ? "on" : ""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>More</button>`;
  $("#tab-more").onclick = () => $("#side").classList.add("open");
}
function render() {
  const fn = { dashboard: vDashboard, automations: vAutomations, accounts: vAccounts, content: vContent, quick: vQuick, create: vCreate, studio: vStudio, library: vLibrary, calendar: vCalendar, activity: vActivity, guide: vGuide, settings: vSettings, admin: vAdmin }[S.view];
  $("#main").innerHTML = (S.schemaError ? `<div class="notice warn"><b>Database not ready.</b> Run the newest <code>schema.sql</code> in Supabase → SQL Editor, then reload. (${esc(S.schemaError)})</div>` : "") + fn();
  bind();
}
const head = (title, sub, actions = "") => `<div class="page-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div><div class="row">${actions}</div></div>`;

/* ---------- dashboard ---------- */
function vDashboard() {
  const today = new Date().toDateString(), active = S.automations.filter(a => a.active);
  const pubToday = S.posts.filter(p => p.status === "published" && new Date(p.updated_at || p.created_at).toDateString() === today).length;
  const attention = S.posts.filter(p => ATTENTION.includes(p.status));
  const next = active.filter(a => a.next_run_at).sort((a, b) => new Date(a.next_run_at) - new Date(b.next_run_at)).slice(0, 5);
  const setup = [
    [writerReady(), "Choose how posts are written", "The free AI works with no key. A Claude API key gives the best quality.", "#settings"],
    [S.accounts.length, "Add a YouTube channel or Instagram account", "Name, niche and language for each one.", "#accounts"],
    [S.keys.zapier || S.accounts.some(a => a.zapier_hook), "Connect uploading with Zapier", "One Zap per account. The steps are in How it works.", "#guide"],
    [S.automations.length, "Create your first automation", "What to post, where, and when.", "#automations"]
  ];
  const done = setup.filter(s => s[0]).length;
  const watched = S.posts.filter(p => S.watch.has(p.id));
  const accN = new Set(active.map(a => a.account_id)).size;
  return head(`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}`, new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })) + `
  ${done < 4 ? `<div class="panel" style="margin-bottom:18px"><div class="panel-h"><h3>Get set up</h3><span class="small muted">${done} of 4 done</span></div><div class="list">
    ${setup.map(([ok, t, d, href]) => `<a href="${href}" class="item clickable" style="text-decoration:none;color:inherit"><span class="pill ${ok ? "ok" : ""}">${ok ? "Done" : "To do"}</span><div><div class="t">${t}</div><div class="s">${d}</div></div><span class="small muted">Open</span></a>`).join("")}</div></div>` : ""}
  ${(() => { const w = S.posts.filter(p => p.status === "waiting_chat").length; return w ? `<div class="callout" style="align-items:center;border-color:#f0d9a2"><span class="plat youtube" style="background:var(--warn)">${ICON.content}</span><div style="flex:1"><b>${plural(w, "post")} waiting to be written in your Claude chat</b><div class="small muted">One click opens Claude with all of them in one message. Press Send, then paste the reply back once.</div></div><button class="btn" data-act="batch-chat">Write all in Claude</button></div>` : ""; })()}
  <section class="onair">
    <button class="tally" id="run-today" ${active.length ? "" : "disabled"} aria-label="Run all active automations now"><span class="big">${active.length}</span>Run today</button>
    <div><h2 style="color:#fff">One press runs everything</h2>
      <p>${active.length ? `Starts all ${plural(active.length, "automation")} on ${plural(accN, "account")} right now: AI writes each post, the studio renders the video in this tab, and it publishes.` : "Create an automation first, then this button runs all of them at once."} Automations also run on their own every scheduled day.</p>
      ${watched.length ? `<div class="run-list">${watched.map(p => `<div class="run-row" data-post="${p.id}">${plat(acct(p.account_id).platform, 1)}<span>${esc(p.title || autoOf(p.automation_id).name || "New post")}</span>${pill(p.status)}</div>`).join("")}</div>` : ""}
    </div>
  </section>
  <div class="pipeline">${STAGES.map(([l, sts, f]) => { const n = S.posts.filter(p => sts.includes(p.status)).length; return `<a href="#content" data-filter-go="${f}" class="${n && f === "attention" ? "hot" : ""}"><div class="n">${n}</div><div class="l">${l}</div></a>`; }).join("")}</div>
  <div class="grid g4" style="margin-bottom:18px">
    <div class="panel stat"><div class="n">${S.accounts.length}</div><div class="l">Accounts</div></div>
    <div class="panel stat"><div class="n">${active.length}</div><div class="l">Automations on</div></div>
    <div class="panel stat"><div class="n">${pubToday}</div><div class="l">Published today</div></div>
    <div class="panel stat"><div class="n">${S.posts.filter(p => p.status === "published").length}</div><div class="l">Published all time</div></div>
  </div>
  <div class="grid g2">
    <div class="panel"><div class="panel-h"><h3>Needs you</h3><a href="#content" data-filter-go="attention" class="small">Open all</a></div>
      <div class="list">${attention.slice(0, 6).map(postRow).join("") || `<div class="empty"><b>Nothing waiting</b>Posts to write in Claude, approve, give a video, or retry show up here.</div>`}</div></div>
    <div class="panel"><div class="panel-h"><h3>Next scheduled runs</h3><a href="#automations" class="small">All automations</a></div>
      <div class="list">${next.map(a => { const ac = acct(a.account_id); return `<div class="item">${plat(ac.platform)}<div style="min-width:0"><div class="t">${esc(a.name)}</div><div class="s">${esc(ac.name)} · ${FORMATS[a.format]}</div></div><div class="small">${fmtDate(a.next_run_at)}</div></div>`; }).join("") || `<div class="empty"><b>No runs scheduled</b>Turn on an automation and its next run shows here within a minute.</div>`}</div></div>
  </div>
  <div class="panel" style="margin-top:16px"><div class="panel-h"><h3>Latest activity</h3><a href="#activity" class="small">See all</a></div><div class="list feed">${feed(S.activity.slice(0, 6))}</div></div>`;
}
function feed(rows) {
  return rows.map(r => `<div class="item"><span class="dot ${r.level}"></span><div>${esc(r.message)}</div><div class="small muted">${ago(r.created_at)}</div></div>`).join("")
    || `<div class="empty"><b>No activity yet</b>Every step (written, rendered, published, failed) is logged here.</div>`;
}
function postRow(p) {
  const a = acct(p.account_id);
  return `<div class="item clickable" data-post="${p.id}">${plat(a.platform)}<div style="min-width:0"><div class="t">${esc(p.title || p.prompt || "Untitled")}</div><div class="s">${esc(a.name || "No account")} · ${FORMATS[p.format] || p.format} · ${fmtDate(p.publish_at || p.created_at)}${p.error ? ` · <span class="bad-txt">${esc(p.error.slice(0, 90))}</span>` : ""}</div></div><div class="actions row">${pill(p.status)}</div></div>`;
}

/* ---------- automations ---------- */
function vAutomations() {
  return head("Automations", "Each automation posts one kind of content to one account on a schedule. Make as many as you want, for as many accounts as you want.",
    `<button class="btn" data-act="new-auto">New automation</button>`) +
    (S.accounts.length ? "" : `<div class="callout">${plat("youtube")}<div><b>Add an account first.</b><div class="small muted">Automations post to an account. <a href="#accounts">Add a YouTube channel or Instagram account</a>.</div></div></div>`) +
    `<div class="grid g2">${S.automations.map(autoCard).join("") || `<div class="panel empty" style="grid-column:1/-1"><b>No automations yet</b>Example: “Daily finance Short at 6 pm on my YouTube channel”.<br><br><button class="btn" data-act="new-auto">Create automation</button></div>`}</div>`;
}
function autoCard(a) {
  const ac = acct(a.account_id), made = S.posts.filter(p => p.automation_id === a.id), pub = made.filter(p => p.status === "published").length;
  return `<div class="panel auto ${ac.platform} ${a.active ? "" : "off"}">
    <div class="spread"><div class="row" style="min-width:0">${plat(ac.platform)}<div style="min-width:0"><h3>${esc(a.name)}</h3><div class="small muted">${esc(ac.name || "Missing account")} · ${FORMATS[a.format]}</div></div></div>
      <label class="switch" title="${a.active ? "Pause" : "Turn on"}"><input type="checkbox" data-toggle="${a.id}" ${a.active ? "checked" : ""} aria-label="Automation on"><span></span></label></div>
    <div class="small">${esc((a.topic || "").slice(0, 180))}</div>
    <div class="small muted">${a.days.length === 7 ? "Every day" : a.days.map(d => DAYS[d]).join(", ")} at ${esc(a.run_time)} (${esc(a.timezone)})</div>
    <div class="row small"><span class="tag">${plural(a.per_run, "post")} per run</span><span class="tag">Writer: ${WRITERS[a.writer || "auto"][0]}</span><span class="tag">Video: ${(SOURCES[a.video_source] || SOURCES.studio)[0]}</span><span class="tag">${a.approval === "review" ? "I approve first" : "Posts automatically"}</span></div>
    <div class="spread small"><span class="muted">${a.active ? (a.next_run_at ? "Next run " + fmtDate(a.next_run_at) : "Scheduling…") : "Paused"} · ${made.length} made, ${pub} published</span>
      <span class="row"><button class="btn sm" data-run="${a.id}">Run now</button><button class="btn ghost sm" data-edit-auto="${a.id}">Edit</button><button class="btn ghost sm" data-dup-auto="${a.id}" title="Make a paused copy">Copy</button><button class="btn danger sm" data-del-auto="${a.id}">Delete</button></span></div>
  </div>`;
}
const radios = (name, map, cur) => `<div class="choices">${Object.entries(map).map(([k, [t, d]]) => `<label class="choice"><input type="radio" name="${name}" value="${k}" ${cur === k ? "checked" : ""}><b>${t}</b><span>${d}</span></label>`).join("")}</div>`;
const themePicker = (name, cur) => `<div class="swatches">${Object.entries(Studio.THEMES).map(([k, t]) => `<label class="swatch"><input type="radio" name="${name}" value="${k}" ${cur === k ? "checked" : ""}><i style="background:linear-gradient(135deg,${t.bg[0]},${t.bg[1]});box-shadow:inset -14px -14px 0 -8px ${t.accent}"></i>${t.name}</label>`).join("")}</div>`;
function autoForm(a = {}) {
  if (!S.accounts.length) { toast("Add an account first.", true); location.hash = "accounts"; return; }
  const days = a.days || [0, 1, 2, 3, 4, 5, 6];
  modal(a.id ? "Edit automation" : "New automation", `
    ${a.id ? "" : `<div class="field tpl"><label for="f-tpl">Start from a template</label><select id="f-tpl"><option value="">Blank — I'll fill it in</option>${(window.TEMPLATES || []).map(t => `<option value="${t.id}">${esc(t.name)} · ${t.platform === "youtube" ? "YouTube" : "Instagram"} ${FORMATS[t.format]}</option>`).join("")}</select><div class="hint">Fills in a topic, style, look and schedule. Change anything you like.</div></div>`}
    <div class="form-sec"><h4><span class="n">1</span>Where it posts</h4>
      <div class="field"><label for="f-name">Automation name</label><input id="f-name" required value="${esc(a.name || "")}" placeholder="Daily finance Short"></div>
      <div class="grid g2">
        <div class="field"><label for="f-acc">Account</label><select id="f-acc">${S.accounts.map(x => `<option value="${x.id}" ${x.id === a.account_id ? "selected" : ""}>${x.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(x.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="f-fmt">Post type</label><select id="f-fmt"></select></div>
      </div></div>
    <div class="form-sec"><h4><span class="n">2</span>What it posts about</h4>
      <div class="field"><label for="f-topic">Topic or brief</label><textarea id="f-topic" required placeholder="One money tip for young Indians earning their first salary. Use real rupee numbers.">${esc(a.topic || "")}</textarea><div class="hint">A fresh angle on this is written every run.</div></div>
      <div class="grid g2">
        <div class="field"><label for="f-style">Style and tone <span class="muted">(optional)</span></label><input id="f-style" value="${esc(a.style || "")}" placeholder="Energetic, Hinglish, short sentences"></div>
        <div class="field"><label for="f-cta">Call to action <span class="muted">(optional)</span></label><input id="f-cta" value="${esc(a.cta || "")}" placeholder="Follow for daily money tips"></div>
      </div></div>
    <div class="form-sec"><h4><span class="n">3</span>Who writes it</h4>${radios("f-writer", WRITERS, a.writer || "auto")}<div style="height:14px"></div></div>
    <div class="form-sec"><h4><span class="n">4</span>Where the video comes from</h4>${radios("f-src", SOURCES, a.video_source || "studio")}
      <div id="lib-note" class="notice hide" style="margin:14px 0 0"></div><div id="studio-opts" style="margin-top:14px"><label>Video look</label>${themePicker("f-theme", a.theme || "midnight")}
        <label class="check" style="margin-top:10px"><input type="checkbox" id="f-music" ${a.music !== false ? "checked" : ""}> Add soft background music</label></div><div style="height:14px"></div></div>
    <div class="form-sec"><h4><span class="n">5</span>When it runs</h4>
      <div class="field"><label>Days</label><div class="days">${DAYS.map((d, i) => `<label><input type="checkbox" name="f-day" value="${i}" ${days.includes(i) ? "checked" : ""}>${d}</label>`).join("")}</div></div>
      <div class="grid g3">
        <div class="field"><label for="f-time">Time</label><input id="f-time" type="time" value="${esc(a.run_time || "09:00")}"></div>
        <div class="field"><label for="f-tz">Time zone</label><input id="f-tz" value="${esc(a.timezone || TZ)}" list="tzs"><datalist id="tzs">${(Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : [TZ]).map(z => `<option value="${z}">`).join("")}</datalist></div>
        <div class="field"><label for="f-per">Posts per run</label><input id="f-per" type="number" min="1" max="10" value="${a.per_run || 1}"></div>
      </div></div>
    <div class="form-sec"><h4><span class="n">6</span>Before it publishes</h4>${radios("f-appr", { auto: ["Post automatically", "Goes live as soon as the video is ready."], review: ["Let me approve first", "Waits in Needs approval until you check it."] }, a.approval || "auto")}</div>`,
    async () => {
      const val = n => document.querySelector(`[name=${n}]:checked`)?.value;
      const row = {
        name: $("#f-name").value.trim(), account_id: $("#f-acc").value, format: $("#f-fmt").value, topic: $("#f-topic").value.trim(),
        style: $("#f-style").value.trim() || null, cta: $("#f-cta").value.trim() || null, writer: val("f-writer"),
        video_source: val("f-src"), theme: val("f-theme") || "midnight", music: $("#f-music").checked, approval: val("f-appr"),
        days: $$("[name=f-day]:checked").map(x => +x.value), run_time: $("#f-time").value || "09:00",
        timezone: $("#f-tz").value.trim() || TZ, per_run: Math.min(10, Math.max(1, +$("#f-per").value || 1)), next_run_at: null
      };
      if (!row.name || !row.topic) throw new Error("Give it a name and a topic.");
      if (!row.days.length) throw new Error("Pick at least one day.");
      try { new Intl.DateTimeFormat("en", { timeZone: row.timezone }); } catch { throw new Error("Unknown time zone: " + row.timezone); }
      const { error } = a.id ? await db.from("automations").update(row).eq("id", a.id) : await db.from("automations").insert(row);
      if (error) throw error;
      toast(a.id ? "Automation saved" : "Automation created"); kick();
    }, a.id ? "Save automation" : "Create automation", true);
  const setFormats = () => {
    const p = acct($("#f-acc").value).platform || "youtube";
    $("#f-fmt").innerHTML = FORMATS_FOR[p].map(f => `<option value="${f}" ${f === a.format ? "selected" : ""}>${FORMATS[f]}</option>`).join("");
  };
  const studioOpts = () => {
    const src = document.querySelector("[name=f-src]:checked").value;
    $("#studio-opts").classList.toggle("hide", src !== "studio");
    $("#lib-note").classList.toggle("hide", src !== "library");
    const n = S.library.filter(v => !v.post_id && (!v.account_id || v.account_id === $("#f-acc").value)).length;
    $("#lib-note").innerHTML = `${plural(n, "unused video")} in the library for this account. <a href="#library">Upload more</a>`;
  };
  $("#f-acc").onchange = () => { setFormats(); studioOpts(); }; setFormats();
  $("#f-tpl") && ($("#f-tpl").onchange = e => {
    const t = (window.TEMPLATES || []).find(x => x.id === e.target.value); if (!t) return;
    const acc = S.accounts.find(x => x.platform === t.platform);
    if (acc) { $("#f-acc").value = acc.id; setFormats(); } else toast(`Add a ${t.platform === "youtube" ? "YouTube channel" : "Instagram account"} to use this template fully.`, true);
    $("#f-fmt").value = t.format; if ($("#f-fmt").value !== t.format) setFormats();
    if (!$("#f-name").value) $("#f-name").value = t.name;
    $("#f-topic").value = t.topic; $("#f-style").value = t.style; $("#f-cta").value = t.cta; $("#f-time").value = t.time; $("#f-per").value = t.per;
    $$("[name=f-day]").forEach(c => c.checked = t.days.includes(+c.value));
    const th = document.querySelector(`[name=f-theme][value=${t.theme}]`); if (th) th.checked = true;
    studioOpts();
  });
  $$("[name=f-src]").forEach(r => r.onchange = studioOpts); studioOpts();
}
async function runAutomation(a, silent) {
  const rows = Array.from({ length: a.per_run || 1 }, () => ({
    account_id: a.account_id, automation_id: a.id, format: a.format, prompt: a.topic, video_source: a.video_source || "studio",
    writer: a.writer || "auto", theme: a.theme || "midnight", music: a.music !== false,
    needs_review: a.approval === "review", publish_at: new Date().toISOString(), status: "pending_generation"
  }));
  const { data, error } = await db.from("posts").insert(rows).select("id");
  if (error) throw error;
  (data || []).forEach(r => S.watch.add(r.id));
  await db.from("automations").update({ last_run_at: new Date().toISOString() }).eq("id", a.id);
  if (!silent) toast(`“${a.name}” started — ${a.writer === "chat" ? "open Content to write it in Claude" : "writing now"}`);
}

/* ---------- accounts ---------- */
function vAccounts() {
  return head("Accounts", "Every YouTube channel and Instagram account you run. Each can upload through its own Zap and use its own Drive folder.",
    `<button class="btn ghost" data-act="new-acc" data-p="instagram">Add Instagram</button><button class="btn" data-act="new-acc" data-p="youtube">Add YouTube channel</button>`) +
    `<div class="grid g3">${S.accounts.map(a => {
      const n = S.automations.filter(x => x.account_id === a.id).length, pub = S.posts.filter(p => p.account_id === a.id && p.status === "published").length;
      return `<div class="panel acct"><div class="acct-top">${plat(a.platform)}<div style="min-width:0"><div class="t">${esc(a.name)}</div><div class="small muted">${esc(a.handle || (a.platform === "youtube" ? "YouTube channel" : "Instagram account"))}</div></div></div>
      <dl><dt>Login email</dt><dd>${esc(a.email || "—")}</dd><dt>Niche</dt><dd>${esc(a.niche || "—")}</dd><dt>Language</dt><dd>${esc(a.language || "English")}</dd>
      <dt>Uploads</dt><dd>${a.zapier_hook ? '<span class="ok-txt">Own Zap connected</span>' : S.keys.zapier ? "Default Zap" : '<span class="bad-txt">Not connected</span>'}</dd>
      <dt>Drive</dt><dd>${a.drive_folder ? `<a href="${esc(a.drive_folder)}" target="_blank" rel="noopener">Open folder</a>` : "—"}</dd>
      <dt>Posts</dt><dd>${plural(n, "automation")}, ${pub} published</dd></dl>
      <div class="row"><button class="btn sm" data-auto-for="${a.id}">New automation</button><button class="btn ghost sm" data-edit-acc="${a.id}">Edit</button><button class="btn danger sm" data-del-acc="${a.id}">Remove</button></div></div>`;
    }).join("") || `<div class="panel empty" style="grid-column:1/-1"><b>No accounts yet</b>Add each YouTube channel and Instagram account you want to run.<br><br><button class="btn" data-act="new-acc" data-p="youtube">Add YouTube channel</button></div>`}</div>`;
}
function accForm(a = {}, platform) {
  const p = a.platform || platform || "youtube", yt = p === "youtube";
  modal(a.id ? "Edit account" : yt ? "Add YouTube channel" : "Add Instagram account", `
    <div class="callout">${plat(p)}<div class="small">Autopilot never asks for your ${yt ? "Google" : "Instagram"} password. You sign in to ${yt ? "YouTube" : "Instagram"} once inside Zapier, and paste that Zap's webhook here so posts go to the right account.${yt ? "" : " Instagram must be a Business or Creator account linked to a Facebook Page."}</div></div>
    <div class="grid g2">
      <div class="field"><label for="a-name">${yt ? "Channel name" : "Account name"}</label><input id="a-name" required value="${esc(a.name || "")}" placeholder="${yt ? "Money Minutes" : "moneyminutes.in"}"></div>
      <div class="field"><label for="a-handle">Handle</label><input id="a-handle" value="${esc(a.handle || "")}" placeholder="@moneyminutes"><div class="hint">Shown as a watermark on studio videos.</div></div>
    </div>
    <div class="grid g2">
      <div class="field"><label for="a-email">Login email</label><input id="a-email" type="email" value="${esc(a.email || "")}" placeholder="channel@gmail.com"><div class="hint">For your reference: which login the Zap uses.</div></div>
      <div class="field"><label for="a-lang">Language</label><input id="a-lang" value="${esc(a.language || "English")}" placeholder="English, Hindi, Telugu…"></div>
    </div>
    <div class="field"><label for="a-niche">Niche</label><input id="a-niche" value="${esc(a.niche || "")}" placeholder="Personal finance for India"></div>
    <div class="field"><label for="a-aud">Audience <span class="muted">(optional)</span></label><input id="a-aud" value="${esc(a.audience || "")}" placeholder="18–30, first job, watches on mobile"></div>
    <div class="field"><label for="a-hook">Zapier webhook for this account</label><input id="a-hook" value="${esc(a.zapier_hook || "")}" placeholder="https://hooks.zapier.com/hooks/catch/…"><div class="hint">Empty = use the default from Settings. Setup steps are in <a href="#guide">How it works</a>.</div></div>
    <div class="field"><label for="a-drive">Google Drive folder <span class="muted">(optional)</span></label><input id="a-drive" value="${esc(a.drive_folder || "")}" placeholder="https://drive.google.com/drive/folders/…"><div class="hint">Only needed for automations that take videos from Drive.</div></div>
    <label class="check"><input type="checkbox" id="a-notify" ${a.notify !== false ? "checked" : ""}> Email me when this account publishes or something fails</label>`,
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
const GROUPS = { all: () => true, attention: p => ATTENTION.includes(p.status), progress: p => IN_PROGRESS.includes(p.status), published: p => p.status === "published" };
function vContent() {
  const names = { all: "All", attention: "Needs you", progress: "In progress", published: "Published" };
  const list = S.posts.filter(GROUPS[S.filter] || GROUPS.all);
  return head("Content", "Every post from idea to published. Click one to read the script, edit it, approve it or retry.", `<button class="btn" data-act="new-post">Write one post</button>`) +
    `<div class="filters">${Object.keys(names).map(k => `<button data-filter="${k}" class="${S.filter === k ? "on" : ""}">${names[k]} (${S.posts.filter(GROUPS[k]).length})</button>`).join("")}</div>
    <div class="panel"><div class="list">${list.map(postRow).join("") || `<div class="empty"><b>Nothing here</b>Run an automation or write one post to fill this list.</div>`}</div></div>`;
}
function newPostForm() {
  if (!S.accounts.length) { toast("Add an account first.", true); location.hash = "accounts"; return; }
  modal("Write one post", `
    <div class="grid g2"><div class="field"><label for="n-acc">Account</label><select id="n-acc">${S.accounts.map(x => `<option value="${x.id}">${x.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(x.name)}</option>`).join("")}</select></div>
    <div class="field"><label for="n-fmt">Post type</label><select id="n-fmt"></select></div></div>
    <div class="field"><label for="n-prompt">Idea</label><textarea id="n-prompt" required placeholder="Why SIPs beat FDs over 10 years, with a ₹5,000/month example"></textarea></div>
    <div class="field"><label>Who writes it</label>${radios("n-writer", WRITERS, "auto")}</div>
    <div class="field"><label>Video</label>${radios("n-src", SOURCES, "studio")}</div>
    <div class="field" id="n-url-f"><label for="n-url">Video link <span class="muted">(if you already have it)</span></label><input id="n-url" placeholder="https://…">
      ${S.library.length ? `<select id="n-lib" style="margin-top:8px"><option value="">…or choose a video from my library</option>${S.library.map(v => `<option value="${v.id}">${esc(v.name)}${v.post_id ? " (already used)" : ""}</option>`).join("")}</select>` : ""}</div>
    <div class="grid g2"><div class="field"><label for="n-when">Publish at</label><input id="n-when" type="datetime-local"><div class="hint">Empty = as soon as it's ready.</div></div>
    <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" id="n-rev"> Let me approve first</label></div></div>`,
    async () => {
      const when = $("#n-when").value, val = n => document.querySelector(`[name=${n}]:checked`).value;
      const row = { account_id: $("#n-acc").value, format: $("#n-fmt").value, prompt: $("#n-prompt").value.trim(), video_source: val("n-src"), writer: val("n-writer"),
        video_url: $("#n-url").value.trim() || S.library.find(v => v.id === $("#n-lib")?.value)?.url || null, needs_review: $("#n-rev").checked, publish_at: when ? new Date(when).toISOString() : null, status: "pending_generation" };
      if (!row.prompt) throw new Error("Write the idea first.");
      const { data, error } = await db.from("posts").insert(row).select("id"); if (error) throw error;
      data?.forEach(r => S.watch.add(r.id));
      toast(row.writer === "chat" ? "Added — open it in a moment to write in Claude" : "Queued — writing now"); kick();
    }, "Create post", true);
  const setF = () => { const p = acct($("#n-acc").value).platform; $("#n-fmt").innerHTML = FORMATS_FOR[p].map(f => `<option value="${f}">${FORMATS[f]}</option>`).join(""); };
  $("#n-acc").onchange = setF; setF();
}
function chatPanel(p) {
  return `<div class="callout" style="display:block"><h3 style="margin-bottom:6px">Write this in your Claude chat</h3>
    <ol class="steps small" style="margin-top:12px">
      <li><b>Open Claude.</b> The prompt is filled in and also copied. If the box is empty, paste it with <span class="kbd">Ctrl</span>+<span class="kbd">V</span>.<div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-chat-open>Open in Claude</button><button type="button" class="btn ghost sm" data-chat-copy>Copy prompt</button></div></li>
      <li><b>Press Send</b> and wait for Claude's answer.</li>
      <li><b>Copy Claude's whole reply</b> and paste it here.<textarea id="chat-reply" rows="5" placeholder='{"title": "…", "description": "…", …}' style="margin-top:8px"></textarea><button type="button" class="btn sm" data-chat-import style="margin-top:8px">Use this reply</button></li>
    </ol></div>`;
}
function postDetail(id) {
  const p = S.posts.find(x => x.id === id); if (!p) return;
  const a = acct(p.account_id), au = autoOf(p.automation_id), editable = !["generating", "publishing", "rendering_video", "routing"].includes(p.status);
  const local = p.publish_at ? new Date(new Date(p.publish_at) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
  const actions = [];
  if (p.status === "review") actions.push(`<button type="button" class="btn" data-pa="approve">Approve and schedule</button>`);
  if (p.status === "ready_to_render") actions.push(`<button type="button" class="btn" data-pa="render">Render video now</button>`);
  if (p.status === "failed") actions.push(`<button type="button" class="btn" data-pa="retry">Retry</button>`);
  if (p.status === "failed" || (p.status === "review" && p.writer !== "chat")) actions.push(`<button type="button" class="btn ghost" data-pa="chat">Write in Claude chat instead</button>`);
  if (["review", "scheduled", "failed", "needs_video", "published", "ready_to_render"].includes(p.status) && p.prompt) actions.push(`<button type="button" class="btn ghost" data-pa="rewrite">Rewrite</button>`);
  if (p.title && p.video_source === "studio" && ["review", "scheduled", "failed", "published"].includes(p.status)) actions.push(`<button type="button" class="btn ghost" data-pa="rerender">Re-render video</button>`);
  if (["scheduled", "review", "needs_video"].includes(p.status)) actions.push(`<button type="button" class="btn ghost" data-pa="now">Publish now</button>`);
  modal(`${a.platform === "instagram" ? "Instagram" : "YouTube"} · ${esc(a.name || "")}`, `
    <div class="spread" style="margin-bottom:14px"><div class="row">${pill(p.status)}<span class="small muted">${FORMATS[p.format] || p.format} · ${(SOURCES[p.video_source] || SOURCES.studio)[0]}${au.name ? " · " + esc(au.name) : ""}</span></div>
      ${p.published_url ? `<a href="${esc(p.published_url)}" target="_blank" rel="noopener">View live post</a>` : ""}</div>
    ${p.error ? `<div class="notice warn">${esc(p.error)}</div>` : ""}
    ${actions.length ? `<div class="row" style="margin-bottom:16px">${actions.join("")}</div>` : ""}
    ${p.status === "waiting_chat" ? chatPanel(p) : ""}
    <div class="field"><label>Idea</label><div class="small">${esc(p.prompt || "—")}</div></div>
    ${p.video_url ? `<div class="field"><label>Video</label>${/\.(mp4|webm)(\?|$)/.test(p.video_url) ? `<video src="${esc(p.video_url)}" controls style="max-width:100%;max-height:360px;border-radius:8px;background:#000"></video>` : `<a href="${esc(p.video_url)}" target="_blank" rel="noopener">Open video link</a>`}</div>` : ""}
    <div class="field"><label for="p-title">Title</label><input id="p-title" value="${esc(p.title || "")}" ${editable ? "" : "disabled"}></div>
    <div class="field"><label for="p-desc">Description / caption</label><textarea id="p-desc" rows="6" ${editable ? "" : "disabled"}>${esc(p.description || "")}</textarea></div>
    <div class="grid g2">
      <div class="field"><label for="p-tags">Tags</label><input id="p-tags" value="${esc((p.tags || []).join(", "))}" ${editable ? "" : "disabled"}></div>
      <div class="field"><label for="p-hash">Hashtags</label><input id="p-hash" value="${esc((p.hashtags || []).join(" "))}" ${editable ? "" : "disabled"}></div>
    </div>
    <div class="field"><label for="p-pin">Pinned comment</label><input id="p-pin" value="${esc(p.pinned_comment || "")}" ${editable ? "" : "disabled"}></div>
    <div class="grid g2">
      <div class="field"><label for="p-url">Video link</label><input id="p-url" value="${esc(p.video_url || "")}" placeholder="https://…" ${editable ? "" : "disabled"}>
        ${editable && libFor(p.account_id).length ? `<select id="p-lib" style="margin-top:8px"><option value="">Choose a video from my library…</option>${libFor(p.account_id).map(v => `<option value="${v.id}">${esc(v.name)}${v.post_id ? " (already used)" : ""}</option>`).join("")}</select>` : ""}
        ${editable ? `<div class="hint">or <label class="linklike" for="p-file">upload a video file</label><input type="file" id="p-file" accept="video/*" class="hide"> <span id="p-file-msg"></span></div>` : ""}</div>
      <div class="field"><label for="p-when">Publish at</label><input id="p-when" type="datetime-local" value="${local}" ${editable ? "" : "disabled"}></div>
    </div>
    ${p.scenes?.length ? `<div class="field"><label>Video scenes</label><ol class="small" style="margin:0;padding-left:20px">${p.scenes.map(s => `<li><b>${esc(s.heading)}</b> ${esc(s.body)}</li>`).join("")}</ol></div>` : ""}
    ${p.script ? `<div class="field"><label>Voice-over script</label><pre class="script">${esc(p.script)}</pre></div>` : ""}
    ${p.video_prompt ? `<div class="field"><label>AI video prompt <button type="button" class="btn ghost sm" data-copy="${esc(p.video_prompt)}">Copy</button></label><pre class="script">${esc(p.video_prompt)}</pre></div>` : ""}`,
    editable ? async () => {
      const when = $("#p-when").value, url = $("#p-url").value.trim() || null;
      const row = { title: $("#p-title").value.trim(), description: $("#p-desc").value, pinned_comment: $("#p-pin").value.trim() || null,
        tags: $("#p-tags").value.split(",").map(s => s.trim()).filter(Boolean), hashtags: $("#p-hash").value.split(/\s+/).filter(Boolean),
        video_url: url, publish_at: when ? new Date(when).toISOString() : null };
      if (["needs_video", "ready_to_render"].includes(p.status) && url) row.status = p.needs_review ? "review" : "scheduled";
      const { error } = await db.from("posts").update(row).eq("id", p.id); if (error) throw error;
      toast(row.status === "scheduled" ? "Saved and scheduled" : "Saved"); kick();
    } : null, "Save changes", true, `<button type="button" class="btn danger" id="p-del" style="margin-right:auto">Delete</button>`);

  $("#p-lib") && ($("#p-lib").onchange = async e => {
    const v = S.library.find(x => x.id === e.target.value); if (!v) return;
    try {
      const upd = { video_url: v.url };
      if (["needs_video", "ready_to_render", "failed"].includes(p.status) && p.title) { upd.status = p.needs_review ? "review" : "scheduled"; upd.error = null; }
      const { error } = await db.from("posts").update(upd).eq("id", p.id); if (error) throw error;
      if (!v.post_id) await db.from("library_videos").update({ post_id: p.id, used_at: new Date().toISOString() }).eq("id", v.id).is("post_id", null);
      toast(`Using “${v.name}”` + (upd.status ? (upd.status === "review" ? " — waiting for approval" : " — publishing") : "")); kick();
      closeModal(); await loadAll(); render(); postDetail(p.id);
    } catch (err) { fail(err); }
  });
  $("#p-file") && ($("#p-file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      $("#p-file-msg").textContent = "Uploading…";
      const { url } = await uploadVideo(f, `${S.user.id}/posts/${p.id}-${Date.now()}`);
      const ready = p.needs_review ? "review" : "scheduled";
      const upd = { video_url: url };
      if (["needs_video", "ready_to_render", "failed"].includes(p.status) && p.title) { upd.status = ready; upd.error = null; }
      const { error } = await db.from("posts").update(upd).eq("id", p.id); if (error) throw error;
      toast(upd.status ? `Video uploaded — ${upd.status === "review" ? "waiting for approval" : "publishing"}` : "Video uploaded"); kick();
      closeModal(); await loadAll(); render(); postDetail(p.id);
    } catch (err) { $("#p-file-msg").textContent = ""; fail(err); }
  });
  $("#p-del").onclick = async () => { if (!confirm("Delete this post?")) return; const { error } = await db.from("posts").delete().eq("id", p.id); if (error) return fail(error); closeModal(); toast("Post deleted"); await loadAll(); render(); };
  const prompt = () => window.buildPrompt(p, a, au);
  $("[data-chat-open]") && ($("[data-chat-open]").onclick = () => {
    const text = prompt(); navigator.clipboard?.writeText(text).catch(() => {});
    window.open("https://claude.ai/new?q=" + encodeURIComponent(text), "_blank", "noopener");
    toast("Claude opened — prompt also copied");
  });
  $("[data-chat-copy]") && ($("[data-chat-copy]").onclick = () => navigator.clipboard.writeText(prompt()).then(() => toast("Prompt copied")));
  $("[data-chat-import]") && ($("[data-chat-import]").onclick = async () => {
    try {
      const fields = window.parseReply($("#chat-reply").value);
      if (!fields.title) throw new Error("The reply has no title. Copy Claude's whole answer.");
      const { error } = await db.from("posts").update({ ...fields, status: "written", error: null }).eq("id", p.id); if (error) throw error;
      S.watch.add(p.id); closeModal(); toast("Reply saved — making the video next"); kick(); await loadAll(); render();
    } catch (e) { fail(e); }
  });
  $$("[data-pa]").forEach(b => b.onclick = async () => {
    const act = b.dataset.pa, now = new Date().toISOString(), noVideo = p.video_source === "manual" && !p.video_url;
    if (act === "render") { closeModal(); return renderPost(p, true); }
    const upd = {
      approve: { status: noVideo ? "needs_video" : "scheduled" },
      retry: { status: !p.title || /writ|Claude|AI/i.test(p.error || "") ? "pending_generation" : p.video_source === "studio" && !p.video_url ? "ready_to_render" : noVideo ? "needs_video" : "scheduled", error: null },
      chat: { status: "waiting_chat", writer: "chat", error: null },
      rewrite: { status: "pending_generation", error: null, video_url: p.video_source === "studio" ? null : p.video_url },
      rerender: { status: "ready_to_render", video_url: null, error: null },
      now: { status: "scheduled", publish_at: now }
    }[act];
    if (act === "now") { const u = $("#p-url").value.trim(); if (u) upd.video_url = u; else if (!p.video_url && p.video_source !== "drive") return toast("Add the video first.", true); }
    const { error } = await db.from("posts").update(upd).eq("id", p.id); if (error) return fail(error);
    S.watch.add(p.id); closeModal();
    toast({ approve: "Approved", retry: "Retrying", chat: "Ready to write in Claude", rewrite: "Rewriting", rerender: "Re-rendering", now: "Publishing now" }[act]);
    kick(); await loadAll(); render();
    if (act === "chat") postDetail(p.id);
  });
}

/* ---------- studio: render in the browser, upload to Supabase Storage ---------- */
async function renderPost(p, manual) {
  if (S.rendering) return manual && toast("Another video is rendering. It will start right after.");
  const { data: got, error: ce } = await db.from("posts").update({ status: "rendering_video" }).eq("id", p.id).eq("status", "ready_to_render").select("id");
  if (ce) return fail(ce);
  if (!got?.length) return;
  S.rendering = true;
  const a = acct(p.account_id), au = autoOf(p.automation_id), dock = $("#dock");
  dock.classList.remove("hide");
  $("#dock-title").textContent = "Rendering: " + (p.title || "video");
  $("#dock-sub").textContent = `${a.name || ""} · ${FORMATS[p.format]}`;
  $("#dock-warn").textContent = Studio.supportsMp4() ? "Keep this tab open while it records." : "Keep this tab open. This browser saves WebM — Instagram needs MP4, so use Chrome or Edge.";
  try {
    const out = await Studio.render({ ...p, cta: au.cta }, a, {
      canvas: $("#dock-canvas"), theme: p.theme || au.theme || "midnight", withMusic: p.music !== false,
      onProgress: f => { $("#dock-bar").style.width = Math.round(f * 100) + "%"; $("#dock-sub").textContent = `Recording ${Math.round(f * 100)}% · ${a.name || ""}`; }
    });
    $("#dock-sub").textContent = `Uploading ${(out.blob.size / 1048576).toFixed(1)} MB…`;
    const path = `${S.user.id}/${p.id}.${out.ext}`;
    const up = await db.storage.from("videos").upload(path, out.blob, { contentType: out.mime, upsert: true });
    if (up.error) throw up.error;
    const url = db.storage.from("videos").getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
    const { error } = await db.from("posts").update({ video_url: url, status: p.needs_review ? "review" : "scheduled", error: null }).eq("id", p.id);
    if (error) throw error;
    toast(`Video ready: ${p.title || "post"}${p.needs_review ? " — waiting for approval" : " — publishing"}`); kick();
  } catch (e) {
    await db.from("posts").update({ status: "failed", error: "Video render failed: " + (e.message || e) }).eq("id", p.id);
    fail(e);
  }
  S.rendering = false; dock.classList.add("hide"); $("#dock-bar").style.width = "0";
  await loadAll(); if (!$(".modal-bg") && !$("#studio-stage,#create-page")) render();
}
function pumpRender() {
  if (S.rendering || !pref("autoRender", true)) return;
  const next = S.posts.filter(p => p.status === "ready_to_render").sort((a, b) => new Date(a.created_at) - new Date(b.created_at))[0];
  if (next) setTimeout(() => renderPost(next), 300);
}
let preview;
const stopPreview = () => { preview?.stop(); preview = null; };
function vStudio() {
  const queue = S.posts.filter(p => ["ready_to_render", "rendering_video"].includes(p.status));
  const withScenes = S.posts.filter(p => p.title).slice(0, 30);
  return head("Render queue", "Videos for written posts are made here, one after another, and uploaded so Zapier can post them. To make a video from a new idea, use Create video.", `<a class="btn" href="#create">Create video</a>`) + `
  <div class="studio">
    <div class="panel pad"><div class="stage" id="studio-stage"><canvas id="studio-canvas"></canvas></div>
      <div class="field" style="margin-top:14px"><label for="st-post">Preview a post</label><select id="st-post"><option value="">Sample: SIP vs FD Short</option>${withScenes.map(p => `<option value="${p.id}">${esc(p.title)}</option>`).join("")}</select></div>
      <div class="field"><label>Look</label>${themePicker("st-theme", pref("studioTheme", "midnight"))}</div>
      <label class="check"><input type="checkbox" id="st-music" checked> Background music</label>
      <div class="row" style="margin-top:14px"><button class="btn" id="st-download">Make and download video</button></div>
      <div class="bar"><span id="st-bar"></span></div><div class="small muted" id="st-msg">${Studio.supportsMp4() ? "This browser records MP4 — works for YouTube and Instagram." : "This browser records WebM (fine for YouTube). For Instagram, use Chrome or Edge, which record MP4."}</div>
    </div>
    <div>
      <div class="panel" style="margin-bottom:16px"><div class="panel-h"><h3>Render queue</h3><label class="check"><input type="checkbox" id="st-auto" ${pref("autoRender", true) ? "checked" : ""}> Render automatically</label></div>
        <div class="list">${queue.map(p => `<div class="item">${plat(acct(p.account_id).platform)}<div style="min-width:0"><div class="t">${esc(p.title)}</div><div class="s">${esc(acct(p.account_id).name)} · ${FORMATS[p.format]}</div></div><div class="actions">${p.status === "rendering_video" ? pill(p.status) : `<button class="btn sm" data-render="${p.id}">Render now</button>`}</div></div>`).join("") || `<div class="empty"><b>Queue is empty</b>Posts land here after they're written, when their video source is the built-in studio.</div>`}</div></div>
      <div class="panel pad small"><h3>Good to know</h3>
        <ul style="padding-left:18px;margin:10px 0 0">
          <li>Videos record in real time, so a 40-second Short takes about 40 seconds.</li>
          <li>Keep the tab open while a video records; the small box in the corner shows progress.</li>
          <li>Scheduled automations that run while this site is closed wait here and render the next time you open it.</li>
          <li>Finished videos are stored in your Supabase “videos” bucket, and their link is sent to Zapier.</li>
        </ul></div>
    </div>
  </div>`;
}
function startStudioPreview() {
  stopPreview();
  const id = $("#st-post").value, p = id ? S.posts.find(x => x.id === id) : SAMPLE.post, a = id ? acct(p.account_id) : SAMPLE.account;
  const theme = document.querySelector("[name=st-theme]:checked")?.value || "midnight";
  preview = Studio.preview($("#studio-canvas"), p, a, theme);
}

/* ---------- uploads + video library ---------- */
const libFor = accId => S.library.filter(v => !v.account_id || v.account_id === accId).sort((a, b) => !!a.post_id - !!b.post_id);
const MAX_MB = 50;
async function uploadVideo(file, base) {
  if (!file.type.startsWith("video/")) throw new Error(`${file.name} is not a video file.`);
  if (file.size > MAX_MB * 1048576) throw new Error(`${file.name} is ${(file.size / 1048576).toFixed(0)} MB. The limit is ${MAX_MB} MB per video — export it smaller (1080p, under 60 s for Shorts/Reels).`);
  const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
  const path = `${base}.${ext}`;
  const up = await db.storage.from("videos").upload(path, file, { contentType: file.type, upsert: true });
  if (up.error) throw up.error;
  return { path, url: db.storage.from("videos").getPublicUrl(path).data.publicUrl };
}
function vLibrary() {
  const free = id => S.library.filter(v => !v.post_id && (v.account_id === id || !v.account_id)).length;
  return head("Video library", "Upload videos you made anywhere — in Claude, Canva, CapCut or on your phone. Automations set to “My video library” take the next unused one for their account on every run.") + `
  <div class="grid g2" style="margin-bottom:18px;align-items:start">
    <div class="panel pad">
      <h3>Upload videos</h3>
      <div class="field" style="margin-top:12px"><label for="lib-acc">For which account</label><select id="lib-acc"><option value="">Any account</option>${S.accounts.map(a => `<option value="${a.id}">${a.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(a.name)}</option>`).join("")}</select></div>
      <label class="drop" id="drop" for="lib-file"><b>Drop videos here or click to choose</b><span>MP4 works everywhere. Up to ${MAX_MB} MB each. Vertical 9:16 for Shorts and Reels.</span><input type="file" id="lib-file" accept="video/*" multiple class="hide"></label>
      <div id="lib-progress" class="small" style="margin-top:10px"></div>
    </div>
    <div class="panel"><div class="panel-h"><h3>Unused videos per account</h3></div><div class="list">
      ${S.accounts.map(a => `<div class="item">${plat(a.platform)}<div><div class="t">${esc(a.name)}</div><div class="s">${S.automations.filter(x => x.account_id === a.id && x.video_source === "library" && x.active).length} automations use the library</div></div><span class="pill ${free(a.id) ? "ok" : "warn"}">${free(a.id)} left</span></div>`).join("") || `<div class="empty">Add an account first.</div>`}
    </div></div>
  </div>
  <div class="vid-grid">${S.library.map(v => { const a = acct(v.account_id), post = S.posts.find(p => p.id === v.post_id); return `<div class="panel vid">
      <video src="${esc(v.url)}#t=0.5" preload="metadata" muted playsinline controls></video>
      <div class="pad" style="padding:12px"><div class="t small" style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(v.name)}">${esc(v.name)}</div>
      <div class="small muted">${v.account_id ? esc(a.name) : "Any account"} · ${(v.size / 1048576).toFixed(1)} MB</div>
      <div class="spread" style="margin-top:8px"><button class="btn ghost sm" data-ren-vid="${v.id}">Rename</button></div><div class="spread" style="margin-top:8px">${v.post_id ? `<a href="#" class="pill ok" data-post-link="${v.post_id}">Used${post?.title ? ": " + esc(post.title.slice(0, 24)) : ""}</a>` : v.used_at ? '<span class="pill">Used (post deleted)</span>' : '<span class="pill info">Unused</span>'}<button class="icon-btn" data-del-vid="${v.id}" aria-label="Delete video">✕</button></div></div></div>`; }).join("") || `<div class="panel empty" style="grid-column:1/-1"><b>No videos yet</b>Upload a batch once; your automations will use one per run.</div>`}</div>`;
}
async function uploadLibrary(files) {
  const acc = $("#lib-acc").value || null, box = $("#lib-progress");
  let ok = 0;
  for (const [i, f] of [...files].entries()) {
    box.textContent = `Uploading ${i + 1} of ${files.length}: ${f.name}…`;
    try {
      const safe = f.name.replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "video";
      const { path, url } = await uploadVideo(f, `${S.user.id}/library/${Date.now()}-${safe.replace(/ /g, "_")}`);
      const { error } = await db.from("library_videos").insert({ account_id: acc, name: f.name, path, url, size: f.size }); if (error) throw error;
      ok++;
    } catch (e) { fail(e); }
  }
  box.textContent = `${plural(ok, "video")} added.`;
  toast(`${plural(ok, "video")} added to the library`); kick();
  await loadAll(); render();
}

/* ---------- write many posts in one Claude chat ---------- */
function batchChatModal() {
  const items = S.posts.filter(p => p.status === "waiting_chat").sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).slice(0, 8);
  if (!items.length) return toast("Nothing is waiting to be written in Claude.");
  const prompt = window.buildBatchPrompt(items.map(p => ({ post: p, account: acct(p.account_id), automation: autoOf(p.automation_id) })));
  modal(`Write ${plural(items.length, "post")} in your Claude chat`, `
    <ol class="steps" style="margin-top:4px">
      <li><b>Open Claude</b> — the prompt for all ${items.length} is filled in and copied. If the box is empty, paste with <span class="kbd">Ctrl</span>+<span class="kbd">V</span>.
        <div class="row" style="margin-top:8px"><button type="button" class="btn sm" id="b-open">Open in Claude</button><button type="button" class="btn ghost sm" id="b-copy">Copy prompt</button></div></li>
      <li><b>Press Send</b> and wait until Claude finishes.</li>
      <li><b>Copy Claude's whole reply</b> and paste it here.<textarea id="b-reply" rows="6" placeholder='[ {"title": "…"}, {"title": "…"} ]' style="margin-top:8px"></textarea></li>
    </ol>
    <div class="small muted">Included, in order:</div>
    <ol class="small" style="margin:6px 0 0;padding-left:20px">${items.map(p => `<li>${esc(acct(p.account_id).name)} · ${FORMATS[p.format]} — ${esc((p.prompt || "").slice(0, 70))}</li>`).join("")}</ol>`,
    async () => {
      const list = window.parseBatch($("#b-reply").value, items.length);
      for (const [i, p] of items.entries()) {
        const { error } = await db.from("posts").update({ ...list[i], status: "written", error: null }).eq("id", p.id).eq("status", "waiting_chat");
        if (error) throw error;
        S.watch.add(p.id);
      }
      toast(`${plural(items.length, "post")} written — making videos next`); kick();
    }, "Use this reply", true);
  $("#b-open").onclick = () => { navigator.clipboard?.writeText(prompt).catch(() => {}); window.open("https://claude.ai/new?q=" + encodeURIComponent(prompt), "_blank", "noopener"); toast("Claude opened — prompt also copied"); };
  $("#b-copy").onclick = () => navigator.clipboard.writeText(prompt).then(() => toast("Prompt copied"));
}

/* ---------- create a video on demand ---------- */
S.create = { account: "", format: "short", idea: "", language: "English", style: "", title: "", thumb: "", cta: "", scenes: [{ heading: "", body: "" }], theme: pref("createTheme", "midnight"), music: true, meta: {}, result: null, writing: false, busy: false, label: "", autosave: true, writtenIdea: "" };
const CREATE_FORMATS = { short: "YouTube Short · 9:16", reel: "Instagram Reel · 9:16", post: "Instagram post · 4:5", video: "Long video · 16:9" };
const createScenes = () => S.create.scenes.filter(s => s.heading.trim());
const createAccount = () => { const c = S.create, a = acct(c.account); return { platform: ["reel", "post"].includes(c.format) ? "instagram" : "youtube", name: "my channel", ...a, language: c.language || a.language || "English" }; };
const createPrompt = () => window.buildPrompt({ format: S.create.format, prompt: S.create.idea }, createAccount(), { style: S.create.style, cta: S.create.cta });
function applyWritten(f) {
  const c = S.create;
  c.title = f.title; c.thumb = f.thumbnail_text || ""; c.writtenIdea = c.idea.trim(); if (!c.labelTouched) c.label = f.title; if (f.scenes.length) c.scenes = f.scenes.map(s => ({ ...s }));
  c.meta = { description: f.description, tags: f.tags, hashtags: f.hashtags, pinned_comment: f.pinned_comment, script: f.script, video_prompt: f.video_prompt };
}
function vCreate() {
  const c = S.create, r = c.result;
  return head("Create video", "Make a 2D animated video right now. Let AI write the scenes or type your own, pick a look, and generate it. Then download it, save it to your library, or turn it into a post.") + `
  <div id="create-page" class="studio create">
    <div class="panel pad">
      <div class="form-sec"><h4><span class="n">1</span>What is it about</h4>
        <div class="grid g2">
          <div class="field"><label for="c-acc">Account <span class="muted">(optional)</span></label><select id="c-acc"><option value="">No account — just make a video</option>${S.accounts.map(a => `<option value="${a.id}" ${a.id === c.account ? "selected" : ""}>${a.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(a.name)}</option>`).join("")}</select></div>
          <div class="field"><label for="c-fmt">Format</label><select id="c-fmt">${Object.entries(CREATE_FORMATS).map(([k, v]) => `<option value="${k}" ${k === c.format ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        </div>
        <div class="field"><label for="c-idea">Idea</label><textarea id="c-idea" placeholder="Why ₹5,000 a month in an SIP beats an FD over 10 years">${esc(c.idea)}</textarea></div>
        <div class="grid g2">
          <div class="field"><label for="c-lang">Language</label><input id="c-lang" value="${esc(c.language)}"></div>
          <div class="field"><label for="c-style">Style <span class="muted">(optional)</span></label><input id="c-style" value="${esc(c.style)}" placeholder="Energetic, short sentences"></div>
        </div>
        <div class="callout" style="margin:4px 0 12px"><div class="small"><b>One prompt, one button.</b> Press <b>Generate video</b> on the right: the scenes are written, you see the preview, then the video is made and saved to your library.</div></div>
        <div class="row"><button type="button" class="btn ghost" id="c-write" ${c.writing ? "disabled" : ""}>${c.writing ? "Writing…" : "Only write the scenes"}</button><button type="button" class="btn ghost" id="c-chat">Write in my Claude chat</button></div>
        <div class="hint">Writing uses your Claude key if saved, otherwise the free AI. You can also type your own scenes below and skip the idea.</div></div>
      <div class="form-sec"><h4><span class="n">2</span>Scenes</h4>
        <div class="grid g2">
          <div class="field"><label for="c-title">Title</label><input id="c-title" value="${esc(c.title)}"></div>
          <div class="field"><label for="c-thumb">Opening text <span class="muted">(max 5 words)</span></label><input id="c-thumb" value="${esc(c.thumb)}"></div>
        </div>
        <div class="field"><label for="c-cta">Closing line <span class="muted">(optional)</span></label><input id="c-cta" value="${esc(c.cta)}" placeholder="Follow for a money tip every day"></div>
        ${c.scenes.map((s, i) => `<div class="scene-row" data-sc="${i}"><span class="scene-n">${i + 1}</span><div><input class="sh" value="${esc(s.heading)}" placeholder="Heading, up to 8 words" aria-label="Scene ${i + 1} heading"><textarea class="sb" rows="2" placeholder="Supporting line, up to 22 words" aria-label="Scene ${i + 1} text">${esc(s.body)}</textarea></div><button type="button" class="icon-btn sx" aria-label="Remove scene ${i + 1}">✕</button></div>`).join("")}
        <button type="button" class="btn ghost sm" id="c-add">Add scene</button></div>
      <div class="form-sec"><h4><span class="n">3</span>Look</h4>${themePicker("c-theme", c.theme)}
        <label class="check" style="margin-top:12px"><input type="checkbox" id="c-music" ${c.music ? "checked" : ""}> Add soft background music</label></div>
      <div class="form-sec"><h4><span class="n">4</span>Save it</h4>
        <div class="field"><label for="c-label">Label <span class="muted">(how you'll find it in other tabs)</span></label><input id="c-label" value="${esc(c.label)}" placeholder="Filled in from the title"></div>
        <label class="check"><input type="checkbox" id="c-autosave" ${c.autosave ? "checked" : ""}> Save to my video library automatically</label></div>
    </div>
    <div class="sticky">
      <div class="panel pad"><div class="stage"><canvas id="create-canvas"></canvas></div>
        <button type="button" class="btn block" id="c-make" style="margin-top:14px" ${c.busy ? "disabled" : ""}>Generate video</button>
        <div class="bar"><span id="c-bar"></span></div><div id="c-steps-wrap" aria-live="polite">${stepsHtml(c)}</div>${c.steps ? "" : `<div class="small muted">Recording needs this tab open until it finishes.</div>`}</div>
      ${resultPanel(r)}
    </div>
  </div>`;
}
const resultPanel = r => r ? `<div class="panel pad" style="margin-top:14px"><h3>Your video is ready</h3>${r.saved ? `<div class="notice" style="margin:8px 0 0">Saved to your library as <b>${esc(r.saved)}</b>. Pick it by this label in Automations, Content and Write one post.</div>` : ""}<video src="${r.url}" controls playsinline style="width:100%;max-height:420px;border-radius:8px;background:#000;margin-top:8px"></video>
        <div class="small muted" style="margin:6px 0 10px">${Math.round(r.seconds)} s · ${r.ext.toUpperCase()} · ${(r.blob.size / 1048576).toFixed(1)} MB</div>
        <div class="row"><button type="button" class="btn" id="c-dl">Download</button>${r.saved ? "" : '<button type="button" class="btn ghost" id="c-lib">Save to library</button>'}<button type="button" class="btn ghost" id="c-post">Make a post with it</button></div>
        <div class="hint">A post made here waits in Needs approval, so nothing goes live until you approve it.</div></div>` : "";
function startCreatePreview() {
  stopPreview();
  const canvas = $("#create-canvas"); if (!canvas) return;
  const c = S.create, sc = createScenes();
  const post = sc.length || c.title ? { format: c.format, title: c.title || sc[0]?.heading, thumbnail_text: c.thumb, cta: c.cta, scenes: sc.length ? sc : null } : { ...SAMPLE.post, format: c.format };
  preview = Studio.preview(canvas, post, createAccount(), c.theme);
}
async function uploadBlob(blob, base, ext) {
  if (blob.size > MAX_MB * 1048576) throw new Error(`This video is ${(blob.size / 1048576).toFixed(0)} MB; the limit is ${MAX_MB} MB. Use fewer scenes.`);
  const path = `${base}.${ext}`, up = await db.storage.from("videos").upload(path, blob, { contentType: blob.type, upsert: true });
  if (up.error) throw up.error;
  return { path, url: db.storage.from("videos").getPublicUrl(path).data.publicUrl };
}
async function writeScenes() {
  const c = S.create, { data } = await db.auth.getSession();
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 50000);
  let r;
  try { r = await fetch("/api/write", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", authorization: "Bearer " + (data.session?.access_token || "") }, body: JSON.stringify({ prompt: createPrompt() }) }); }
  catch (e) { throw new Error(e.name === "AbortError" ? "The AI took longer than 50 seconds and was stopped. Press Generate video to try again, or use “Write in my Claude chat”, or type your own scenes." : "Could not reach the writer (" + (e.message || "network error") + "). Check your connection and that the latest version is deployed."); }
  finally { clearTimeout(timer); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Writing failed (" + r.status + "). Try “Write in my Claude chat”.");
  applyWritten(window.parseReply(j.text)); toast(`Scenes written by ${j.by}`);
}
const saveToLibrary = async (c, label) => {
  const safe = label.replace(/[^\w\- ]+/g, "").trim().slice(0, 50).replace(/ /g, "_") || "video";
  const { path, url } = await uploadBlob(c.result.blob, `${S.user.id}/library/${Date.now()}-${safe}`, c.result.ext);
  const { error } = await db.from("library_videos").insert({ account_id: c.account || null, name: label, path, url, size: c.result.blob.size }); if (error) throw error;
};
// One button: write the scenes if needed, show them, then record the video and save it with a label.
const GEN_STEPS = [["write", "Writing the scenes"], ["prepare", "Laying out the slides"], ["render", "Rendering the video"], ["music", "Adding the music"], ["save", "Saving to your library"], ["done", "Finishing up"]];
function stepsHtml(c) {
  if (!c.steps) return "";
  const failed = c.steps.some(s => s.state === "fail"), done = c.steps.at(-1).state === "done", secs = Math.round(((c.tEnd || Date.now()) - c.t0) / 1000);
  return `<div class="gen-head"><b>${failed ? "Something went wrong" : done ? "All done" : "Working on it…"}</b><span>${secs} s</span></div>
    <ol class="gen-steps">${c.steps.map(s => `<li class="st-${s.state}"><span class="st-i" aria-hidden="true"></span><div><b>${s.label}</b>${s.note || s.dur ? `<span class="st-note">${esc(s.note || "")}${s.dur && s.state === "done" ? ` · ${s.dur} s` : ""}</span>` : ""}</div></li>`).join("")}</ol>`;
}
function updateSteps() { const w = $("#c-steps-wrap"); if (w) w.innerHTML = stepsHtml(S.create); }
function setStep(k, state, note) {
  const s = S.create.steps?.find(x => x.k === k); if (!s) return;
  if (state === "active" && s.state !== "active") s.t0 = Date.now();
  if (state === "done" && s.t0 && !s.dur) s.dur = Math.round((Date.now() - s.t0) / 1000);
  s.state = state; if (note !== undefined) s.note = note;
  updateSteps();
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// One button: write the scenes if needed, show them, then make the video and save it with a label. Every step is shown as it happens.
async function generateVideo(opts = {}) {
  const c = S.create;
  if (S.rendering) return toast("Another video is rendering. Try again in a moment.", true);
  const idea = c.idea.trim(), needsWriting = opts.quick ? (!createScenes().length || (idea && idea !== c.writtenIdea)) : (!createScenes().length || (c.writtenIdea && c.writtenIdea !== idea && idea));
  if (needsWriting && !idea) return toast("Type your idea first, or add scenes yourself.", true);
  c.steps = GEN_STEPS.map(([k, label]) => ({ k, label, state: "pending", note: "" })); c.t0 = Date.now(); c.tEnd = 0;
  clearInterval(c.timer); c.timer = setInterval(updateSteps, 1000);
  const finish = () => { clearInterval(c.timer); c.tEnd = Date.now(); };
  const failStep = e => { const a = c.steps.find(s => s.state === "active"); if (a) { a.state = "fail"; a.note = e.message || String(e); } finish(); };
  if (needsWriting) {
    c.writing = true; render();
    setStep("write", "active", "Asking the AI. This usually takes 5 to 20 seconds…");
    try { await writeScenes(); } catch (e) { fail(e); failStep(e); c.writing = false; render(); return; }
    c.writing = false; setStep("write", "done", `Wrote ${createScenes().length} scenes: “${c.title}”`); render();
  } else setStep("write", "skip", "You already have scenes, so no AI writing was needed");
  const sc = createScenes();
  if (!sc.length) { finish(); updateSteps(); return toast("Add at least one scene first.", true); }
  const post = { format: c.format, title: c.title || sc[0].heading, thumbnail_text: c.thumb, cta: c.cta, scenes: sc }, show = Studio.slides(post, createAccount());
  setStep("prepare", "active", `Laying out ${plural(sc.length, "scene")} in the ${Studio.THEMES[c.theme]?.name || "chosen"} look…`);
  await sleep(700);
  setStep("prepare", "done", `${plural(sc.length, "scene")}, about ${Math.round(show.total)} seconds long`);
  if (!c.music) setStep("music", "skip", "Music is turned off");
  S.rendering = true; c.busy = true; $("#c-make").disabled = true; stopPreview();
  const tr = Date.now(); let lastPct = -1;
  const onStage = k => {
    if (k === "music") setStep("music", "active", "Mixing the background music…");
    if (k === "frames") { if (c.music) setStep("music", "done", "Music is ready"); setStep("render", "active", "Drawing and encoding the video frames…"); }
    if (k === "realtime") { setStep("render", "active", "This browser records live, so it takes as long as the video. Keep this tab open."); if (c.music) setStep("music", "active", "Recording with the music"); }
    if (k === "finish") setStep("render", "active", "Finishing the video file…");
  };
  const onProgress = f => {
    const pct = Math.round(f * 100); if (pct === lastPct) return; lastPct = pct;
    const bar = $("#c-bar"); if (bar) bar.style.width = pct + "%";
    const left = f > 0.05 ? Math.ceil(((Date.now() - tr) / f) * (1 - f) / 1000) : null;
    setStep("render", "active", pct >= 90 ? `Almost done… ${pct}%` : `${pct}%${left ? ` · about ${left} s left` : ""}`);
  };
  try {
    const out = await Studio.render(post, createAccount(), { canvas: $("#create-canvas"), theme: c.theme, withMusic: c.music, onProgress, onStage });
    setStep("render", "done", out.fast ? "Made faster than the video's own length" : "Recorded live");
    if (c.music) setStep("music", "done", out.music ? "Music added" : "Music added");
    if (c.result) URL.revokeObjectURL(c.result.url);
    c.result = { ...out, url: URL.createObjectURL(out.blob), saved: "" };
    if (c.autosave) {
      const label = (c.label || c.title || sc[0].heading).trim(); c.label = label;
      setStep("save", "active", `Uploading ${(out.blob.size / 1048576).toFixed(1)} MB…`);
      try { await saveToLibrary(c, label); c.result.saved = label; await loadAll(); setStep("save", "done", `Saved as “${label}”`); }
      catch (e) { fail(e); setStep("save", "fail", e.message || "Saving failed. Use Save to library below."); }
    } else setStep("save", "skip", "Auto-save is off. Use Save to library below.");
    setStep("done", "done", `Your video is ready in ${Math.round((Date.now() - c.t0) / 1000)} seconds`);
    toast("Video ready");
  } catch (e) { fail(e); failStep(e); }
  finish(); S.rendering = false; c.busy = false; render();
}
function bindResult() {
  const c = S.create; if (!c.result) return;
    const name = () => (c.label || c.title || createScenes()[0]?.heading || "video").replace(/[^\w\- ]+/g, "").trim().slice(0, 50) || "video";
    $("#c-dl").onclick = () => { const a = document.createElement("a"); a.href = c.result.url; a.download = name() + "." + c.result.ext; a.click(); };
    $("#c-lib") && ($("#c-lib").onclick = async e => {
      e.target.disabled = true;
      try { const label = name(); await saveToLibrary(c, label); c.result.saved = label; toast("Saved to your video library"); await loadAll(); render(); } catch (err) { fail(err); e.target.disabled = false; }
    });
    $("#c-post").onclick = async e => {
      const a = acct(c.account);
      if (!a.id) return toast("Pick an account in step 1 to make a post.", true);
      if (!FORMATS_FOR[a.platform].includes(c.format)) return toast(`${FORMATS[c.format]} doesn't fit a ${a.platform === "youtube" ? "YouTube" : "Instagram"} account. Change the format.`, true);
      e.target.disabled = true;
      try {
        const post = { id: crypto.randomUUID() }, { url } = await uploadBlob(c.result.blob, `${S.user.id}/posts/${post.id}`, c.result.ext), m = c.meta || {};
        const { error } = await db.from("posts").insert({ id: post.id, account_id: a.id, format: c.format, prompt: c.idea || c.title, title: c.title || createScenes()[0]?.heading || "Untitled", description: m.description || "", tags: m.tags || [], hashtags: m.hashtags || [], pinned_comment: m.pinned_comment || null, thumbnail_text: c.thumb || null, script: m.script || null, video_prompt: m.video_prompt || null, scenes: createScenes(), video_source: "studio", video_url: url, needs_review: true, writer: "chat", status: "review", publish_at: new Date().toISOString() });
        if (error) throw error;
        toast("Post created — approve it in Content to publish"); await loadAll(); location.hash = "content";
      } catch (err) { fail(err); }
      e.target.disabled = false;
    };
  }
function bindCreate() {
  const c = S.create; let t;
  const later = () => { clearTimeout(t); t = setTimeout(startCreatePreview, 200); };
  const bindVal = (sel, key, after) => { const el = $(sel); el.oninput = el.onchange = () => { c[key] = el.value; after && after(); }; };
  bindVal("#c-idea", "idea"); bindVal("#c-lang", "language"); bindVal("#c-style", "style");
  bindVal("#c-title", "title", later); bindVal("#c-thumb", "thumb", later); bindVal("#c-cta", "cta", later);
  $("#c-acc").onchange = e => {
    c.account = e.target.value; const a = acct(c.account);
    if (a.platform && !FORMATS_FOR[a.platform].includes(c.format)) c.format = FORMATS_FOR[a.platform][0];
    if (a.language) c.language = a.language;
    render();
  };
  $("#c-fmt").onchange = e => { c.format = e.target.value; startCreatePreview(); };
  $$("[data-sc]").forEach(row => {
    const i = +row.dataset.sc;
    row.querySelector(".sh").oninput = e => { c.scenes[i].heading = e.target.value; later(); };
    row.querySelector(".sb").oninput = e => { c.scenes[i].body = e.target.value; later(); };
    row.querySelector(".sx").onclick = () => { c.scenes.splice(i, 1); if (!c.scenes.length) c.scenes.push({ heading: "", body: "" }); render(); };
  });
  $("#c-add").onclick = () => { c.scenes.push({ heading: "", body: "" }); render(); };
  $$("[name=c-theme]").forEach(r => r.onchange = () => { c.theme = r.value; setPref("createTheme", r.value); startCreatePreview(); });
  $("#c-music").onchange = e => { c.music = e.target.checked; };
  startCreatePreview();

  $("#c-write").onclick = async () => { if (!c.idea.trim()) return toast("Type the idea first.", true); c.writing = true; render(); try { await writeScenes(); } catch (e) { fail(e); } c.writing = false; render(); };
  $("#c-chat").onclick = () => {
    if (!c.idea.trim()) return toast("Type the idea first.", true);
    const prompt = createPrompt();
    modal("Write in your Claude chat", `<ol class="steps" style="margin-top:4px">
      <li><b>Open Claude.</b> The prompt is filled in and copied. If the box is empty, paste with <span class="kbd">Ctrl</span>+<span class="kbd">V</span>.<div class="row" style="margin-top:8px"><button type="button" class="btn sm" id="cc-open">Open in Claude</button><button type="button" class="btn ghost sm" id="cc-copy">Copy prompt</button></div></li>
      <li><b>Press Send</b> and wait for the answer.</li>
      <li><b>Copy Claude's whole reply</b> and paste it here.<textarea id="cc-reply" rows="6" style="margin-top:8px"></textarea></li></ol>`,
      async () => { applyWritten(window.parseReply($("#cc-reply").value)); toast("Scenes imported"); }, "Use this reply", true);
    $("#cc-open").onclick = () => { navigator.clipboard?.writeText(prompt).catch(() => {}); window.open("https://claude.ai/new?q=" + encodeURIComponent(prompt), "_blank", "noopener"); toast("Claude opened — prompt also copied"); };
    $("#cc-copy").onclick = () => navigator.clipboard.writeText(prompt).then(() => toast("Prompt copied"));
  };

  $("#c-label").oninput = e => { c.label = e.target.value; c.labelTouched = !!e.target.value.trim(); }; $("#c-autosave").onchange = e => { c.autosave = e.target.checked; };
  $("#c-make").onclick = () => generateVideo();
  bindResult();
}

/* ---------- quick video: one prompt in, labelled video out ---------- */
function vQuick() {
  const c = S.create;
  return head("Quick video", "One prompt in, a finished video out. It writes the scenes, shows the preview, makes the video and saves it to your library under a label.") + `
  <div id="create-page" class="studio create quick">
    <div class="panel pad">
      <div class="field"><label for="c-idea">Describe your video in one sentence</label><textarea id="c-idea" rows="4" placeholder="Why a monthly SIP beats an FD over 10 years, with a ₹5,000 example">${esc(c.idea)}</textarea></div>
      <div class="grid g2">
        <div class="field"><label for="c-fmt">Format</label><select id="c-fmt">${Object.entries(CREATE_FORMATS).map(([k, v]) => `<option value="${k}" ${k === c.format ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="field"><label for="c-acc">Account <span class="muted">(optional)</span></label><select id="c-acc"><option value="">None</option>${S.accounts.map(a => `<option value="${a.id}" ${a.id === c.account ? "selected" : ""}>${a.platform === "youtube" ? "YouTube" : "Instagram"} · ${esc(a.name)}</option>`).join("")}</select></div>
      </div>
      <div class="field"><label>Look</label>${themePicker("c-theme", c.theme)}</div>
      <div class="field"><label for="c-label">Label <span class="muted">(optional, filled in from the title)</span></label><input id="c-label" value="${esc(c.label)}" placeholder="How you'll find this video in other tabs"></div>
      <div class="hint">To edit the scenes yourself, open <a href="#create">Create video</a>. Your scenes carry over.</div>
    </div>
    <div class="sticky">
      <div class="panel pad"><div class="stage"><canvas id="create-canvas"></canvas></div>
        <button type="button" class="btn block" id="c-make" style="margin-top:14px" ${c.busy || c.writing ? "disabled" : ""}>${c.writing ? "Writing the scenes…" : "Generate video"}</button>
        <div class="bar"><span id="c-bar"></span></div><div id="c-steps-wrap" aria-live="polite">${stepsHtml(c)}</div>${c.steps ? "" : `<div class="small muted">Recording needs this tab open until it finishes.</div>`}</div>
      ${resultPanel(c.result)}
    </div>
  </div>`;
}
function bindQuick() {
  const c = S.create; c.autosave = true;
  $("#c-idea").oninput = e => { c.idea = e.target.value; };
  $("#c-label").oninput = e => { c.label = e.target.value; c.labelTouched = !!e.target.value.trim(); };
  $("#c-acc").onchange = e => { c.account = e.target.value; const a = acct(c.account); if (a.platform && !FORMATS_FOR[a.platform].includes(c.format)) { c.format = FORMATS_FOR[a.platform][0]; render(); } if (a.language) c.language = a.language; };
  $("#c-fmt").onchange = e => { c.format = e.target.value; startCreatePreview(); };
  $$("[name=c-theme]").forEach(r => r.onchange = () => { c.theme = r.value; setPref("createTheme", r.value); startCreatePreview(); });
  $("#c-make").onclick = () => generateVideo({ quick: true });
  startCreatePreview(); bindResult();
}

/* ---------- calendar ---------- */
function vCalendar() {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - start.getDay() + S.weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86400000));
  const events = S.posts.map(p => ({ d: new Date(p.publish_at || p.created_at), t: p.title || p.prompt, p: acct(p.account_id).platform, id: p.id }));
  S.automations.filter(a => a.active).forEach(a => days.forEach(day => {
    if (!a.days.includes(day.getDay())) return;
    const [h, m] = a.run_time.split(":").map(Number), d = new Date(day); d.setHours(h, m);
    if (d > new Date()) events.push({ d, t: "Planned: " + a.name, p: acct(a.account_id).platform, auto: a.id });
  }));
  const label = `${days[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  return head("Calendar", "Posts by publish time, plus planned automation runs. Click any item to open it.",
    `<button class="btn ghost sm" data-week="-1">Previous week</button><button class="btn ghost sm" data-week="0">This week</button><button class="btn ghost sm" data-week="1">Next week</button>`) +
    `<div class="panel"><div class="panel-h"><h3>${label}</h3><span class="row small muted">${plat("youtube", 1)} YouTube ${plat("instagram", 1)} Instagram</span></div><div class="cal">${days.map(day => {
      const ev = events.filter(e => e.d.toDateString() === day.toDateString()).sort((a, b) => a.d - b.d);
      return `<div class="cal-day ${day.toDateString() === new Date().toDateString() ? "today" : ""}"><div class="d">${day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</div>
        ${ev.map(e => `<div class="cal-ev ${e.p || ""}" ${e.id ? `data-post="${e.id}"` : `data-edit-auto="${e.auto}"`} title="${esc(e.t)}" ${e.auto ? 'style="border-style:dashed;opacity:.8"' : ""}>${e.d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} ${esc(e.t)}</div>`).join("")}</div>`;
    }).join("")}</div></div>`;
}

/* ---------- activity ---------- */
const vActivity = () => head("Activity", "Every step the robot took, newest first.") + `<div class="panel"><div class="list feed">${feed(S.activity)}</div></div>`;

/* ---------- guide ---------- */
function vGuide() {
  const cb = location.origin + "/api/callback";
  return head("How it works", "Everything Autopilot can do, and how to connect it. Read once, then it runs itself.") + `
  <div class="panel guide">
    <div class="guide-sec"><h3>The pipeline</h3><p class="muted">Every post moves through these steps. The dashboard shows how many posts are at each one.</p>
      <ol class="pipe" style="margin-top:18px">
        <li><span class="pipe-n">1</span><b>Queued</b><span>An automation ran on schedule, or you pressed Run today or Run now.</span></li>
        <li><span class="pipe-n">2</span><b>Written</b><span>Title, description, tags, hashtags, pinned comment, scenes and script.</span></li>
        <li><span class="pipe-n">3</span><b>Video</b><span>Studio renders it, or Drive / your AI tool / you supply it.</span></li>
        <li><span class="pipe-n">4</span><b>Approval</b><span>Only if you turned it on for that automation.</span></li>
        <li><span class="pipe-n">5</span><b>Published</b><span>Sent to Zapier, which uploads it. You get an email.</span></li>
      </ol></div>
    <div class="guide-sec"><h3>Who writes the posts</h3>
      <div class="grid g3" style="margin-top:12px">
        <div><span class="pill ${S.health.free_ai ? "ok" : ""}">${S.health.free_ai ? "Ready" : "Turns on after deploy"}</span><p style="margin-top:8px"><b>Free AI</b> — built into the Cloudflare server. No key, fully automatic, about 20 posts a day free.</p></div>
        <div><span class="pill ${S.keys.claude ? "ok" : ""}">${S.keys.claude ? "Key saved" : "Optional"}</span><p style="margin-top:8px"><b>Claude API key</b> — best writing quality, fully automatic. Get a key at console.anthropic.com; it's billed per use, separately from a claude.ai plan. Used instead of the free AI when saved.</p></div>
        <div><span class="pill info">Always available</span><p style="margin-top:8px"><b>Your Claude chat</b> — pick “My Claude chat” as the writer. Posts wait in <i>Write in Claude</i>. The dashboard's <i>Write all in Claude</i> button puts every waiting post into one message: press Send once, paste the reply back once. A website can't sign in to or operate a personal claude.ai account, so this one needs you to press Send.</p></div>
      </div></div>
    <div class="guide-sec"><h3>Where videos come from</h3>
      <p class="muted">Made a video in Claude or another app? Upload it in <a href="#library">Video library</a> (many at once), or open any post and choose “upload a video file”.</p>
      <div class="grid g2" style="margin-top:12px">${Object.values(SOURCES).map(([t, d]) => `<div><b>${t}</b><p class="muted small">${d}</p></div>`).join("")}</div></div>
    <div class="guide-sec"><h3>Run today vs schedules</h3><p>Each automation runs by itself on its days and time, even with this site closed. Writing and publishing happen on the server. <b>Studio videos render in your browser</b>, so a scheduled post waits in <i>Ready to render</i> until you open the site; it then renders by itself. The easiest daily routine: open the dashboard, press <b>Run today</b>, leave the tab open for a few minutes.</p></div>
    <div class="guide-sec" id="zapier"><h3>Connect YouTube (one Zap per channel)</h3>
      <ol class="steps small" style="margin-top:14px">
        <li><b>Trigger: Webhooks by Zapier → Catch Hook.</b> Copy its URL into the channel's <i>Zapier webhook</i> field in Accounts.</li>
        <li><b>YouTube → Upload Video.</b> Sign in with the channel's Google account. Video → <code>video_url</code> (a direct link to the MP4). Title → <code>title</code>, Description → <code>description</code>, Tags → <code>tags</code>, Privacy → <code>privacy</code>.</li>
        <li><i>Optional:</i> <b>Google Drive → Upload File</b> from <code>video_url</code> to keep a copy in Drive. If your automation uses a Drive folder instead of the studio, use <b>Google Drive → Find File</b> before the upload and <b>Move File</b> to a “Posted” folder after.</li>
        <li><b>Webhooks by Zapier → POST</b> to <code>${esc(cb)}</code> with JSON <code>post_id</code>, <code>token</code>, and <code>published_url</code> = the video link. This marks the post live.</li>
        <li>Test the Zap with the sample data, then turn it on.</li>
      </ol>
      <h3 style="margin-top:8px">Connect Instagram</h3>
      <ol class="steps small" style="margin-top:14px">
        <li>Make the Instagram a Business or Creator account linked to a Facebook Page.</li>
        <li><b>Catch Hook</b> → paste the URL into the Instagram account in Accounts.</li>
        <li><b>Instagram for Business → Publish Video / Reel.</b> Video URL → <code>video_url</code>, Caption → <code>caption</code> (includes hashtags).</li>
        <li><b>POST</b> back to the callback address with <code>published_url</code>.</li>
      </ol>
      <p class="small muted">Make, n8n or Pipedream work the same way. Every field sent: post_id, token, callback_url, platform, account, account_handle, account_email, drive_folder, format, is_short, title, description, caption, tags, hashtags, pinned_comment, thumbnail_text, video_url, video_source, privacy.</p></div>
    <div class="guide-sec"><h3>Emails</h3><p>You get an email when a post publishes, fails, or needs approval or a video — per account, switchable in the account's settings.</p></div>
  </div>`;
}

/* ---------- settings ---------- */
function vSettings() {
  const cb = location.origin + "/api/callback", k = S.keys;
  const st = (ok, on = "Saved", off = "Not set") => ok ? `<span class="pill ok">${on}</span>` : `<span class="pill">${off}</span>`;
  return head("Settings", "Keys are write-only: once saved they can't be read back from the browser. Only the background worker uses them.") + `
  <div class="grid g2">
    <div class="panel pad">
      <h3>Writing</h3>
      <div class="list" style="margin:10px 0 18px">
        <div class="spread" style="padding:8px 0"><div><b>Free AI</b><div class="small muted">Cloudflare Workers AI. No key needed.</div></div>${st(S.health.free_ai, "Ready", "After deploy")}</div>
        <div class="spread" style="padding:8px 0"><div><b>Your Claude chat</b><div class="small muted">Pick “My Claude chat” on an automation.</div></div><span class="pill ok">Ready</span></div>
        <div class="spread" style="padding:8px 0"><div><b>Claude API key</b><div class="small muted">Best quality. Used instead of free AI when saved.</div></div>${st(k.claude)}</div>
      </div>
      <div class="field"><label for="s-k">Claude API key <span class="muted">(optional)</span></label><input id="s-k" type="password" placeholder="${k.claude ? "•••••••• saved — type to replace" : "sk-ant-…"}" autocomplete="off"><div class="hint">From <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>. ${k.claude ? '<a href="#" data-clear="k">Remove saved key</a>' : ""}</div></div>
      <h3 style="margin-top:22px">Uploading</h3>
      <div class="field" style="margin-top:10px"><label for="s-z">Default Zapier webhook ${st(k.zapier)}</label><input id="s-z" type="password" placeholder="${k.zapier ? "•••••••• saved — type to replace" : "https://hooks.zapier.com/hooks/catch/…"}" autocomplete="off"><div class="hint">Used by accounts without their own webhook. ${k.zapier ? '<a href="#" data-clear="z">Remove</a>' : ""}</div></div>
      <div class="field"><label for="s-v">AI video tool webhook ${st(k.video)}</label><input id="s-v" type="password" placeholder="${k.video ? "•••••••• saved — type to replace" : "Only for the “AI video tool” source"}" autocomplete="off"><div class="hint">Receives the script and video prompt; must call back with <code>video_url</code>. ${k.video ? '<a href="#" data-clear="v">Remove</a>' : ""}</div></div>
      <button class="btn" data-act="save-keys">Save settings</button>
    </div>
    <div>
      <div class="panel pad" style="margin-bottom:16px"><h3>System status</h3><div id="health" class="small" style="margin-top:10px">Checking…</div></div>
      <div class="panel pad"><h3>Callback address</h3>
        <p class="small muted">Zapier and AI video tools report results here.</p>
        <div class="copy"><input readonly value="${esc(cb)}" aria-label="Callback address"><button class="btn ghost sm" data-copy="${esc(cb)}">Copy</button></div>
        <p class="small muted">Send <code>{"post_id","token","video_url"}</code> when a video is ready, <code>published_url</code> when it's live, or <code>error</code>. Full Zap steps are in <a href="#guide">How it works</a>.</p></div>
    </div>
  </div>`;
}
async function checkHealth() {
  const el = $("#health"); if (!el) return;
  try {
    const j = await (await fetch("/api/health")).json(); S.health = j;
    const row = (ok, t, good, bad) => `<div class="spread" style="padding:5px 0"><span>${t}</span><b class="${ok ? "ok-txt" : "bad-txt"}">${ok ? good : bad}</b></div>`;
    el.innerHTML = row(j.supabase, "Background worker", "Running", "Missing SUPABASE_SECRET_KEY") + row(j.free_ai || S.keys.claude || j.claude_fallback, "Writer", S.keys.claude ? "Claude API" : "Free AI", "None — add a key or enable AI") +
      row(j.email, "Email alerts", "On", "Off — add BREVO_API_KEY") + row(Studio.supportsMp4(), "Studio in this browser", "MP4", "WebM only") +
      row(S.keys.zapier || S.accounts.some(a => a.zapier_hook), "Uploading", "Connected", "No Zapier webhook yet");
  } catch { el.innerHTML = '<b class="bad-txt">Worker not reachable.</b> The /api routes run once the site is deployed on Cloudflare.'; }
}

/* ---------- admin ---------- */
const vAdmin = () => head("Admin", "Everyone using this Autopilot.") + `<div class="panel"><div class="list" id="admin-list"><div class="empty">Loading…</div></div></div>`;
async function loadAdmin() {
  const [u, a, p] = await Promise.all([db.from("profiles").select("*").order("created_at", { ascending: false }), db.from("accounts").select("user_id"), db.from("posts").select("user_id,status")]);
  if (u.error) return fail(u.error);
  $("#admin-list").innerHTML = u.data.map(x => `<div class="item"><span class="plat youtube sm">${ICON.accounts}</span><div><div class="t">${esc(x.email)}</div><div class="s">Joined ${fmtDate(x.created_at)} · ${(a.data || []).filter(y => y.user_id === x.id).length} accounts · ${(p.data || []).filter(y => y.user_id === x.id && y.status === "published").length} published</div></div><span class="pill ${x.role === "admin" ? "info" : ""}">${esc(x.role)}</span></div>`).join("");
}

/* ---------- modal ---------- */
function modal(title, body, onSave, saveLabel = "Save", wide, extraFoot = "") {
  $("#modal-root").innerHTML = `<div class="modal-bg"><div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-h"><h3>${title}</h3><button class="icon-btn" id="m-x" aria-label="Close">✕</button></div>
    <form id="m-form"><div class="modal-b">${body}</div>
    <div class="modal-f">${extraFoot}<button type="button" class="btn ghost" id="m-cancel">${onSave ? "Cancel" : "Close"}</button>${onSave ? `<button class="btn" id="m-save">${saveLabel}</button>` : ""}</div></form></div></div>`;
  $("#m-x").onclick = closeModal; $("#m-cancel").onclick = closeModal;
  $(".modal-bg").onmousedown = e => { if (e.target.classList.contains("modal-bg")) closeModal(); };
  document.onkeydown = e => { if (e.key === "Escape") closeModal(); };
  $("#m-form").onsubmit = async e => {
    e.preventDefault(); if (!onSave) return closeModal();
    const b = $("#m-save"); b.disabled = true;
    try { await onSave(); closeModal(); await loadAll(); render(); } catch (err) { fail(err); b.disabled = false; }
  };
  bindCopy($("#modal-root"));
  setTimeout(() => $(".modal input:not([disabled]):not([type=radio]):not([type=checkbox]),.modal textarea")?.focus(), 30);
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
    if (a === "batch-chat") batchChatModal();
    if (a === "save-keys") {
      el.disabled = true;
      const { error } = await db.rpc("save_settings", { k: $("#s-k").value.trim(), z: $("#s-z").value.trim(), v: $("#s-v").value.trim() });
      el.disabled = false; if (error) return fail(error);
      toast("Settings saved"); await loadAll(); render();
    }
  });
  m.querySelectorAll("[data-clear]").forEach(el => el.onclick = async e => {
    e.preventDefault();
    const args = { k: "", z: "", v: "" }; args[el.dataset.clear] = "-";
    const { error } = await db.rpc("save_settings", args); if (error) return fail(error);
    toast("Removed"); await loadAll(); render();
  });
  const runBtn = $("#run-today");
  if (runBtn) runBtn.onclick = async () => {
    const active = S.automations.filter(a => a.active);
    runBtn.disabled = true; runBtn.classList.add("busy");
    try { for (const a of active) await runAutomation(a, true); toast(`Started ${plural(active.length, "automation")}. Leave this tab open while videos render.`); kick(); }
    catch (e) { fail(e); }
    runBtn.classList.remove("busy"); await loadAll(); render();
    if (active.some(a => a.writer === "chat")) {
      for (let i = 0; i < 8; i++) {
        await new Promise(r => setTimeout(r, 2500));
        await loadAll();
        if (S.posts.some(p => S.watch.has(p.id) && p.status === "waiting_chat") && !S.posts.some(p => S.watch.has(p.id) && ["pending_generation", "generating"].includes(p.status))) break;
      }
      render();
      if (S.posts.some(p => p.status === "waiting_chat")) batchChatModal();
    }
  };
  m.querySelectorAll("[data-run]").forEach(el => el.onclick = async () => {
    el.disabled = true;
    try { await runAutomation(S.automations.find(a => a.id === el.dataset.run)); kick(); await loadAll(); render(); } catch (e) { fail(e); el.disabled = false; }
  });
  m.querySelectorAll("[data-toggle]").forEach(el => el.onchange = async () => {
    const { error } = await db.from("automations").update({ active: el.checked, next_run_at: null }).eq("id", el.dataset.toggle);
    if (error) return fail(error); toast(el.checked ? "Automation on" : "Automation paused"); kick(); await loadAll(); render();
  });
  m.querySelectorAll("[data-edit-auto]").forEach(el => el.onclick = () => autoForm(S.automations.find(a => a.id === el.dataset.editAuto)));
  m.querySelectorAll("[data-dup-auto]").forEach(el => el.onclick = async () => {
    const a = S.automations.find(x => x.id === el.dataset.dupAuto), keep = ["account_id", "format", "topic", "style", "cta", "video_source", "approval", "days", "run_time", "timezone", "per_run", "writer", "theme", "music"];
    const row = Object.fromEntries(keep.map(k => [k, a[k]])); row.name = a.name + " (copy)"; row.active = false;
    const { error } = await db.from("automations").insert(row); if (error) return fail(error);
    toast("Copied. The copy is paused — edit it, then turn it on."); await loadAll(); render();
  });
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
  m.querySelectorAll("[data-filter-go]").forEach(el => el.addEventListener("click", () => { S.filter = el.dataset.filterGo; }));
  m.querySelectorAll("[data-week]").forEach(el => el.onclick = () => { S.weekOffset = +el.dataset.week === 0 ? 0 : S.weekOffset + +el.dataset.week; render(); });
  m.querySelectorAll("[data-render]").forEach(el => el.onclick = () => renderPost(S.posts.find(p => p.id === el.dataset.render), true));
  if (S.view === "create") bindCreate();
  if (S.view === "quick") bindQuick();
  if (S.view === "studio") {
    startStudioPreview();
    $("#st-post").onchange = startStudioPreview;
    $$("[name=st-theme]").forEach(r => r.onchange = () => { setPref("studioTheme", r.value); startStudioPreview(); });
    $("#st-auto").onchange = e => { setPref("autoRender", e.target.checked); if (e.target.checked) pumpRender(); };
    $("#st-download").onclick = async e => {
      const btn = e.target, id = $("#st-post").value, p = id ? S.posts.find(x => x.id === id) : SAMPLE.post, a = id ? acct(p.account_id) : SAMPLE.account;
      btn.disabled = true; stopPreview();
      try {
        const out = await Studio.render(p, a, { canvas: $("#studio-canvas"), theme: document.querySelector("[name=st-theme]:checked").value, withMusic: $("#st-music").checked, onProgress: f => { $("#st-bar").style.width = Math.round(f * 100) + "%"; $("#st-msg").textContent = `Recording ${Math.round(f * 100)}%…`; } });
        const link = document.createElement("a"); link.href = URL.createObjectURL(out.blob); link.download = (p.title || "autopilot-video").replace(/[^\w\- ]+/g, "").slice(0, 50) + "." + out.ext; link.click();
        $("#st-msg").textContent = `Done: ${Math.round(out.seconds)} s ${out.ext.toUpperCase()}, ${(out.blob.size / 1048576).toFixed(1)} MB.`;
      } catch (err) { fail(err); }
      btn.disabled = false; startStudioPreview();
    };
  }
  if (S.view === "library") {
    $("#lib-file").onchange = e => e.target.files.length && uploadLibrary(e.target.files);
    const d = $("#drop");
    ["dragenter", "dragover"].forEach(ev => d.addEventListener(ev, e => { e.preventDefault(); d.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => d.addEventListener(ev, e => { e.preventDefault(); d.classList.remove("over"); }));
    d.addEventListener("drop", e => e.dataTransfer.files.length && uploadLibrary(e.dataTransfer.files));
    m.querySelectorAll("[data-post-link]").forEach(el => el.onclick = e => { e.preventDefault(); postDetail(el.dataset.postLink); });
    m.querySelectorAll("[data-ren-vid]").forEach(el => el.onclick = async () => {
      const v = S.library.find(x => x.id === el.dataset.renVid), n = prompt("Label for this video", v.name); if (!n || !n.trim()) return;
      const { error } = await db.from("library_videos").update({ name: n.trim() }).eq("id", v.id); if (error) return fail(error);
      toast("Renamed"); await loadAll(); render();
    });
    m.querySelectorAll("[data-del-vid]").forEach(el => el.onclick = async () => {
      const v = S.library.find(x => x.id === el.dataset.delVid);
      if (!confirm(`Delete ${v.name}?`)) return;
      await db.storage.from("videos").remove([v.path]);
      const { error } = await db.from("library_videos").delete().eq("id", v.id); if (error) return fail(error);
      toast("Video deleted"); await loadAll(); render();
    });
  }
  if (S.view === "settings") checkHealth();
  if (S.view === "admin") loadAdmin();
}

/* ---------- start ---------- */
(async () => {
  const { data } = await db.auth.getSession();
  if (!data.session) { showLanding(); if (location.hash === "#signup") setMode("up"); }
})();
