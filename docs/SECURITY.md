# ANIBRARY — Security checklist

What the code does today, how to check it yourself, and what is **not** covered. Nothing here was verified against a live deployment: items marked **[you]** can only be checked on your own machine/host.

## 1. Secrets
| Rule | How it is met | Check |
|---|---|---|
| No secret in browser code | Only `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_DEMO_MODE` carry the public prefix. Service key, Owner values, Resend key and `CRON_SECRET` are read only in server modules (`import "server-only"`). | `grep -rn "SERVICE_ROLE\|OWNER_\|RESEND_API_KEY\|CRON_SECRET" src` → matches only in server files. **[you]** after `npm run build`: `grep -rl "service_role\|OWNER_PASSWORD" .next/static` → must print nothing. |
| `.env.example` complete, no real values | Every variable is listed with a placeholder. `CRON_SECRET`'s placeholder is rejected at runtime. | Compare `.env.example` with `process.env` use: `grep -rhn "process.env\.[A-Z_]*" src scripts -o \| sort -u`. |
| Nobody pastes secrets into chat | Scripts print hashes/secrets to your terminal only. | — |
| Real `.env*` never committed | — | Make sure `.gitignore` lists `.env`, `.env.local`, `.env.*.local`. **[you]** |

## 2. Owner (KEY ID)
- Independent of Supabase: separate password (scrypt hash in env), TOTP with replay protection, DB-backed session cookie, lockouts after failures, revocation.
- No backdoor password, no self-promotion path, no email-only access. Sign-in **fails closed** if the security email cannot be sent (unless you set the dev-only `OWNER_ALLOW_NO_EMAIL=true`: never in production).
- Every admin page calls `requireOwnerPage()` and every admin API calls `requireOwnerApi()`/`withOwner` first; the layout alone is never trusted. A signed-in member opening `/admin` is sent to `/403`.
- Every privileged action writes to the append-only `admin_audit_logs` (field names and ids only, never values).
- **Decisions still open [you]:** scrypt is used instead of Argon2id (`OWNER_PASSWORD_HASH`); Owner sign-in needs the database, so it does not work while Supabase is down.

## 3. Database (RLS)
- Row Level Security is on for every table; deny by default. Column-level grants protect sensitive columns (e.g. `profiles`, `video_sources`, `community_posts.image_url`, `avatar_url`).
- Lessons baked into migrations: revoke the *table* privilege and re-grant a column list (a column `REVOKE` alone does nothing); soft-deletes go through definer functions; policies that read their own table use a definer helper.
- Check: `psql "$DATABASE_URL" -f supabase/tests/<n>.sql` (9 suites, 220 checks passed on PostgreSQL 16 here). **[you]** re-run after `supabase db push` against a real project.

## 4. Requests and APIs
- Every state-changing API checks same-origin (`sameOrigin`) and uses a zod schema; members' APIs go through `withUser` (verified user, JSON body). Multipart routes (avatar, post picture, Owner upload) do their own origin + auth + size + type check.
- Uploads: type is read from the file bytes (name and declared MIME ignored), size-capped, stored under server-chosen random paths, no user write policy on any bucket, pictures from members wait in a private bucket for the Owner.
- Cron endpoints (`/api/cron/*`) need `Authorization: Bearer $CRON_SECRET`, compared in constant time; short or placeholder secrets are refused.
- Mentions, titles and chat text are rendered as text by React (no `dangerouslySetInnerHTML` except the JSON-LD tag, which escapes `<`).
- Rate limits: in-memory per instance (best effort) on the OTP, password, username, search, community, comment and upload routes; Owner login limits are database-backed. **[you]** add an edge/WAF rate limit and Supabase Auth limits (Authentication → Rate Limits) because serverless runs many instances.

## 5. Headers
Sent on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera/microphone/geolocation off), `Strict-Transport-Security`. `/admin/*` and `/api/auth/*` are `Cache-Control: no-store`.
**Not set: a Content-Security-Policy.** The player embeds third-party sources and hls.js, so a CSP must be tuned to your actual providers; add one before launch. **[you]**

## 6. Video sources
Only sources the Owner is authorized to distribute are entered by the Owner; there is no scraping, no DRM circumvention, and the site never invents a source. Embeds load in a sandboxed iframe and cannot be synced in Watch together.

## 7. Privacy
Profiles, library and activity visibility are user-controlled and enforced in the database. Security alerts (new sign-in, password change) are in-app only and never emailed by the notification job. Deleting an account (Owner → Users) cascades the member's data.

## 8. Before you go live
1. `npm install && npm audit --omit=dev` and fix findings. 2. `npm run typecheck && npm run lint && npm test && npm run build`. 3. Run the SQL suites and Playwright. 4. Set Supabase Auth rate limits and custom SMTP (`docs/EMAIL_SETUP.md`). 5. Add a CSP. 6. Create the Storage buckets (`avatars`, `post-images`, `post-images-pending`, `site-art`) and confirm the first two are as intended (`avatars`, `post-images`, `site-art` public; `post-images-pending` private). 7. Set `CRON_SECRET` and a caller for `/api/cron/reminders` and `/api/cron/emails`. 8. Run the bundle scan in section 1. 9. Walk through the Owner login once and confirm the alert email arrives.
