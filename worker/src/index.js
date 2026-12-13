// Autopilot Worker: serves the website, runs every minute, and receives callbacks.
//
// Pipeline for every post:
//   pending_generation -> generating -> [waiting_chat -> written -> routing] ->
//     (ready_to_render -> rendering_video | rendering | needs_video | review | scheduled) -> publishing -> published
//   failed can happen at any step.
//
// Secrets (Cloudflare dashboard -> Worker -> Settings -> Variables, type "Secret"):
//   SUPABASE_SECRET_KEY  (required)  Supabase -> Project Settings -> API keys -> secret key
//   BREVO_API_KEY        (optional)  email notifications
//   ANTHROPIC_KEY        (optional)  fallback Claude API key for every user
//   ZAPIER_HOOK          (optional)  fallback publish webhook
//   VIDEO_HOOK           (optional)  fallback AI video generator webhook
// Binding AI (wrangler.toml [ai]) = free Cloudflare Workers AI writer, used when no Claude key is saved.
import { nextRun } from "./schedule.js";
import { buildPrompt, parseReply } from "../../public/prompt.js";

export default {
  async scheduled(_e, env, ctx) { ctx.waitUntil(tick(env)); },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      if (req.method === "OPTIONS") return new Response(null, { headers: cors });
      try {
        if (url.pathname === "/api/health") return json({ ok: true, time: new Date().toISOString(), supabase: !!env.SUPABASE_SECRET_KEY, email: !!env.BREVO_API_KEY, free_ai: !!env.AI, claude_fallback: !!env.ANTHROPIC_KEY });
        if (url.pathname === "/api/kick" && req.method === "POST") { ctx.waitUntil(tick(env)); return json({ ok: true }); }
        if (url.pathname === "/api/callback" && req.method === "POST") return await callback(req, env);
        if (url.pathname === "/api/write" && req.method === "POST") return await writeApi(req, env);
        return json({ error: "Not found" }, 404);
      } catch (e) { return json({ error: String(e.message || e) }, 500); }
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response("Autopilot worker is running");
  }
};

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "POST,GET,OPTIONS" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...cors } });
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- Supabase REST with the secret key ----------
async function sb(env, path, opt = {}) {
  if (!env.SUPABASE_SECRET_KEY) throw new Error("SUPABASE_SECRET_KEY is not set on the Worker");
  const r = await fetch(env.SUPABASE_URL + "/rest/v1/" + path, {
    ...opt,
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: "Bearer " + env.SUPABASE_SECRET_KEY, "Content-Type": "application/json", Prefer: "return=representation", ...(opt.headers || {}) }
  });
  const t = await r.text();
  if (!r.ok) throw new Error("Supabase " + r.status + ": " + t.slice(0, 300));
  return t ? JSON.parse(t) : [];
}
const patch = (env, table, filter, body) => sb(env, `${table}?${filter}`, { method: "PATCH", body: JSON.stringify(body) });
const updPost = (env, id, body) => patch(env, "posts", "id=eq." + id, body);
// Move a post between statuses atomically so overlapping runs never handle it twice.
const claim = async (env, id, from, to) => (await patch(env, "posts", `id=eq.${id}&status=eq.${from}`, { status: to })).length > 0;
const log = (env, p, message, level = "info") =>
  sb(env, "activity", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: p.user_id, post_id: p.id || null, automation_id: p.automation_id || null, level, message: String(message).slice(0, 500) }) }).catch(() => {});

const secretCache = new Map();
async function secrets(env, uid) {
  if (!secretCache.has(uid)) {
    const [s] = await sb(env, "user_secrets?user_id=eq." + uid + "&select=*");
    secretCache.set(uid, s || {});
  }
  return secretCache.get(uid);
}
async function userEmail(env, uid) {
  const [u] = await sb(env, "profiles?id=eq." + uid + "&select=email");
  return u?.email;
}
async function mail(env, to, subject, html) {
  if (!to || !env.BREVO_API_KEY || !env.MAIL_FROM) return;
  try {
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ sender: { email: env.MAIL_FROM, name: "Autopilot" }, to: [{ email: to }], subject, htmlContent: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6">${html}<p style="color:#667">— Autopilot · <a href="${esc(env.SITE_URL || "")}">open dashboard</a></p></div>` })
    });
  } catch (_) { /* email is best effort */ }
}
const notify = async (env, p, subject, html) => {
  if (p.accounts && p.accounts.notify === false) return;
  await mail(env, await userEmail(env, p.user_id), subject, html);
};
const callbackUrl = env => (env.SITE_URL || "").replace(/\/$/, "") + "/api/callback";

