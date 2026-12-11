# Autopilot

Run YouTube channels and Instagram accounts on a schedule. Add accounts, create as many automations as you like
(“a finance Short every day at 6 pm on channel A”, “2 reels Mon/Wed/Fri on Instagram B”), and press **Run today** to fire them all at once.

Every post goes: **Claude writes it** (hook, script, title, description, tags, hashtags, pinned comment, thumbnail text, AI video prompt)
→ **video** (next file in a Google Drive folder, an AI video tool, or a link you paste) → optional **approval** → **upload** via Zapier → **email** via Brevo.

## What's in the repo
| Path | What it is |
|---|---|
| `public/` | The website (dashboard, automations, accounts, content, calendar, activity, settings, admin) |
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
4. Set `SITE_URL` in `wrangler.toml` to your real Worker address and push (Cloudflare redeploys from `main`).
5. Open the site, create an account, then make yourself admin in SQL:
   `update profiles set role='admin' where email='you@example.com';`
6. In the site: **Settings** → paste your Claude API key (from console.anthropic.com) → **Accounts** → add channels with their
   Zapier webhook → **Automations** → create. The Settings page has the step-by-step Zapier recipe for YouTube and Instagram.

## Webhook payload sent to Zapier
`post_id, token, callback_url, platform, account, account_handle, account_email, drive_folder, format, is_short, title,
description, caption, tags, hashtags, pinned_comment, thumbnail_text, video_url, video_source, privacy`

Report back to `POST /api/callback` with `{post_id, token, video_url}` (video ready), `{post_id, token, published_url}` (live), or `{post_id, token, error}`.

## Develop
`npm install`, `npm test`, `npx wrangler dev` (put secrets in `.dev.vars`).
