# ANIBRARY — Launch guide (the steps only you can do)

Everything in the code was written and tested in a sandbox with **no network, no npm, no browser and no Supabase**. This guide is the list of what remains, in order, with the exact command and what a good result looks like. Tick each box yourself. If a result differs from "Expected", stop there and fix it before moving on.

Never paste passwords, keys or SMTP credentials into chat. They go into `.env.local` (your computer) or your host's environment settings.

---
## 1. Install and build (your computer, Node ≥ 22.18)
| Step | Command | Expected |
|---|---|---|
| ☐ Install | `npm install` | finishes without `ERR!`. (Versions in `package.json` were chosen from memory; if one does not exist, change it to the nearest real version.) |
| ☐ Type check | `npm run typecheck` | no output, exit 0. **This is the first time the React/Next code is type-checked**; expect a few errors to fix. |
| ☐ Lint | `npm run lint` | no errors (warnings are fine). First run may show things to tidy. |
| ☐ Unit tests | `npm test` | all pass (118 passed when run through the sandbox shim). |
| ☐ Dependency audit | `npm run audit` | no *high* or *critical*. |
| ☐ Build | `npm run build` | ends with the route table and no error. If it complains about `unstable_cache` or `revalidateTag` fix only `src/lib/cache.ts`. |
| ☐ Run it | `cp .env.example .env.local` then `npm run dev` | http://localhost:3000 opens in **demo mode** (badge says demo). |

## 2. Environment check
☐ `npm run check:env` — lists every variable by name with ✓/✗, never prints values. Expected: all required lines ✓ before launch (demo mode needs none).

## 3. Supabase project
1. ☐ Create a project at supabase.com. Use a **second, throwaway project** for the tests in section 5.
2. ☐ Copy the project URL and the *anon/public* key into `.env.local`; copy the *service role* key into `SUPABASE_SERVICE_ROLE_KEY` (server-only; never `NEXT_PUBLIC_`).
3. ☐ Apply the database: `npx supabase link --project-ref <ref>` then `npx supabase db push`. Expected: 9 migrations applied. Optional demo content: `psql "$DATABASE_URL" -f supabase/seed.sql` (get `DATABASE_URL` from Project Settings → Database).
4. ☐ Storage → check these buckets exist (the migrations create them; if one is missing create it by hand): `avatars` (public, 512 KB), `post-images` (public, 1 MB), `post-images-pending` (**private**, 1 MB), `site-art` (public, 3 MB).
5. ☐ Authentication settings and SMTP: follow [`EMAIL_SETUP.md`](EMAIL_SETUP.md) section A (custom SMTP, `{{ .Token }}` in templates, OTP expiry, rate limits, URL configuration).
6. ☐ Owner account: `npm run owner:hash`, `npm run owner:mfa` (scan the QR/secret into an authenticator app), `openssl rand -base64 48` for `OWNER_SESSION_SECRET`, put all three in `.env.local`, then `npm run owner:bootstrap`. Expected: "owner account created"; running it again refuses.
7. ☐ Set `NEXT_PUBLIC_DEMO_MODE=false`, restart, run `npm run check:env`.

## 4. Browser walk-through (first time the UI is seen)
Open the site on a phone-width window **and** a desktop window. Tick what works; note what does not.
- ☐ Guest: home, search with filters (mobile slide-over), anime page, schedule — no account asked for.
- ☐ Sign up with a real email: code arrives, profile page, live username check, sign in/out, forgot password.
- ☐ Add to library from a card, change status, see it in Library.
- ☐ Player (needs a source you are authorized to distribute): play, pause, seek, server switch keeps position, language switch, skip intro, auto-next, fullscreen, picture-in-picture.
- ☐ Comments under the player, community post with tags + picture, reply thread, delete your own post.
- ☐ Settings → Display: light theme and compact density (**never seen before: check contrast and layout**); Notifications toggles; avatar upload and crop.
- ☐ Two browsers: Watch together — host plays/pauses/seeks, the guest follows; chat; remove; close.
- ☐ Owner: sign in at `/login` with the Owner email → code → `/admin`. Create anime/season/episode/source through the pickers, upload a poster, edit genres/tags/related, send an announcement, approve a pending post picture, change Appearance (logo, hidden links, card style) and a feature switch, delete a throwaway account.
- ☐ A signed-in normal member opening `/admin` lands on `/403`.

