# Launching ANIBRARY from a phone

For someone with only an Android phone. Everything below runs in the phone browser (Desktop site mode helps) and in Termux.
Never paste passwords, keys or hashes into any chat. Type them only into Supabase, Vercel or Termux.

Status before you start: the site is deployed on Vercel in demo mode (no database). These steps connect the database and the Owner login.

## 1. Create the Supabase project
1. Sign in at supabase.com and choose **New project**.
2. Pick a region near your users and set a database password. Save it in a password manager. The site does not need it.
3. Wait until the project says it is ready.

## 2. Create the tables (one paste)
1. In the repo on GitHub open `supabase/all_in_one.sql`, tap **Raw**, select all and copy.
2. In Supabase open **SQL Editor → New query**, paste, tap **Run**. It should finish with "Success" and no red error.
3. Repeat with `supabase/seed.sql`. This adds four clearly labelled demo titles (names start with "Demo:"). Skip it if you want an empty catalogue.
4. Open **Storage**. You should see the buckets `avatars`, `post-images`, `post-images-pending` and `site-art`. If one is missing, tell Claude.

If Run shows an error, copy the red text exactly and send it. Do not run the file twice on a project that already has tables.

## 3. Copy the three Supabase values
Supabase → **Project Settings → API** (newer projects call it **API Keys**):
- Project URL
- anon / publishable key (public)
- service_role / secret key (**secret**, never share, never screenshot)

## 4. Make a cron secret
In Termux:
```
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```
Copy the output. It becomes `CRON_SECRET`.

## 5. Make the Owner credentials (in Termux, on your phone)
Needs Node 22.18 or newer. Check with `node -v`. If older, run `pkg upgrade nodejs`.
```
cd ~/anibrary
node scripts/owner-hash-password.mjs
```
Type a long password twice (nothing is shown). Copy the line that starts with `scrypt$`. This is `OWNER_PASSWORD_HASH`. The password itself is not saved anywhere.
```
OWNER_EMAIL=your@email.com node scripts/owner-generate-mfa.mjs
```
Copy the secret after `OWNER_TOTP_SECRET=`. In Google Authenticator (or any TOTP app) choose **Add → Enter a setup key**, give the account a name, paste the secret, keep type "Time based". Check that the app now shows a 6-digit code. There is no backdoor to recover MFA.
```
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```
This is `OWNER_SESSION_SECRET`.

## 6. Add the variables in Vercel
Vercel → your project → **Settings → Environment Variables**. Add each name and value. Mark the secret ones as Sensitive.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | your Vercel address, for example `https://anibrary.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key |
| `CRON_SECRET` | from step 4 |
| `OWNER_EMAIL` | your email |
| `OWNER_NOTIFICATION_EMAIL` | your email (alerts go here) |
| `OWNER_PASSWORD_HASH` | the `scrypt$...` line from step 5 |
| `OWNER_TOTP_SECRET` | from step 5 |
| `OWNER_SESSION_SECRET` | from step 5 |

Security alert email (required for Owner login): add `RESEND_API_KEY` and `EMAIL_FROM`, set up as in `docs/EMAIL_SETUP.md`.
Owner login fails closed when the alert mail cannot be sent. `OWNER_ALLOW_NO_EMAIL=true` is ignored on Vercel (it only works in local development), so there is no way around this on a live site. Set up Resend before step 9.4.

## 7. Create the Owner row
In Supabase **SQL Editor**, run this with your real email. It must match `OWNER_EMAIL` exactly:
```
insert into public.owner_accounts (email) values ('your@email.com');
```
Only one Owner row can ever exist. No website button creates one.

## 8. Tell Supabase Auth about the site
Supabase → **Authentication → URL Configuration**:
- Site URL: your Vercel address
- Redirect URLs: add `https://your-vercel-address/**`

Supabase's built-in email sender allows only a few mails per hour. Before real users sign up, set your own SMTP under **Authentication → SMTP Settings** (see `docs/EMAIL_SETUP.md`).

