# Autopilot

Run YouTube channels and Instagram accounts on a schedule. Add accounts, create as many automations as you like
(“a finance Short every day at 6 pm on channel A”, “2 reels Mon/Wed/Fri on Instagram B”), and press **Run today** to fire them all at once.

Every post goes: **written** → **video** → optional **approval** → **upload** via Zapier → **email** via Brevo.

**Writers** (no key required):
- *Free AI* — Cloudflare Workers AI, built in, fully automatic (`[ai]` binding in `wrangler.toml`).
- *Claude API key* — saved in Settings; best quality, fully automatic, used instead of the free AI.
- *My Claude chat* — the post waits in “Write in Claude”; one click opens claude.ai with the prompt, you press Send and paste the reply back.

**Video sources:**
- *Built-in 2D studio* (default, free) — animated text video with music, recorded in the browser (MP4 in Chrome/Edge) and uploaded to the Supabase `videos` bucket; its public link goes to Zapier.
  Rendering happens in an open dashboard tab, so scheduled runs wait in “Ready to render” until the site is opened.
- *My video library* — upload videos made anywhere (Claude, Canva, CapCut, phone) on the Video library page; each run takes the next unused one for the account.
- *Google Drive folder*, *AI video tool* webhook, or *paste a link* (a file can also be uploaded straight into any post).

Posts set to the Claude-chat writer are written together: **Write all in Claude** puts every waiting post in one message (one Send, one paste).

**Quick video** page: one sentence in, a finished labelled video out (writes scenes, previews, records, saves to the library). **Create video** page: one prompt and one button writes the scenes, shows the preview, records the video and saves it to the library under a label. Pick any saved video by its label from a post, "Write one post", or the Library page (where you can rename it). `POST /api/write` lets this page use the free AI or your Claude key.

## What's in the repo
| Path | What it is |
|---|---|
| `public/` | The website: dashboard, automations, accounts, content, video studio, calendar, activity, how it works, settings, admin |
| `public/studio.js` | The 2D video renderer (canvas + MediaRecorder + generated music) |
| `public/prompt.js` | The writing prompt and reply parser, shared by the Worker and the browser |
| `worker/src/index.js` | One Cloudflare Worker: serves the site, runs every minute, `/api/callback`, `/api/kick`, `/api/health` |
| `worker/src/schedule.js` | Time-zone aware scheduling (tested in `test/`) |
| `schema.sql` | Supabase tables, security rules and functions (safe to re-run) |
| `wrangler.toml` | Cloudflare config, cron, and public settings |

## Setup (about 15 minutes)
1. **Supabase** → SQL Editor → paste all of `schema.sql` → Run.
   Then Authentication → URL Configuration → set Site URL to your Worker address.
2. **Cloudflare** → Workers & Pages → Create → *Import a repository* → pick this repo.
   Build command: *(empty)*. Deploy command: `npx wrangler deploy`.
3. In the Worker → Settings → Variables and secrets, add **secrets**:
   - `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API keys → secret key) — required
   - `BREVO_API_KEY` — for email notifications (and set `MAIL_FROM` in `wrangler.toml` to a Brevo-verified sender)
   - optional fallbacks for all users: `ANTHROPIC_KEY`, `ZAPIER_HOOK`, `VIDEO_HOOK`
   - Workers AI (free writer) is enabled by the `[ai]` block — nothing to add.
4. Set `SITE_URL` in `wrangler.toml` to your real Worker address and push (Cloudflare redeploys from `main`).
5. Open the site, create an account, then make yourself admin in SQL:
   `update profiles set role='admin' where email='you@example.com';`
6. In the site: **Accounts** → add channels with their Zapier webhook → **Automations** → create → press **Run today**.
   Optional: **Settings** → Claude API key. **How it works** has the step-by-step Zapier recipe for YouTube and Instagram.

## Webhook payload sent to Zapier
`post_id, token, callback_url, platform, account, account_handle, account_email, drive_folder, format, is_short, title,
description, caption, tags, hashtags, pinned_comment, thumbnail_text, video_url, video_source, privacy`

Report back to `POST /api/callback` with `{post_id, token, video_url}` (video ready), `{post_id, token, published_url}` (live), or `{post_id, token, error}`.

## Develop
`npm install`, `npm test`. For a local preview without a Cloudflare login, copy `wrangler.toml` without the `[ai]` block to `wrangler.local.toml` and run `npx wrangler dev -c wrangler.local.toml` (secrets go in `.dev.vars`).
