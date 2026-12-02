# ANIBRARY — Email setup, step by step

There are **two separate email paths**. Both need to be set up for a complete site.

| Path | Used for | Sent by | Configured in |
|---|---|---|---|
| A. Supabase Auth mail | Sign-up OTP code, OTP login, password reset | Supabase | Supabase dashboard (custom SMTP) |
| B. App mail | Owner sign-in alerts, optional notification emails | This app, through Resend's REST API | Environment variables |

Never paste API keys or SMTP passwords into chat, issues or commits. They go only into the Supabase dashboard (A) or your host's environment variables (B).

## 0. Pick a sender domain
Use an address on a domain you own, e.g. `no-reply@mail.your-domain.example`. Add the DNS records your email provider asks for (SPF and DKIM; DMARC is recommended). Without them messages land in spam or are rejected.

## A. Supabase Auth emails (OTP, password reset)
1. In your email provider (Resend, Postmark, Brevo, SES…) create an SMTP credential for your verified domain.
2. Supabase dashboard → **Authentication → Emails → SMTP settings** (wording may differ slightly by version): enable **Custom SMTP**, then enter sender address, sender name, host, port, username, password. For Resend the SMTP host is `smtp.resend.com` (port 465 or 587), the username is `resend`, and the password is a Resend API key. Check your provider's current docs.
3. Supabase's built-in mail service is meant for testing: it is tightly rate-limited and may only deliver to your team's addresses. Don't launch on it.
4. **Authentication → Emails → Templates**: the sign-up/login emails must show the code, not only a link. Put `{{ .Token }}` in the **Confirm signup** and **Magic Link** templates (ANIBRARY's form accepts exactly **6 digits**, so keep the Supabase OTP length at 6 if your version lets you change it).
5. **Authentication → Emails**: set "Email OTP expiration" and copy the same number of seconds into `SUPABASE_OTP_EXPIRY_SECONDS` so the page tells users the truth.
6. **Authentication → Rate Limits**: lower the per-hour email limit to something you can afford; the app's own limiter is only a first layer.
7. **Authentication → URL configuration**: set Site URL to `NEXT_PUBLIC_SITE_URL` and add your production URL to the redirect allow-list.

## B. App email (Owner alerts, notification emails)
1. Create a Resend account, verify your domain, and create an API key limited to *sending*.
2. Set on your host (Vercel → Project → Settings → Environment Variables), for Production:
   - `RESEND_API_KEY` = the key (server-only, no `NEXT_PUBLIC_` prefix)
   - `EMAIL_FROM` = `"ANIBRARY Security <security@your-domain.example>"`
   - `OWNER_NOTIFICATION_EMAIL` = where Owner alerts go
   - `NEXT_PUBLIC_SITE_URL` = your public URL (used for links inside emails)
3. Redeploy. **Behaviour to expect:**
   - Owner sign-in sends a security email each time and **refuses to sign in if it cannot be sent** (`OWNER_ALLOW_NO_EMAIL=true` is a development escape hatch only).
   - Members can switch on "Also email me these notifications" under Settings → Notifications. The toggle is disabled with a note until `RESEND_API_KEY` and `EMAIL_FROM` exist.
4. **Schedule the sender.** Notifications are emailed by `POST /api/cron/emails` (up to 100 per run; only notifications from the last 48 h; never security alerts; each is claimed before sending so overlapping runs cannot double-send; a failed send is not retried). Set `CRON_SECRET` (`openssl rand -hex 24`) and call it every 5–10 minutes with `Authorization: Bearer <CRON_SECRET>`. `.github/workflows/reminders.yml` does this from GitHub Actions if you add the repository secrets `SITE_URL` and `CRON_SECRET`; alternatives are Vercel Cron (Pro) or Supabase pg_cron.

## C. Test it (nothing here was run against a live provider)
- A: sign up with a throwaway address → the mail arrives within a minute with the code → OTP verifies.
- A: "Forgot password" → mail arrives → reset works.
- B: sign in as Owner → alert email arrives. Turn the email toggle on for a test member, publish a test episode of something they follow, run the cron call once: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/emails` → expect `{"ok":true,"sent":1,…}`.
- `503 email_not_configured` means the Resend variables are missing on that deployment; `401` means the bearer is wrong.

## Troubleshooting
- Goes to spam → SPF/DKIM/DMARC missing or the `From` domain differs from the verified one.
- Resend answers 403/422 → `EMAIL_FROM` domain not verified or malformed.
- Users report a link instead of a code → the Supabase template lacks `{{ .Token }}`.
