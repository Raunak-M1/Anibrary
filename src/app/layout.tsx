import type { CSSProperties, ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { DEFAULT_ACCENT, getPublicSettings } from "@/lib/site-settings";
import { getUiPrefs } from "@/lib/ui-prefs";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getPublicSettings();
  return {
    title: { default: `${s.branding.name} — ${s.branding.tagline}`, template: `%s · ${s.seo.titleSuffix}` },
    description: s.seo.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    alternates: { canonical: "./" },
    openGraph: {
      type: "website",
      siteName: s.branding.name,
      title: `${s.branding.name} — ${s.branding.tagline}`,
      description: s.seo.description,
      images: s.seo.ogImageUrl ? [{ url: s.seo.ogImageUrl }] : [{ url: "/opengraph-image" }],
    },
    twitter: { card: "summary_large_image", images: s.seo.ogImageUrl ? [s.seo.ogImageUrl] : ["/opengraph-image"] },
    ...(s.seo.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

export const viewport: Viewport = {
  themeColor: "#070807",
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [s, ui] = await Promise.all([getPublicSettings(), getUiPrefs()]);
  const style = s.branding.accent.toLowerCase() !== DEFAULT_ACCENT
    ? ({ "--color-lime-400": s.branding.accent } as CSSProperties)
    : undefined;

  return (
    <html lang="en" style={style} data-density={ui.density} data-card={s.appearance.cardStyle}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-lime-400 focus:px-3 focus:py-2 focus:text-on-accent">
          Skip to content
        </a>
        {s.announcement.enabled && s.announcement.text && (
          <div role="status" className="border-b border-lime-400/30 bg-lime-400/10 px-4 py-2 text-center text-sm text-lime-300">
            {s.announcement.text}
          </div>
        )}
        <Header />
        <main id="main" className="flex-1 pb-20 md:pb-0">{children}</main>
        <Footer />
      </body>
    </html>
  );
}