## 5. Automated browser and database tests
| Step | Command | Expected |
|---|---|---|
| ☐ Playwright | `npx playwright install chromium` then `npm run test:e2e` | all pass on desktop + mobile projects (written, never run: fix the tests or the code if one fails). |
| ☐ SQL suites (throwaway project **only**) | `for f in supabase/tests/[1-9]*.sql; do psql "$SCRATCH_DATABASE_URL" -v ON_ERROR_STOP=1 -f $f; done` | each ends with an "ALL … PASSED" line. They were written against a stub of Supabase's roles; on the real project a few set-up lines may need adjusting. Suites roll back, but do not point them at production. |

## 6. Bundle secret scan
☐ `npm run build && npm run scan:bundle` — Expected: "✓ No server-only VALUES…". Exit code 1 means a secret reached the browser bundle: do not deploy; find the client file that imports server code. A "Note" about a secret's *name* is not a failure.
☐ Also: open the deployed site → DevTools → Network → look through responses for your service key. Expected: nothing.

## 7. Deploy (Vercel) and scheduled jobs
1. ☐ Import the repo. Add every variable from `.env.example` as a Project Environment Variable (server-only ones **without** `NEXT_PUBLIC_`).
2. ☐ Deploy, then open `/status`: no setup warnings.
3. ☐ `CRON_SECRET` + a caller for `/api/cron/reminders` and `/api/cron/emails` every 5–10 minutes (GitHub Actions file included; secrets `SITE_URL`, `CRON_SECRET`).
4. ☐ Sign in as Owner once; the alert email must arrive (it will refuse to sign you in otherwise).
5. ☐ Add a Content-Security-Policy and an edge/WAF rate limit ([`SECURITY.md`](SECURITY.md) sections 4–5).

## 8. Acceptance test (end to end)
I do not have the original specification's "Section 28" text in front of me, so this list is **derived from the build plan, not copied from it**. Compare it with your original document and add anything missing.
☐ Guest can browse and watch without signing in · ☐ every protected action asks for sign-in · ☐ two-page email-OTP signup works · ☐ the Owner needs password + code, and a normal account can never reach `/admin` · ☐ no secret in the browser bundle · ☐ RLS: a member cannot read another member's private data (try with two accounts) · ☐ only authorized sources are listed · ☐ when a service is down the page shows an error/empty state, never invented content · ☐ mobile layout usable · ☐ keyboard-only: skip link, focus rings, forms labelled.

## 9. Not built, needs your own accounts
- **AniList / MyAnimeList sign-in or import:** register your own application with each service (they give you a client id/secret → server-only env variables), then it can be built. Design notes: [`METADATA_API.md`](METADATA_API.md). MyAnimeList is a different API and needs OAuth.
- **Metadata-provider schedule auto-fill:** same.

## 10. Two decisions that are yours
**A. Owner password hashing: scrypt or Argon2id.** The Owner hash uses Node's built-in scrypt: no extra dependency, accepted by current OWASP guidance when its cost settings are high enough. Argon2id is OWASP's first choice and resists GPU cracking somewhat better. Switching means adding an Argon2 package, changing `src/lib/owner/password*.ts` and `scripts/owner-hash-password.mjs`, and generating a new hash (the old one will not verify). *My suggestion:* keep scrypt for launch (the Owner login is also protected by TOTP, lockouts and the secret hash living only in env), and switch only if you want the stronger default.

**B. Owner login when Supabase is down.** Today the Owner session and lockout data live in the database, so if Supabase is unreachable the Owner **cannot** sign in (it fails closed). Options: (1) accept it (simplest, safest; you wait for Supabase to return); (2) a second small store (another database or key-value service) just for Owner sessions: more moving parts and one more thing to secure; (3) an env-only emergency login: this is a backdoor risk and I recommend against it. *My suggestion:* option 1 at launch.

---
### Quick commands
```
npm run check:env     # variables present and not placeholders (no values printed)
npm run scan:bundle   # after build: secrets in the browser bundle?
npm run audit         # dependency vulnerabilities
```
