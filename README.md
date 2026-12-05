# Autopilot
1. Supabase: SQL Editor -> run `schema.sql`. Auth -> URL Configuration: add your Cloudflare Pages URL.
2. Edit `config.js` (project URL) and `wrangler.toml` (SUPABASE_URL, MAIL_FROM).
3. Push to GitHub, then Cloudflare Pages -> Connect to Git (no build command, output dir `/`).
4. Worker: `npx wrangler secret put SUPABASE_SECRET_KEY`, `BREVO_API_KEY` (and optional `ANTHROPIC_KEY`, `ZAPIER_HOOK`), then `npx wrangler deploy`.
5. Sign up on the site, then in SQL: `update profiles set role='admin' where email='you@example.com';`
6. Zapier: Catch Hook -> YouTube "Upload Video" / Instagram for Business "Publish Reel". Paste the hook URL in Credentials.
