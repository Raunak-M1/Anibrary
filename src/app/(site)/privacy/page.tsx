import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How ANIBRARY collects, uses and protects your information.",
};

const updated = "6 December 2026";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Privacy Policy</h1>
      <p className="mt-1 text-sm text-muted">Last updated: {updated}</p>

      <div className="mt-4 rounded-xl border border-lime-400/30 bg-lime-400/10 p-4 text-sm text-lime-200">
        This is a plain-language draft. Please have it reviewed by a qualified
        legal professional before you launch publicly.
      </div>

      <div className="mt-8 grid gap-7 text-sm leading-7 text-fg/90">
        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">1. Who we are</h2>
          <p>
            ANIBRARY (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is an anime discovery,
            streaming and community platform. This policy explains what
            information we collect, why we collect it, and the choices you have.
            You can browse much of ANIBRARY as a guest without an account.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">2. Information we collect</h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Account details</strong> you give us when you sign up: email
              address, username, display name and date of birth (used only to
              confirm you meet the minimum age).
            </li>
            <li>
              <strong>Content you create</strong>: posts, comments, ratings,
              playlists, profile bio, avatar, banner and social links.
            </li>
            <li>
              <strong>Activity</strong> needed to run features: watch progress,
              watchlist, reminders, notifications and your display preferences.
            </li>
            <li>
              <strong>Technical data</strong> such as your device type and basic
              logs, used to keep the service secure and working.
            </li>
          </ul>
          <p className="mt-2">
            We do not sell your personal information.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">3. How we use it</h2>
          <p>
            To provide and secure the service, remember your progress and
            settings, show community features, send notifications you have opted
            into, prevent abuse, and meet legal duties. We only send marketing or
            optional emails when you have agreed to receive them, and you can turn
            these off at any time in Settings.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">4. What is public</h2>
          <p>
            Your username, display name, avatar, bio, public playlists, posts,
            ratings and follower counts can be seen by others. Your email, date of
            birth and private playlists are never shown publicly.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">5. Cookies</h2>
          <p>
            We use a small number of essential cookies to keep you signed in and
            to keep the site secure. We do not use advertising cookies.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">6. Children</h2>
          <p>
            ANIBRARY is not for children under 13. We do not knowingly create
            accounts for anyone under 13, and a date of birth under 13 is refused
            and not stored.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">7. Your choices and deletion</h2>
          <p>
            You can edit your profile and preferences at any time, and you can ask
            us to delete your account and personal data. Some records may be kept
            for a short period where the law requires it.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">8. Contact</h2>
          <p>
            Questions about this policy or a data request? Use the{" "}
            <Link href="/support" className="text-lime-400 underline">
              support page
            </Link>
            . See also our{" "}
            <Link href="/terms" className="text-lime-400 underline">
              Terms &amp; Conditions
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