## 9. Redeploy and look
Vercel → **Deployments** → the top one → **⋯ → Redeploy**. Environment variable changes only apply after a redeploy.
Then check, in this order:
1. Home page shows the four demo titles (if you ran the seed), not the "isn't set up yet" box.
2. Open one anime page and the Search page.
3. Sign up with a test email. The code mail should arrive.
4. Go to `/login`, enter the Owner email and password, then the authenticator code. `/admin` should open.
5. In `/admin`, turn on the checks in `docs/LAUNCH_GUIDE.md`.

## Updating the site later
Claude sends a small zip. In Termux:
```
cd ~
unzip -o ~/storage/downloads/NAME.zip
cd anibrary
git add -A
git commit -m "Update"
git push
```
Vercel rebuilds by itself after the push.

## If something fails
- Vercel build failed: Deployments → open it → copy the whole log and send it.
- A page shows an error: Deployments → **Logs**, copy the red lines.
- Never send keys, hashes or the authenticator secret.

## 10. Public sign-up needs your own sending domain

Supabase's built-in mailer is for testing only, and Resend without a verified domain
delivers **only to the Resend account's own address** from `onboarding@resend.dev`.
So before real people can sign up:

1. Buy or pick a domain you own.
2. Resend → **Domains → Add domain**. Add the DNS records it shows (SPF and DKIM; DMARC recommended) at your domain registrar. Wait until Resend marks the domain **Verified**.
3. Resend → **API Keys** → create a key with *sending* permission only. Copy it once.
4. Supabase → **Authentication → Emails → SMTP settings** → enable Custom SMTP:
   - Host `smtp.resend.com`
   - Port `465`
   - Username `resend`
   - Password: the Resend API key from step 3
   - Sender: an address on your verified domain, e.g. `no-reply@mail.your-domain.example`
5. Supabase → **Authentication → Emails → Templates**. Custom SMTP must be on first, otherwise the templates are locked.
   In both **Confirm signup** and **Magic Link**, make sure the body contains `{{ .Token }}`.
   Without it the mail has only a link and the six code boxes stay empty.
6. Supabase → **Authentication → Emails** → read the "Email OTP expiration" value and put the same number of seconds in the Vercel variable `SUPABASE_OTP_EXPIRY_SECONDS`, so the page tells users the truth.
7. Vercel → Settings → Environment Variables: `RESEND_API_KEY`, `EMAIL_FROM` (an address on the verified domain), `OWNER_NOTIFICATION_EMAIL`. Redeploy.

Never type an API key into a chat, an issue or a commit. It goes only into Supabase or Vercel.

## 11. Switching on Google and Apple sign-in

The two buttons are **off** by default and stay invisible until you switch them on.
The app never stores the provider keys: they live only in the Supabase dashboard.

**Google (free)**
1. console.cloud.google.com → create a project.
2. **APIs & Services → OAuth consent screen** → External → fill in app name and your support email → save.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** → type **Web application**.
4. Under *Authorised redirect URIs* paste: `https://<your-supabase-project>.supabase.co/auth/v1/callback`
5. Copy the **Client ID** and **Client secret**.
6. Supabase → **Authentication → Providers → Google** → enable, paste both values, save.
7. ANIBRARY admin panel → **Settings → Social sign-in** → switch **Continue with Google** on.

**Apple (needs a paid Apple Developer account, about $99 a year)**
1. developer.apple.com → **Certificates, Identifiers & Profiles → Identifiers** → create an **App ID**, then a **Services ID**.
2. Edit the Services ID → enable *Sign in with Apple* → Configure:
   - Domain: your site domain
   - Return URL: `https://<your-supabase-project>.supabase.co/auth/v1/callback`
3. **Keys** → create a key with *Sign in with Apple* enabled → download the `.p8` file (one download only) and note the Key ID and your Team ID.
4. Supabase → **Authentication → Providers → Apple** → enable and fill in the Services ID, Team ID, Key ID and the key contents.
5. ANIBRARY admin panel → **Settings → Social sign-in** → switch **Continue with Apple** on.

**If a switch is on but the provider is not set up in Supabase**, the button does not fake success:
it sends the person back to `/login?error=provider` with a plain message. Switch it off until the setup is done.

**What a social sign-in does:** the provider returns, the email step and the password step are skipped,
and the person lands on the **Profile** step, where a username and date of birth are required before the
account works. Until that is finished, every page sends them back to that step. They can add a password
later under Settings. The Owner can never sign in through these providers.