// ---------- main loop ----------
async function tick(env) {
  secretCache.clear();
  const steps = [scheduleAutomations, recoverStuck, generate, route, publish];
  for (const step of steps) { try { await step(env); } catch (e) { console.log(step.name, e.message); } }
}

// 1. Turn due automations into queued posts.
async function scheduleAutomations(env) {
  const now = new Date();
  for (const a of await sb(env, "automations?active=is.true&next_run_at=is.null&select=*&limit=200"))
    await patch(env, "automations", `id=eq.${a.id}&next_run_at=is.null`, { next_run_at: nextRun(a.run_time, a.timezone, a.days, now).toISOString() });

  const due = await sb(env, `automations?active=is.true&next_run_at=lte.${now.toISOString()}&select=*,accounts(*)&limit=50`);
  for (const a of due) {
    const next = nextRun(a.run_time, a.timezone, a.days, now).toISOString();
    const won = await patch(env, "automations", `id=eq.${a.id}&next_run_at=eq.${encodeURIComponent(a.next_run_at)}`, { next_run_at: next, last_run_at: now.toISOString() });
    if (!won.length) continue;
    await queueFromAutomation(env, a, now);
    await log(env, { user_id: a.user_id, automation_id: a.id }, `“${a.name}” ran on schedule and queued ${a.per_run} ${a.format}${a.per_run > 1 ? "s" : ""}`);
  }
}
async function queueFromAutomation(env, a, when) {
  const rows = Array.from({ length: a.per_run || 1 }, () => ({
    user_id: a.user_id, account_id: a.account_id, automation_id: a.id, format: a.format, prompt: a.topic,
    video_source: a.video_source, needs_review: a.approval === "review", writer: a.writer || "auto", theme: a.theme || "midnight", music: a.music !== false,
    publish_at: when.toISOString(), status: "pending_generation"
  }));
  await sb(env, "posts", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(rows) });
}

// Posts that got stuck mid-step (Worker restarted) go back one step after 10 minutes.
async function recoverStuck(env) {
  const old = new Date(Date.now() - 10 * 60000).toISOString();
  await patch(env, "posts", `status=eq.generating&updated_at=lt.${old}`, { status: "pending_generation" });
  await patch(env, "posts", `status=eq.routing&updated_at=lt.${old}`, { status: "written" });
  const older = new Date(Date.now() - 20 * 60000).toISOString(); // browser tab closed mid-render
  await patch(env, "posts", `status=eq.rendering_video&updated_at=lt.${older}`, { status: "ready_to_render" });
  await patch(env, "posts", `status=eq.publishing&updated_at=lt.${old}`, { status: "failed", error: "Publishing timed out. Check your Zapier history, then press Retry." });
}

// 2. Write the content: Claude API key -> Claude; otherwise free Workers AI; or hand over to Claude chat.
async function writeWithAI(env, s, prompt) {
  const key = s.anthropic_key || env.ANTHROPIC_KEY;
  if (key) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      signal: AbortSignal.timeout(40000),
      body: JSON.stringify({ model: env.CLAUDE_MODEL || "claude-sonnet-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] })
    });
    const j = await r.json();
    if (!r.ok) throw new Error("Claude: " + (j.error?.message || JSON.stringify(j)).slice(0, 300));
    return { text: j.content.map(c => c.text || "").join(""), by: "Claude" };
  }
  if (env.AI) {
    let last;
    for (const model of [env.FREE_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct"]) {
      try {
        const out = await Promise.race([env.AI.run(model, { messages: [{ role: "system", content: "You reply with one valid JSON object only." }, { role: "user", content: prompt }], max_tokens: 2000 }), new Promise((_, rej) => setTimeout(() => rej(new Error("timed out after 20 s")), 20000))]);
        const text = typeof out?.response === "string" ? out.response : JSON.stringify(out?.response ?? out);
        parseReply(text); // make sure it is usable before accepting
        return { text, by: "Free AI" };
      } catch (e) { last = e; }
    }
    throw new Error("Free AI could not write this post: " + (last?.message || "unknown error"));
  }
  throw new Error("No writer available. Add a Claude API key in Settings, or enable Workers AI on the Worker.");
}

