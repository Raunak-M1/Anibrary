# ANIBRARY — Build plan for the remaining features

How to use: the user says "BUILD_PLAN.md padho aur agla adhoora hissa banao, phir tick karo."
Take the first part that still has ☐ items, build it fully, test what can be tested, tick ☐ → ☑ here, and add one line to the log at the bottom. One part per session. Do not start the next part unless the user asks.

Rules (from the master prompt, never break them)
- Never put service-role keys, SMTP credentials or secrets in frontend code; never invent real credentials; keep `.env.example` complete.
- Owner never authenticates through Supabase; every privileged request is verified on the server; no backdoor, no plaintext passwords.
- Only embed video sources the Owner is authorized to distribute. No scraping, no DRM bypass.
- No fake data when an external API is unavailable; show a clear empty or setup state.
- Never say a test passed unless it ran and passed. Say what was not run.
- Do not ask the user to paste passwords, keys or SMTP credentials into chat.
- Notes: Next.js 16 async `cookies()`/`params`; Tailwind v4 tokens; route group `src/app/(site)`; RLS with column-level grants; admin uses the registry in `src/lib/admin/resources.ts`; tests run via the shim in the scratchpad (see README "Verification").

Status legend: ☐ to do · ☑ done · ⚙ needs the user's own setup (cannot be finished here)

## Part 1 — Anime page, search, discovery
- ☑ Anime page: poster and backdrop images
- ☑ Anime page: related anime and recommendations
- ☑ Anime page: available audio and subtitle languages
- ☑ Search the alternate-titles list (`alt_titles`)
- ☑ Filters: tags, season, rating, release date, sub/dub, audio language
- ☑ Mobile slide-over filter panel
- ☑ Suggestions, autocomplete, recent and trending searches
- ☑ Search debouncing and request cancellation
- ☑ Hero: genre tags and artwork image (read `homepage_banners` too)
- ☑ Popular Genres section on home
- ☑ Watchlist shortcut on anime cards
- ☑ Use skeleton states on the main pages

## Part 2 — Player page and schedule
- ☑ Episode thumbnails and release dates in the list (anime page and player page)
- ☑ Watched marks and progress percentage in the episode list (already in the code; confirmed by reading it, not by running it)
- ☑ Related anime under the player
- ☑ Comments under the player (new table, RLS, report + Owner hide)
- ☑ Audio track selection that also works with separate streams (a language on another server is listed and switches the server)
- ☑ Schedule: poster on rows
- ☑ Reminders: deliver them (cron endpoint + workflow; ⚙ you must set CRON_SECRET and the caller)
- ⚙ Schedule auto-fill from a metadata provider (needs your own provider credentials; the schedule stays manual until then)

## Part 3 — Profile, avatar, settings
- ☑ Avatar upload (server-side upload, bytes-based type check, 512 KB cap, no user write policy on the bucket; ⚙ untested against live Storage)
- ☑ Avatar image and dropdown menu in the header
- ☑ Profile: recently watched and favourites (respecting the visibility settings)
- ☑ Watching-activity visibility control
- ☑ Settings tabs: Display (theme, density), Notifications, Integrations (⚠ light theme never viewed in a browser; Integrations is an honest "not available yet" page)
- ☑ Default subtitle language (setting + player applies it)
- ☑ Live username availability check in Settings
- ✘ Prefill age: dropped on purpose. Browsers have no autofill field for age, so nothing real can be prefilled
- ☑ File upload validation (shared helper `src/lib/uploads.ts`, 7 tests)

## Part 4 — Notifications and community
- ☑ Notifications: new episodes in followed anime
- ☑ Notifications: mentions
- ☑ Notifications: platform announcements
- ☑ Notifications: account security events
- ☑ Notification preferences per type
- ☑ Email notifications (only when SMTP is configured; ⚙ set RESEND_API_KEY + EMAIL_FROM, never sent live from here)
- ☑ Community: trending posts, post search, tags
- ☑ Community: threaded replies on screen
- ☑ Community: image attachments with moderation (private queue, Owner approves; ⚙ untested against live Storage)
- ☑ News: category filter and search

