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
{"title":"","description":"","tags":[""],"hashtags":["#"],"pinned_comment":"","thumbnail_text":"max 5 words","scenes":[{"heading":"","body":""}],"script":"full voice-over script","video_prompt":"one paragraph describing visuals for an AI video tool"}`;
}

// Turn a model reply into clean post fields. Throws if there is no JSON.
export function parseReply(text) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("No JSON found in the reply. Copy Claude's whole answer.");
  const o = JSON.parse(text.slice(a, b + 1));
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