async function generate(env) {
  const list = await sb(env, "posts?status=eq.pending_generation&select=*,accounts(*),automations(*)&order=created_at&limit=6");
  for (const p of list) {
    if (!await claim(env, p.id, "pending_generation", "generating")) continue;
    try {
      if (!p.accounts) throw new Error("This post has no account. Edit it and pick an account.");
      if (p.writer === "chat") {
        await updPost(env, p.id, { status: "waiting_chat", error: null });
        await log(env, p, `“${(p.prompt || "").slice(0, 60)}” is ready to write in Claude chat`);
        continue;
      }
      const s = await secrets(env, p.user_id);
      const { text, by } = await writeWithAI(env, s, buildPrompt(p, p.accounts, p.automations || {}));
      const content = parseReply(text);
      const next = await afterContent(env, { ...p, ...content }, s);
      await updPost(env, p.id, { ...content, error: null, ...next });
      await log(env, p, `${by} wrote “${content.title}” → ${label(next.status)}`);
    } catch (e) {
      await updPost(env, p.id, { status: "failed", error: String(e.message).slice(0, 500) });
      await log(env, p, "Writing failed: " + e.message, "error");
      await notify(env, p, "Autopilot: a post failed", `<p>A ${esc(p.format)} for <b>${esc(p.accounts?.name)}</b> failed while writing:</p><p>${esc(e.message)}</p>`);
    }
  }
}
const label = s => ({ ready_to_render: "ready to render", rendering: "making video", needs_video: "needs video", review: "needs approval", scheduled: "scheduled" }[s] || s);

// Posts written in Claude chat (status "written") get routed to the video step here.
async function route(env) {
  for (const p of await sb(env, "posts?status=eq.written&select=*,accounts(*)&limit=10")) {
    if (!await claim(env, p.id, "written", "routing")) continue;
    try {
      const next = await afterContent(env, p, await secrets(env, p.user_id));
      await updPost(env, p.id, { error: null, ...next });
      await log(env, p, `Claude chat reply imported for “${p.title}” → ${label(next.status)}`);
    } catch (e) {
      await updPost(env, p.id, { status: "failed", error: String(e.message).slice(0, 500) });
      await log(env, p, "Routing failed: " + e.message, "error");
    }
  }
}

// Decide where a freshly written post goes next.
async function afterContent(env, p, s) {
  const ready = p.needs_review ? "review" : "scheduled";
  if (p.video_source === "studio") return { status: p.video_url ? ready : "ready_to_render" };
  if (p.video_source === "library") {
    if (p.video_url) return { status: ready };
    const acc = p.account_id ? `&or=(account_id.eq.${p.account_id},account_id.is.null)` : "";
    const free = await sb(env, `library_videos?user_id=eq.${p.user_id}&post_id=is.null${acc}&order=created_at&limit=5`);
    for (const v of free) {
      const won = await patch(env, "library_videos", `id=eq.${v.id}&post_id=is.null`, { post_id: p.id, used_at: new Date().toISOString() });
      if (won.length) return { status: ready, video_url: v.url };
    }
    await notify(env, p, "Autopilot: video library is empty", `<p>“${esc(p.title)}” for <b>${esc(p.accounts?.name)}</b> is written, but there are no unused videos left. Upload more in Library.</p>`);
    return { status: "needs_video", error: "Video library is empty for this account. Upload more videos in Library, or add a link here." };
  }
  if (p.video_source === "ai") {
    if (p.video_url) return { status: ready };
    const hook = s.video_hook || env.VIDEO_HOOK;
    if (!hook) throw new Error("No AI video webhook. Add one in Settings → Video generator, or switch this automation to Google Drive.");
    const vertical = ["short", "reel"].includes(p.format);
    const r = await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      post_id: p.id, token: p.callback_token, callback_url: callbackUrl(env), platform: p.accounts?.platform, account: p.accounts?.name,
      format: p.format, aspect_ratio: vertical ? "9:16" : "16:9", duration_seconds: vertical ? 45 : 480,
      title: p.title, script: p.script, video_prompt: p.video_prompt, thumbnail_text: p.thumbnail_text, drive_folder: p.accounts?.drive_folder || null
    }) });
    if (!r.ok) throw new Error("Video generator webhook returned " + r.status);
    return { status: "rendering" };
  }
  if (p.video_source === "manual" && !p.video_url) {
    await notify(env, p, "Autopilot: add a video", `<p>“${esc(p.title)}” is written. Add the video link in the dashboard to publish it.</p>`);
    return { status: "needs_video" };
  }
  if (p.needs_review) await notify(env, p, "Autopilot: ready for review", `<p>“${esc(p.title)}” for <b>${esc(p.accounts?.name)}</b> is waiting for your approval.</p>`);
  return { status: ready };
}

