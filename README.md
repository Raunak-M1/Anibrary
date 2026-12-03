# ANIBRARY — Your Anime. Your Library.

Guest-first anime discovery and library platform. Next.js (App Router) · TypeScript (strict) · Tailwind v4 · Supabase (users) · independent KEY ID auth (Owner).

> **Status: feature-complete first version, written but not yet run end-to-end.** Everything below was authored and partially verified in a sandbox with no network, so `npm install`, `next build`, ESLint, Playwright and every live Supabase/email call are **unrun**. Read [Verification actually performed](#verification-actually-performed) and [What is NOT built](#what-is-not-built) before going live.

## Quick start

```bash
npm install
cp .env.example .env.local        # fill in values; see "key id and supabase server.template.md"
npm run dev
```

With no Supabase configured the site runs in **demo mode** (`NEXT_PUBLIC_DEMO_MODE=true`): the homepage, search and detail pages show invented, clearly-badged placeholder titles. Demo mode never enables login or fakes an account.

Requires Node ≥ 22.18 for the `owner:*` scripts (they run the TypeScript source directly); the app itself needs ≥ 20.9.

## Database

```bash
supabase db push                              # applies supabase/migrations/*.sql
psql "$DATABASE_URL" -f supabase/seed.sql     # optional demo content (is_demo = true, no video links)
```

Remove demo content any time: `delete from public.anime where is_demo;`

**Client note:** tables with column-level grants (`profiles`, `video_sources`, `anime_requests`) must be queried with explicit column lists, never `select *`.

## Owner (KEY ID) bootstrap

Full steps are in `key id and supabase server.template.md`. In short:

```bash
npm run owner:hash        # → OWNER_PASSWORD_HASH (scrypt; password never stored)
npm run owner:mfa         # → OWNER_TOTP_SECRET (add to an authenticator app)
openssl rand -base64 48   # → OWNER_SESSION_SECRET
npm run owner:bootstrap   # creates the single owner_accounts row; refuses if one exists
```

Then sign in on the normal `/login` page with the Owner email + password, enter the authenticator code, and you land in the KEY ID panel at `/admin`. A security email is sent on every successful sign-in; **sign-in fails closed if that email cannot be sent** (set `RESEND_API_KEY` + `EMAIL_FROM`).

## What is built

| Area | State |
|---|---|
| Design system (near-black + neon-lime), original logo, a11y (skip link, focus rings, reduced motion, labelled controls) | done |
| Database: 40+ tables, constraints, RLS, column-level grants, append-only audit log, demo seed (no video links), leaderboard function | done, **verified on PostgreSQL 16** |
| Owner KEY ID auth: scrypt → TOTP (replay-protected) → DB session, revocation, lockouts, alert emails, fail-closed | done; logic unit-tested |
| Unified `/login`, two-page signup (email OTP → profile with live username availability + suggestions), OTP backup login, forgot/reset/change password, sign out everywhere | written; **never run against live Supabase** |
| Public: home (hero, DB-driven sections, Continue Watching), search, anime detail (Watch Now, watchlist), schedule (timezone, reminders), community (posts, comments, reactions, reports), news, guides/FAQ, requests (duplicate detection), support tickets, leaderboard, status | written, not run in a browser |
| Player `/watch/[episodeId]`: DB-driven servers/languages, audio vs subtitle distinct, declared-only qualities, skip from stored timestamps, resume, Auto Next, remember last server/language, retry/error states | selection logic unit-tested; UI never run in a browser |
| Account: library (tabs, search, sort, progress), public profile (RLS-respecting), settings (account, preferences, privacy, security), notifications + header bell | written, not run |
| Owner panel `/admin`: dashboard; CRUD for anime, seasons, episodes, servers, languages, video sources, audio/subtitle tracks, banners, homepage sections, news, guides, categories, schedule; users (suspend/ban/reinstate), community moderation, requests, support replies; settings (branding/accent, announcement, maintenance, SEO, incident, player defaults); audit-log viewer | written; registry validation unit-tested; **UI never run** |
| Site-level: maintenance gate (Owner bypass), announcement banner, accent override, `sitemap.xml`, `robots.txt` | written, not run |
| Tests: Vitest unit tests, SQL suites, Playwright smoke + page/API gate tests (`tests/e2e/smoke.spec.ts`, `pages.spec.ts`, demo mode) | unit + SQL executed; **Playwright never executed** |

## What is NOT built

Nothing below exists. The UI does not link to it or shows an explicit “not available yet” note:

- AniList / MyAnimeList import and sync, and schedule auto-fill (the Integrations tab says "not available yet"; design notes: [`docs/METADATA_API.md`](docs/METADATA_API.md)). Needs your own provider setup.
- Per-device session list (Supabase does not expose one; “Sign out of all devices” is provided instead) and email change.
- Points that accrue on their own: the leaderboard is computed live from completed episodes and posts instead.
- Bulk import; subtitle file upload (subtitles are https URLs you host; posters, backdrops, logo and share image *can* be uploaded).
- Dash playback, DRM. Watch together cannot sync `embed` sources.
- Page-view analytics (the dashboard charts use existing tables only).
- A Content-Security-Policy header (see [`docs/SECURITY.md`](docs/SECURITY.md)), a real HTTP 403 status on `/403`, and CI configuration beyond the reminders workflow.
- **Never looked at in a browser:** light theme, compact density/cards, header avatar menu, canvas image resize, threaded comments, admin pickers and uploader, Watch together.

## Documentation
- [`docs/LAUNCH_GUIDE.md`](docs/LAUNCH_GUIDE.md) — start here: every step that needs your computer or accounts, with commands and expected results (`npm run check:env`, `npm run scan:bundle`).
- [`docs/SECURITY.md`](docs/SECURITY.md) — what is protected how, how to check it, and the pre-launch list.
- [`docs/EMAIL_SETUP.md`](docs/EMAIL_SETUP.md) — Supabase SMTP + Resend + the email cron, step by step.
- [`docs/METADATA_API.md`](docs/METADATA_API.md) — AniList notes (not integrated), rate limits, field mapping.

## Caching
Public, viewer-independent reads are cached with `unstable_cache` (`src/lib/cache.ts`): site settings for 60 s and the filter-panel choices (genres, tags, languages) for 5 min, using the cookie-free anon client. Saving a setting or editing catalog data in the admin panel clears them immediately (`revalidateTag(tag, "max")`); a failed database read is never cached. Pages that depend on who is signed in (header, library, watch, community, rooms) stay dynamic on purpose. This code was written against the Next.js 16 API from memory and has **not been built**; if `next build` rejects `unstable_cache` or the two-argument `revalidateTag`, adjust `src/lib/cache.ts` only: it is the single place that touches them.

## Lint
`npm run lint` runs ESLint 9 with `eslint.config.mjs` (Next.js core-web-vitals + TypeScript rules). The config and a syntax check of it exist; ESLint itself has never run here, so expect some first-run warnings to fix.

## Verification actually performed

| Check | Result |
|---|---|
| Migrations (9) apply from scratch on PostgreSQL 16 (stub of Supabase roles/`auth`), then `seed.sql` | pass (4 demo anime, 5 servers, 6 languages, **0 video sources**) |
| `supabase/tests/10_rls_tests.sql` — RLS / constraint / privilege checks incl. Owner tables unreachable, audit log immutable | 52/52 pass |
| `supabase/tests/20_player_queries.sql` — player's exact column lists, upserts, report pattern under real grants | 14/14 pass |
| `supabase/tests/70_notifications_community.sql` — new-episode notifications, announcements, tags, trending, image columns/queue | 27/27 pass |
| `supabase/tests/80_watch_rooms.sql` — rooms, invite join, roster, chat, host-only control, limits, closing | 45/45 pass |
| `supabase/tests/90_site_settings_guests.sql` — public settings reach guests, nobody but the server writes them | 9/9 pass (bucket check skipped: no Storage in the test DB) |
| `supabase/tests/30_content_rls.sql` — community/support/requests/reports/notifications rules, suspended + banned users, leaderboard visibility and scoring | 32/32 pass |
| `supabase/tests/40_search_alt.sql` — alternate titles are searchable and stay in sync | 1/1 pass |
| `supabase/tests/50_episode_comments.sql` — episode comments RLS, soft-delete function and its ownership rules, reminder state | 25/25 pass |
| `supabase/tests/60_avatars_activity.sql` — avatar_url is server-only; recent activity respects profile, activity and ban rules | 15/15 pass |
| `tests/unit/*.test.ts` — 118 tests (RFC 4226 vectors, scrypt, tokens, Owner login flow, lockouts, replay, fail-closed email, player rules, shared validation, **admin registry/settings validation**) | 118/118 pass* |
| Strict `tsc` (`strict`, `noUncheckedIndexedAccess`) on the pure modules: search params, validation, usernames, ratelimit, player selection, admin registry + settings, owner password/totp/token/service | pass |
| TypeScript parser over every `.ts/.tsx/.mjs` file (183 in `src`, 13 tests/scripts) | 0 syntax errors; **semantic type-check of React/Next code not possible here** |
| Script check that every `@/…` and relative import resolves and every named import is actually exported | 0 problems across 183 files |
| Static greps: service-role/secret env names appear only in server modules; no client component imports server-only code | pass |

\* Executed through a small `node:test` shim because Vitest could not be installed (no network). **Run `npm install && npm test` yourself.**

**Not run — do these before launch:** `npm install` (package versions were chosen from memory; then `npm audit`), full `tsc`/`npm run typecheck`, `npm run lint`, `next build` (also confirms the caching code), Playwright (`npx playwright install chromium && npm run test:e2e`), the app in a real browser (player, hls.js, fullscreen, PiP, forms), any live Supabase call, any email delivery, Tailwind accent override in a browser.

## Profile pictures (Supabase Storage)

Migration 6 creates a **public** `avatars` bucket (512 KB limit, PNG/JPEG/WebP only). Users have no write policy on it: pictures are uploaded through `/api/account/avatar`, which checks the file type from its bytes, enforces the size, stores it under `<user id>/` with the service role and then sets `profiles.avatar_url` (users cannot set that column themselves). The browser also crops to a square and re-encodes to WebP first, which removes camera metadata. If the bucket was not created (older Supabase setups), create it in the dashboard with the same name and make it public. Not run against a live Supabase project.

## Reminders and the scheduled job

Reminders set on the schedule page are delivered by `GET|POST /api/cron/reminders`, which must be called every 5–15 minutes with `Authorization: Bearer $CRON_SECRET`. Set `CRON_SECRET` (16+ random characters; the `.env.example` placeholder is rejected) on your host, then pick one caller:
- **GitHub Actions:** `.github/workflows/reminders.yml` is included; add repository secrets `SITE_URL` and `CRON_SECRET`.
- **Vercel Cron:** needs a plan that allows sub-daily crons (the free Hobby plan runs crons once a day at most).
- **Supabase `pg_cron` + `pg_net`:** call the same URL with the header.
Each reminder fires once (claimed through `notified_at`), and episodes that aired more than 48 hours ago are never announced. Not run against a live site here.

## Player notes (read before adding sources)

- **Provider types:** `hls` (via hls.js, native on Safari), `mp4`, `embed` (sandboxed iframe). `dash` is accepted by the schema but **not played**, so such sources are never offered.
- **Quality menu** appears only for `hls` via hls.js, and lists only qualities that are both declared on the source *and* present in the stream manifest. MP4 has one URL, so it has no quality switching; the embed provider controls its own. Native-HLS Safari cannot switch quality.
- **Audio switching** works when one HLS stream carries several audio renditions. If the database lists a language the stream doesn't actually expose, the player shows a notice instead of pretending to switch. Model separate-stream dubs as separate servers.
- **Subtitles:** WebVTT files (`file_url`, `format = 'vtt'`) are shown via `<track>`; other formats are not offered. A subtitle with no `file_url` is matched to a track inside the stream, or a notice is shown. Your CDN must send CORS headers for subtitle files and for HLS manifests/segments.
- **Embeds** can't report playback, so skip buttons, quality and progress tracking are unavailable for them (and the UI says so).
- **Switching server** keeps the current position; the new source shows a loading state and, on failure, an error with Retry. Nothing is reported as switched until the new source can play.
- Progress writes are throttled client-side (every 15 s while playing, plus pause/end/tab-hide); there is no server-side rate limit on `/api/player/progress` yet.

## Security design (summary)

- Owner status exists only as a row in `owner_accounts` (singleton) created by the bootstrap script. No endpoint creates or promotes an Owner; `user_roles` cannot hold `owner`; users have no privileges on Owner tables.
- Knowing the Owner email only selects the login path. Access requires password **and** TOTP **and** a live DB session, re-verified on every admin request (`requireOwnerPage` / `requireOwnerApi`).
- Cookies: `HttpOnly`, `Secure` (prod), `SameSite=Strict`, `__Host-` prefix in production; POSTs also require same-origin.
- The service-role key is imported only by `server-only` modules.
- Known limitation: rate limiting is DB-backed per IP + global. A determined attacker can trigger the global cap and temporarily lock the Owner out (MFA still protects the account); put a WAF/edge rate limit in front for production.
- `video_sources.authorization_note` is mandatory: record who authorised each source. Only integrate media you are licensed to distribute.

## Supabase project settings you must apply

- **Auth → Email:** enable “Confirm email”; set the OTP length/expiry you want and put the same expiry in `SUPABASE_OTP_EXPIRY_SECONDS`. Edit the “Magic link/OTP” email template so it shows `{{ .Token }}` (the 6-digit code).
- **Auth → URL configuration:** add `<SITE_URL>/auth/callback` to the redirect allow-list (password-reset links use it).
- **Rate limits:** the in-app limiters are per-instance and best-effort. Keep Supabase's own email/OTP limits enabled and add an edge/WAF limit.
- **Never** expose the service-role key to the browser; it is read only by `server-only` modules.

## Maintenance mode

`/admin → Settings` can switch on maintenance. It gates the public pages only (route group `src/app/(site)`); `/login`, `/admin` and `/api` stay reachable so the Owner can sign in and switch it off.

## Deploy (Vercel)

Set every variable from `.env.example` as a project secret (server-only ones **without** the `NEXT_PUBLIC_` prefix), apply the migrations, run `owner:bootstrap` from a trusted machine, deploy, then sign in once and confirm the alert email arrives. `.vercelignore` keeps the template, scripts and seed out of the deployment.

## Notifications, email and community pictures (Part 4)
- New episodes notify members who are *watching* or have *favourited* the anime (database trigger; episodes older than 3 days are skipped; one notification per episode). Mentions (`@username`), replies, announcements and security alerts (new sign-in, password change, sign out everywhere) also arrive in the bell. Each type can be switched off in Settings → Notifications (security alerts cannot).
- **Email** is opt-in per member and only works when `RESEND_API_KEY` and `EMAIL_FROM` are set. `/api/cron/emails` (same `CRON_SECRET` bearer as reminders; already in `.github/workflows/reminders.yml`) sends up to 100 pending notifications per run; security alerts are never sent from it. Without the keys it answers 503 and the toggle shows "not available".
- **Announcements:** Admin → Community → "Send an announcement" (Owner only, audited, recipient count shown).
- **Post pictures:** members upload one picture (shrunk in the browser to under 1 MB WebP) to the private `post-images-pending` bucket; the Owner approves it under Admin → Community, which copies it to the public `post-images` bucket. Members cannot write `image_url` themselves. Not run against live Storage.
- Community: search, newest/trending, `#tags`, threaded replies (3 levels), delete your own post/comment. News: category chips and search.

## Watch2gether (Part 5)
Press **Watch together** under any episode → a room opens; share the invite link (`/rooms/join/<code>`, 43 random characters, checked inside the database). Up to 20 people, 3 open rooms per host. The **host** controls play, pause, seek and episode (same anime); everyone else's player follows automatically (re-syncs only when more than 2 s off) and keeps its own server and language. Chat is plain text, 500 characters, flood-limited. The host can remove people, make a new invite link, or close the room (closed rooms cannot reopen). Sync works by members polling the room every 2 s, so no Supabase Realtime setup is needed. Limits: an `embed` source cannot be synced (the page says so); browsers may block auto-play for followers, who then see a "Tap to join playback" button. Never tried with two real browsers.

## Owner panel extras (Part 6)
- **Dashboard:** members, new sign-ups, active viewers (7 days), open reports/tickets, pending requests, 14-day charts, newest members, latest Owner actions. There is no page-view analytics; the "watching" chart counts saved progress rows.
- **Pickers:** wherever a form used to ask for an ID, choose Anime → Season → Episode (→ Source) from menus.
- **Artwork:** Admin → Anime → "Artwork upload, genres, tags & related". Files go to the public `site-art` bucket (3 MB; type read from the bytes). Genres, tags and related titles are saved as exactly the lists you send.
- **Mappings:** `/admin/mappings` shows episode × server with the stored sources (it does not test playback).
- **Appearance & features:** logo, footer text, hidden header links, card style, and on/off switches for Community, Requests, Watch together, News, Guides, Leaderboard. A switched-off feature disappears from the menus and answers 404.
- **Player options** (speed/quality/PiP buttons, defaults) are public settings, so guests get them too (SQL-tested).
- **SEO:** social-share image setting, canonical URLs, and schema.org JSON-LD (Movie / TVSeries) on anime pages.
- **Delete account:** Admin → Users → "Delete account" (you must type the username). Permanent.
- `/403` is shown to a signed-in member who opens /admin. `/admin/homepage` and `/admin/audit-logs` redirect to Sections and Audit.