## Part 5 — Watch2gether
- ☑ Rooms, invite links, room chat, synced playback (host-controlled; members poll every 2 s — no Supabase Realtime needed; ⚙ never tried with two real browsers)

## Part 6 — Admin extras
- ☑ Dashboard: active users, recent activity, requests, reports
- ☑ Hero banners actually drive the home hero (done in Part 1: `getFeatured` merges `homepage_banners`; banner form now has an anime picker)
- ☑ Anime: genres, tags and related-anime editing
- ☑ Poster and backdrop upload (Owner-only, bytes-checked, public `site-art` bucket; ⚙ untested against live Storage)
- ☑ Pickers: choose Anime → Season → Episode from menus (no pasted IDs)
- ☑ View server mappings and source availability
- ☑ Player appearance and control layout options; check that player defaults reach guests
- ☑ Delete user accounts from the panel
- ☑ Appearance: logo upload, footer text, navigation visibility, card style
- ☑ SEO: Open Graph image, canonical URLs, structured data
- ☑ Feature toggles, basic analytics (toggles hide nav/footer links and make pages + APIs answer 404; analytics = sign-ups, watching activity, top-added anime from existing tables; there is NO page-view tracking)
- ☑ Routes `/admin/homepage`, `/admin/appearance`, `/admin/audit-logs` (aliases or redirects)
- ☑ Unauthorized (403) page (a signed-in member opening /admin lands on /403; the page itself loads with HTTP 200, not a real 403 status)

## Part 7 — Quality and docs (what can be done here)
- ☑ ESLint config file so `npm run lint` works (`eslint.config.mjs`; syntax-checked only, ESLint never ran)
- ☑ Caching for public data (settings 60 s, filter options 5 min, cleared on Owner save; viewer-dependent pages stay dynamic; ⚙ `next build` must confirm the Next 16 cache API)
- ☑ Standalone security checklist doc
- ☑ Step-by-step SMTP and email setup guide
- ☑ Metadata API integration notes (AniList or similar)
- ☑ Playwright tests for the new pages (`tests/e2e/pages.spec.ts`; written, NOT run)
- ☑ Update README and the verification table honestly

