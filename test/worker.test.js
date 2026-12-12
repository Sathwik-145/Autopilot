import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/src/index.js";

// Minimal in-memory stand-in for Supabase REST, enough for one tick.
function fakeSupabase(posts) {
  const calls = [];
  globalThis.fetch = async (url, opt = {}) => {
    const u = new URL(url), path = u.pathname.replace("/rest/v1/", ""), q = u.searchParams;
    if (u.pathname === "/auth/v1/user") return new Response(JSON.stringify(opt.headers?.Authorization === "Bearer good" ? { id: "u1" } : { msg: "bad" }), { status: opt.headers?.Authorization === "Bearer good" ? 200 : 401 });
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
    if (path === "library_videos" && (!opt.method || opt.method === "GET")) return json((globalThis.LIB || []).filter(v => v.post_id == null));
    if (path === "library_videos" && opt.method === "PATCH") { const v = (globalThis.LIB || []).find(x => x.id === q.get("id").slice(3) && x.post_id == null); if (v) Object.assign(v, JSON.parse(opt.body)); return json(v ? [v] : []); }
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

test("library source takes the next unused video, then reports an empty library", async () => {
  globalThis.LIB = [{ id: "v1", url: "https://x/v1.mp4", post_id: null }];
  const posts = [
    { id: "p4", user_id: "u1", account_id: "a1", status: "written", title: "One", format: "short", video_source: "library" },
    { id: "p5", user_id: "u1", account_id: "a1", status: "written", title: "Two", format: "short", video_source: "library" }
  ];
  fakeSupabase(posts);
  const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "k" };
  let job; await worker.scheduled({}, env, { waitUntil: p => job = p }); await job;
  // the same tick goes on to publishing (which fails here: no webhook in the test), so check the video assignment itself
  const done = posts.filter(p => p.video_url), waiting = posts.filter(p => p.status === "needs_video");
  assert.equal(done.length, 1);
  assert.equal(done[0].video_url, "https://x/v1.mp4");
  assert.equal(waiting.length, 1);
  assert.match(waiting[0].error, /library is empty/);
  assert.equal(globalThis.LIB[0].post_id, done[0].id);
});

test("/api/write needs a valid login and then writes with the free AI", async () => {
  fakeSupabase([]);
  const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "k", AI: { run: async () => ({ response: '{"title":"Hi","scenes":[{"heading":"A"}]}' }) } };
  const call = tok => worker.fetch(new Request("https://s/api/write", { method: "POST", headers: { authorization: "Bearer " + tok }, body: JSON.stringify({ prompt: "Write a short video about saving money every month" }) }), env, { waitUntil() {} });
  assert.equal((await call("bad")).status, 401);
  const ok = await call("good"), j = await ok.json();
  assert.equal(ok.status, 200); assert.equal(j.by, "Free AI"); assert.match(j.text, /"title":"Hi"/);
});