// 3. Hand finished posts to Zapier (or any webhook) to upload.
async function publish(env) {
  const now = new Date().toISOString();
  const list = await sb(env, `posts?status=eq.scheduled&or=(publish_at.is.null,publish_at.lte.${now})&select=*,accounts(*)&order=publish_at&limit=10`);
  for (const p of list) {
    if (!await claim(env, p.id, "scheduled", "publishing")) continue;
    const a = p.accounts || {};
    try {
      const s = await secrets(env, p.user_id), hook = a.zapier_hook || s.zapier_hook || env.ZAPIER_HOOK;
      if (!hook) throw new Error("No publish webhook. Add the Zapier hook on the account or in Settings.");
      const caption = [p.description, (p.hashtags || []).join(" ")].filter(Boolean).join("\n\n");
      const z = await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        post_id: p.id, token: p.callback_token, callback_url: callbackUrl(env),
        platform: a.platform, account: a.name, account_handle: a.handle, account_email: a.email, drive_folder: a.drive_folder,
        format: p.format, is_short: p.format === "short", title: p.title, description: p.description, caption,
        tags: (p.tags || []).join(","), hashtags: (p.hashtags || []).join(" "), pinned_comment: p.pinned_comment,
        thumbnail_text: p.thumbnail_text, video_url: p.video_url, video_source: p.video_source, privacy: "public"
      }) });
      if (!z.ok) throw new Error("Publish webhook returned " + z.status);
      await updPost(env, p.id, { status: "published", error: null });
      await log(env, p, `Sent “${p.title}” to ${a.platform === "instagram" ? "Instagram" : "YouTube"} (${a.name})`, "success");
      await notify(env, p, "Published: " + p.title, `<p>Your ${esc(p.format)} <b>${esc(p.title)}</b> was sent to ${esc(a.platform)} · ${esc(a.name)}.</p>`);
    } catch (e) {
      await updPost(env, p.id, { status: "failed", error: String(e.message).slice(0, 500) });
      await log(env, p, "Publishing failed: " + e.message, "error");
      await notify(env, p, "Autopilot: publishing failed", `<p>“${esc(p.title)}” could not be published: ${esc(e.message)}</p>`);
    }
  }
}

// ---------- callbacks from Zapier / video generators ----------
// POST /api/callback  {post_id, token, video_url?, published_url?, error?}
async function callback(req, env) {
  const b = await req.json().catch(() => ({}));
  if (!b.post_id || !b.token) return json({ error: "post_id and token are required" }, 400);
  const [p] = await sb(env, `posts?id=eq.${encodeURIComponent(b.post_id)}&callback_token=eq.${encodeURIComponent(b.token)}&select=*,accounts(*)`);
  if (!p) return json({ error: "Unknown post or wrong token" }, 404);
  if (b.error) {
    await updPost(env, p.id, { status: "failed", error: String(b.error).slice(0, 500) });
    await log(env, p, "External service reported: " + b.error, "error");
    return json({ ok: true, status: "failed" });
  }
  const body = {};
  if (b.video_url) {
    body.video_url = String(b.video_url);
    if (["rendering", "needs_video", "ready_to_render", "failed"].includes(p.status)) body.status = p.needs_review ? "review" : "scheduled";
    await log(env, p, "Video is ready for “" + p.title + "”");
  }
  if (b.published_url) {
    body.published_url = String(b.published_url); body.status = "published"; body.error = null;
    await log(env, p, "Live: " + b.published_url, "success");
  }
  if (Object.keys(body).length) await updPost(env, p.id, body);
  return json({ ok: true, status: body.status || p.status });
}

// POST /api/write {prompt}  (Authorization: Bearer <user's Supabase access token>)
// Lets the Create video page write scenes on demand with the user's key, the server's key, or the free AI.
async function writeApi(req, env) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in first." }, 401);
  const r = await fetch(env.SUPABASE_URL + "/auth/v1/user", { headers: { apikey: env.SUPABASE_SECRET_KEY || "", Authorization: "Bearer " + token } });
  const user = r.ok ? await r.json() : null;
  if (!user?.id) return json({ error: "Your session expired. Sign in again." }, 401);
  const b = await req.json().catch(() => ({}));
  const prompt = String(b.prompt || "").slice(0, 8000);
  if (prompt.length < 20) return json({ error: "Write the idea first." }, 400);
  const { text, by } = await writeWithAI(env, await secrets(env, user.id), prompt);
  return json({ text, by });
}
