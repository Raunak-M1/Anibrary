import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The rules for using ANIBRARY.",
};

const updated = "6 December 2026";

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Terms &amp; Conditions</h1>
      <p className="mt-1 text-sm text-muted">Last updated: {updated}</p>

      <div className="mt-4 rounded-xl border border-lime-400/30 bg-lime-400/10 p-4 text-sm text-lime-200">
        This is a plain-language draft. Please have it reviewed by a qualified
        legal professional before you launch publicly.
      </div>

      <div className="mt-8 grid gap-7 text-sm leading-7 text-fg/90">
        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">1. Accepting these terms</h2>
          <p>
            By using ANIBRARY you agree to these terms. If you do not agree,
            please do not use the service. You can browse as a guest; some
            features need an account.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">2. Your account</h2>
          <p>
            You must be at least 13 years old to create an account. Keep your
            login details private; you are responsible for activity on your
            account. Give accurate information and keep it up to date. We may
            suspend or close accounts that break these terms.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">3. Content and conduct</h2>
          <p>
            You own what you post, but you give us permission to show it on the
            service so features work. Do not post anything unlawful, hateful,
            harassing, sexualised involving minors, spam, or content you have no
            right to share. Be respectful in the community. We may remove content
            or limit accounts that break these rules.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">4. Anime content</h2>
          <p>
            Only titles and video sources that we are authorised to list or embed
            are made available. We do not bypass access controls or distribute
            content we are not allowed to.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">5. Copyright and takedowns</h2>
          <p>
            We respect intellectual property rights. If you believe something on
            ANIBRARY infringes your rights, contact us through the{" "}
            <Link href="/support" className="text-lime-400 underline">
              support page
            </Link>{" "}
            with details of the content and your rights, and we will review it
            promptly.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">6. Service changes</h2>
          <p>
            We may add, change or remove features, and we may pause the service
            for maintenance. We try to keep the service reliable but provide it
            &ldquo;as is&rdquo; without guarantees of being error-free.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">7. Liability</h2>
          <p>
            To the extent allowed by law, we are not liable for indirect or
            incidental losses arising from your use of the service.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">8. Changes to these terms</h2>
          <p>
            We may update these terms from time to time. We will update the date
            above when we do. Continuing to use ANIBRARY means you accept the
            updated terms.
          </p>
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold text-fg">9. Contact</h2>
          <p>
            Questions? Reach us through the{" "}
            <Link href="/support" className="text-lime-400 underline">
              support page
            </Link>
            . See also our{" "}
            <Link href="/privacy" className="text-lime-400 underline">
              Privacy Policy
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