## Part 8 — ⚙ Needs the user's own computer or accounts
These cannot be ticked from the cloud workspace. The exact commands and expected results are in `docs/LAUNCH_GUIDE.md`, with two helper scripts (`npm run check:env`, `npm run scan:bundle`, both tested here on throwaway folders). ⚙ stays until you have done it.
- ⚙ `npm install`, full `tsc`, `next build`, `npm run lint`, `npm audit`
- ⚙ Run Playwright and open the whole site in a real browser
- ⚙ Create a Supabase project, run migrations, set Supabase auth limits, set SMTP (secrets go in `.env` only)
- ⚙ Live Supabase integration tests and real email delivery
- ⚙ Scan the built browser bundle for secrets
- ⚙ Section 28 acceptance tests end to end
- ⚙ AniList / MyAnimeList OAuth (needs the user's own app credentials)
- ⚙ Owner password hashing: scrypt is used instead of Argon2id (decision for the user)
- ⚙ Owner login when Supabase is down (needs a separate store; decision for the user)

## Log
- 2026-11-30 · Part 1 built. Ran: 69 unit tests pass (8 new, via shim), 99 SQL checks pass on PostgreSQL 16 (incl. new migration 4), strict tsc on search-params passes, 0 syntax and 0 import problems over 142 files. NOT run: next build, full tsc, browser, live Supabase (embedded inner-join filters and the suggest route are untested against a real PostgREST).
- 2026-11-30 · Part 2 built. Found and fixed an existing bug: users could not delete their own posts/comments (RLS rejected the plain UPDATE of deleted_at); now done through `delete_own_content()`. Ran: 75 unit tests pass (6 new), 125 SQL checks pass on PostgreSQL 16 (25 new, incl. the delete bug), strict tsc on selection.ts + search-params.ts, 0 syntax / 0 import problems over 147 files. NOT run: next build, full tsc, browser, the cron endpoint against a live site.
- 2026-12-01 · Part 3 built. Also fixed: Preferences page asked for a `languages.name` column that does not exist (it is `label`), so the audio-language list was always empty; the "community notifications" switch now actually silences reply notifications. Ran: 85 unit tests pass (10 new), 140 SQL checks pass on PostgreSQL 16 (15 new), strict tsc on selection/search-params/uploads, 0 syntax / 0 import problems over 157 files. NOT run: next build, full tsc, browser (light theme, header menu, canvas resize), live Supabase Storage.
- 2026-12-01 · Part 4 built. New: new-episode trigger (watching/favourite, 3-day cap, deduped), mentions, Owner announcements, security-event alerts, per-type preferences that really filter, email cron (opt-in, claims rows before sending, never security), community search/trending/tags/threaded replies/delete-own, post pictures via private queue + Owner review, news category + search. Ran: 95 unit tests pass (10 new), 166 SQL checks pass on PostgreSQL 16 across 7 suites (27 new), strict tsc on community-text/uploads/search-params/selection, 0 syntax / 0 import problems over 160 files. NOT run: next build, full tsc, browser (threaded UI, canvas image shrink, admin forms), live Supabase Storage, live email, PostgREST inner-join tag filter.
- 2026-12-02 · Part 5 built (Watch2gether). Migration 8: column-locked rooms, 3-open-rooms limit, `join_room()` (code checked in the database, 20 people max), `room_roster()`, `room_state()` (age from the database clock), chat table with flood guard, host removes members, closed rooms stay closed. API `/api/rooms`, pages `/rooms`, `/rooms/[id]`, `/rooms/join/[code]`, "Watch together" button on the player, VideoPlayer got an optional controller/lock (default behaviour unchanged). Ran: 106 unit tests pass (11 new), 211 SQL checks pass on PostgreSQL 16 across 8 suites (45 new), strict tsc on rooms/community-text/uploads/search-params/selection, 0 syntax / 0 import problems over 167 files. NOT run: next build, full tsc, browser, two real clients syncing, embed sources (cannot be synced; the room says so).
- 2026-12-02 · Part 6 built (Admin extras). New: dashboard (active viewers, requests, tickets, 14-day charts, recent activity), pickers (Anime → Season → Episode → Source, servers, languages) replacing pasted IDs, `/admin/links/[id]` (poster/backdrop upload, genres, tags, related), `/admin/mappings`, delete-account (type the username), `/admin/appearance` (logo, footer, hidden nav, card style, feature switches), SEO (OG image, canonical, JSON-LD on anime pages), player option toggles that reach guests, `/admin/homepage` + `/admin/audit-logs` aliases, `/403`. Migration 9 adds the public `site-art` bucket. Ran: 118 unit tests pass (23 new), 220 SQL checks pass on PostgreSQL 16 across 9 suites (9 new; the bucket check was SKIPPED because the test database has no Storage), strict tsc on 7 pure files, 0 syntax / 0 import problems over 182 files. NOT run: next build, full tsc, browser (pickers, uploader, light/compact styles, logo), live Storage, PostgREST embeds used by the new admin pages.
- 2026-12-02 · Part 7 done. Added `eslint.config.mjs`, `src/lib/cache.ts` (settings + filter options cached, cleared by Owner saves), `docs/SECURITY.md`, `docs/EMAIL_SETUP.md`, `docs/METADATA_API.md` (AniList limits checked against its docs page; nothing integrated), `tests/e2e/pages.spec.ts`, and a README rewrite (stale "not built" items removed, caching/lint/docs sections, honest list of what was never seen in a browser). Ran: 118 unit tests pass (unchanged), 0 syntax / 0 import problems over 183 files, `node --check` on the ESLint config. NOT run: ESLint, next build (cache API unconfirmed), Playwright, live email.
- 2026-12-02 · Part 8 prepared (cannot be completed here). Added `docs/LAUNCH_GUIDE.md` (install/build, Supabase, browser walk-through, tests, deploy, acceptance list, the two open decisions with a suggestion each), `scripts/check-env.mjs` and `scripts/scan-bundle.mjs`. Ran: both scripts on throwaway fixtures (clean bundle → exit 0, planted service_role JWT + secret value → exit 1, missing dir → exit 2, placeholder env → reports each problem without printing values). All Part 8 items remain ⚙: they need your computer or accounts. The "Section 28" list is derived from this plan, not from the original text, which was not available.
