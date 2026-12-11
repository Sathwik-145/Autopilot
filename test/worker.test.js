import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/src/index.js";

// Minimal in-memory stand-in for Supabase REST, enough for one tick.
function fakeSupabase(posts) {
  const calls = [];
  globalThis.fetch = async (url, opt = {}) => {
    const u = new URL(url), path = u.pathname.replace("/rest/v1/", ""), q = u.searchParams;
    calls.push(opt.method || "GET", path);
    const match = p => [...q.entries()].every(([k, v]) => {
      if (k === "select" || k === "order" || k === "limit" || k === "or") return true;
      const [op, val] = [v.slice(0, v.indexOf(".")), v.slice(v.indexOf(".") + 1)];
      if (op === "eq") return String(p[k]) === val;
      if (op === "is") return val === "null" ? p[k] == null : String(p[k]) === val;
      if (op === "lt" || op === "lte") return p[k] && p[k] <= val;
      return true;
    });
    const json = b => new Response(JSON.stringify(b), { status: 200 });
    if (path === "posts" && (!opt.method || opt.method === "GET")) return json(posts.filter(match).map(p => ({ ...p, accounts: { platform: "youtube", name: "Money Minutes", notify: false }, automations: null })));
    if (path === "posts" && opt.method === "PATCH") { const hit = posts.filter(match); hit.forEach(p => Object.assign(p, JSON.parse(opt.body))); return json(hit); }
    if (path === "user_secrets") return json([]);
    return json([]);
  };
  return calls;
}

test("free AI writes a queued studio post and sends it to the render queue", async () => {
  const posts = [{ id: "p1", user_id: "u1", status: "pending_generation", format: "short", prompt: "SIP vs FD", video_source: "studio", needs_review: false, writer: "auto" }];
  fakeSupabase(posts);
  const env = {
    SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "k",
    AI: { run: async () => ({ response: 'Sure! {"title":"SIP beats FD","description":"d","tags":["sip"],"hashtags":["money"],"scenes":[{"heading":"H1","body":"B1"}]}' }) }
  };
  let job; await worker.scheduled({}, env, { waitUntil: p => job = p }); await job;
  assert.equal(posts[0].status, "ready_to_render");
  assert.equal(posts[0].title, "SIP beats FD");
  assert.deepEqual(posts[0].hashtags, ["#money"]);
  assert.equal(posts[0].scenes.length, 1);
});

test("chat writer posts wait for the user instead of calling any AI", async () => {
  const posts = [{ id: "p2", user_id: "u1", status: "pending_generation", format: "reel", prompt: "x", video_source: "studio", writer: "chat" }];
  fakeSupabase(posts);
  let called = false;
  const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "k", AI: { run: async () => { called = true; return {}; } } };
  let job; await worker.scheduled({}, env, { waitUntil: p => job = p }); await job;
  assert.equal(posts[0].status, "waiting_chat");
  assert.equal(called, false);
});

test("an imported Claude chat reply is routed to the render queue", async () => {
  const posts = [{ id: "p3", user_id: "u1", status: "written", title: "T", format: "short", video_source: "studio" }];
  fakeSupabase(posts);
  const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "k" };
  let job; await worker.scheduled({}, env, { waitUntil: p => job = p }); await job;
  assert.equal(posts[0].status, "ready_to_render");
});
