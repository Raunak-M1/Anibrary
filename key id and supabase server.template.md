# key id and supabase server — configuration template

> **Do not put real values in this file.** It lives at the repository root, outside
> `src/` and `public/`, so Next.js never serves it. It is also excluded from git
> (see `.gitignore`) and from the Vercel deployment (see `.vercelignore`) once you
> create your filled-in copy. Real values belong in `.env.local` (development) or
> your host's secret store (production) only.

Copy the values you need into `.env.local`. The environment variable name for each
field is shown in `code` form.

---

## 1. OWNER KEY ID CONFIGURATION

| Field | Placeholder | Env variable |
|---|---|---|
| Owner Email | `owner@example.com` | `OWNER_EMAIL` |
| Owner Password | `YOUR_OWNER_PASSWORD` → store only its **scrypt hash** | `OWNER_PASSWORD_HASH` |
| Owner Identity | `KEY ID` | (fixed label shown in the admin panel) |
| Owner Authentication | Independent server-side authentication (no Supabase) | — |
| Owner Session Secret | `YOUR_OWNER_SESSION_SECRET` | `OWNER_SESSION_SECRET` |
| Owner MFA Configuration | `YOUR_MFA_CONFIGURATION` (base32 TOTP secret) | `OWNER_TOTP_SECRET` |
| Owner Notification Email | `owner@example.com` | `OWNER_NOTIFICATION_EMAIL` |

**Why a hash and not the password:** the app never needs the plaintext password, so it
is never stored. You type the password once into a local script, which prints a hash.

## 2. SUPABASE SERVER CONFIGURATION

| Field | Placeholder | Env variable |
|---|---|---|
| Supabase Project URL | `https://your-project.supabase.co` | `NEXT_PUBLIC_SUPABASE_URL` |
| Supabase Publishable/Anon Key | `YOUR_SUPABASE_PUBLIC_KEY` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Supabase Server Secret | `YOUR_SUPABASE_SECRET_KEY` | `SUPABASE_SERVICE_ROLE_KEY` |

Only the first two are safe for the browser. The server secret has no `NEXT_PUBLIC_`
prefix on purpose and must stay that way.

---

## 3. SETUP INSTRUCTIONS

### Where to enter the real Owner credentials
1. `cp .env.example .env.local`
2. Set `OWNER_EMAIL` and `OWNER_NOTIFICATION_EMAIL` to your address.
3. Generate the password hash (prompts without echo, prints only the hash):
   `npm run owner:hash`
   Paste the output into `OWNER_PASSWORD_HASH`.
4. Generate the session secret: `openssl rand -base64 48` → `OWNER_SESSION_SECRET`.

### Where to configure Supabase credentials
1. Create a project at supabase.com.
2. Project Settings → API: copy the project URL and the public (anon/publishable) key
   into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Copy the secret (service-role) key into `SUPABASE_SERVICE_ROLE_KEY` — server env only.
4. Apply the schema: `supabase db push` (or run `supabase/migrations/*.sql` in order
   in the SQL editor).
5. Authentication → Providers → Email: enable, and enable "Confirm email".
   Authentication → SMTP Settings: configure your SMTP provider so OTP mail is delivered.

### Server-side environment variables
- Development: `.env.local` (git-ignored).
- Vercel: Project Settings → Environment Variables. Mark `SUPABASE_SERVICE_ROLE_KEY`,
  `OWNER_*` and `RESEND_API_KEY` as **Sensitive**, scope them to Production/Preview only
  as needed, and never prefix them with `NEXT_PUBLIC_`.

### Initialising the first Owner account (bootstrap)
After the migrations are applied and `.env.local` is filled in:
```
npm run owner:mfa        # prints a TOTP secret + otpauth:// URI; add to your authenticator app
                         # put the secret in OWNER_TOTP_SECRET
npm run owner:bootstrap  # inserts the owner_accounts row (role = 'owner') via the service key
```
The bootstrap script refuses to run if an owner row already exists. There is no HTTP
endpoint that creates or promotes an Owner, and no Supabase user can be given the
Owner role.

### MFA and security notifications
- MFA is mandatory for Owner login (TOTP, 6 digits, ±1 step window, replay-protected).
- Owner login **fails closed** if the alert email cannot be sent, unless
  `OWNER_ALLOW_NO_EMAIL=true` (development only).
- Set `RESEND_API_KEY` and `EMAIL_FROM` (verified sender domain) for alerts on every
  successful login and on repeated failures (rate limited to one alert per 15 minutes).

### Deploying the authentication backend
- The Owner endpoints are Next.js Route Handlers under `src/app/api/auth/`; they deploy
  with the app. They need the Node.js runtime (they use `node:crypto`) — already set via
  `export const runtime = "nodejs"`.
- Serve only over HTTPS; session cookies are `Secure; HttpOnly; SameSite=Strict`.
- After first deploy, log in once and confirm the alert email arrives before sharing the URL.
- Rotate `OWNER_SESSION_SECRET` to sign out every Owner session immediately.
