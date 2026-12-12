// Shared by the Worker (automatic writing) and the browser ("Write in Claude chat").
export const FORMAT_GUIDE = {
  video: "a long-form YouTube video (16:9). Title up to 70 characters, description 1200–2000 characters with chapters, 15–25 tags. 10–14 scenes.",
  short: "a YouTube Short (under 60 seconds, vertical 9:16). Hook in the first 2 seconds. Title up to 60 characters including #shorts, description up to 300 characters, 8–15 tags. 5–7 scenes.",
  reel: "an Instagram Reel (15–60 seconds, vertical 9:16). 'title' is the first caption line (hook). 'description' is the full caption under 1800 characters with line breaks. 15–25 hashtags. 5–7 scenes.",
  post: "an Instagram video post (4:5). 'title' is the hook line, 'description' is the caption under 1800 characters. 15–25 hashtags. 4–6 scenes."
};

export function buildPrompt(post, account = {}, automation = {}) {
  return `You are the head of content for the ${account.platform === "instagram" ? "Instagram" : "YouTube"} account "${account.name || "my channel"}"${account.handle ? ` (${account.handle})` : ""}.
Niche: ${account.niche || "general"}. Audience: ${account.audience || "broad"}. Write everything in ${account.language || "English"}.
You are writing ${FORMAT_GUIDE[post.format] || FORMAT_GUIDE.short}
${automation.style ? `Style and tone: ${automation.style}\n` : ""}${automation.cta ? `Call to action: ${automation.cta}\n` : ""}Topic: ${post.prompt || automation.topic || "a fresh, high-interest topic for this niche"}
Pick one specific, surprising angle — never a generic title.

The video is a 2D animated text video. "scenes" are the on-screen slides: "heading" is max 8 words, "body" is max 22 words, both punchy and readable.

Reply with ONLY one JSON object, no markdown, using exactly these keys:
${KEYS}`;
}

const KEYS = '{"title":"","description":"","tags":[""],"hashtags":["#"],"pinned_comment":"","thumbnail_text":"max 5 words","scenes":[{"heading":"","body":""}],"script":"full voice-over script","video_prompt":"one paragraph describing visuals for an AI video tool"}';

// One prompt that writes several posts at once (one Send in Claude chat, one paste back).
export function buildBatchPrompt(items) {
  const briefs = items.map(({ post, account = {}, automation = {} }, i) =>
    `POST ${i + 1}: ${account.platform === "instagram" ? "Instagram" : "YouTube"} account "${account.name || ""}"${account.handle ? ` (${account.handle})` : ""}. Niche: ${account.niche || "general"}. Language: ${account.language || "English"}.
Format: ${FORMAT_GUIDE[post.format] || FORMAT_GUIDE.short}
${automation.style ? `Style: ${automation.style}. ` : ""}${automation.cta ? `Call to action: ${automation.cta}. ` : ""}Topic: ${post.prompt || automation.topic || "a fresh topic for this niche"}`).join("\n\n");
  return `You are the head of content for my social accounts. Write ${items.length} separate post${items.length > 1 ? "s" : ""} below. Pick a specific, surprising angle for each — never generic.
Each video is a 2D animated text video: "scenes" are on-screen slides, "heading" max 8 words, "body" max 22 words.

${briefs}

Reply with ONLY a JSON array of exactly ${items.length} object${items.length > 1 ? "s" : ""}, in the same order (POST 1 first), no markdown. Each object uses exactly these keys:
${KEYS}`;
}

function clean(o) {
  const list = v => Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 40) : String(v || "").split(/[,\s]+/).filter(Boolean);
  const scenes = (Array.isArray(o.scenes) ? o.scenes : [])
    .map(s => typeof s === "string" ? { heading: s, body: "" } : { heading: String(s.heading || s.title || "").slice(0, 120), body: String(s.body || s.text || "").slice(0, 240) })
    .filter(s => s.heading).slice(0, 16);
  return {
    title: String(o.title || "").slice(0, 100), description: String(o.description || ""), tags: list(o.tags),
    hashtags: list(o.hashtags).map(h => h.startsWith("#") ? h : "#" + h), pinned_comment: o.pinned_comment || null,
    thumbnail_text: o.thumbnail_text || null, script: o.script || null, video_prompt: o.video_prompt || null, scenes
  };
}

// Turn a model reply into clean post fields. Throws if there is no JSON.
export function parseReply(text) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("No JSON found in the reply. Copy Claude's whole answer.");
  return clean(JSON.parse(text.slice(a, b + 1)));
}

// Parse a batch reply: a JSON array (or a single object for one post).
export function parseBatch(text, expected) {
  const a = text.indexOf("["), b = text.lastIndexOf("]"), o = text.indexOf("{");
  if (o < 0) throw new Error("No JSON found in the reply. Copy Claude's whole answer.");
  let arr;
  if (a >= 0 && b > a && a < o) arr = JSON.parse(text.slice(a, b + 1));
  else arr = [JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1))];
  if (!Array.isArray(arr)) arr = [arr];
  const out = arr.filter(o => o && typeof o === "object").map(clean);
  if (expected && out.length !== expected) throw new Error(`Claude returned ${out.length} posts but ${expected} were asked for. Ask Claude to “return all ${expected} as one JSON array”, then paste again.`);
  if (out.some(o => !o.title)) throw new Error("One of the posts has no title. Copy Claude's whole answer.");
  return out;
}
