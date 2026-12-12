import type { CSSProperties } from "react";
import type { Metadata, Viewport } from "next";
import { Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { DEFAULT_ACCENT, getPublicSettings } from "@/lib/site-settings";
import { getUiPrefs } from "@/lib/ui-prefs";

// Condensed display face for section titles; exposed as a CSS variable so nothing else changes.
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700", "800"], style: ["normal", "italic"], variable: "--font-display-face", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const s = await getPublicSettings();
  return {
    title: { default: `${s.branding.name} — ${s.branding.tagline}`, template: `%s · ${s.seo.titleSuffix}` },
    description: s.seo.description,
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    alternates: { canonical: "./" },
    openGraph: { type: "website", siteName: s.branding.name, title: `${s.branding.name} — ${s.branding.tagline}`, description: s.seo.description, ...(s.seo.ogImageUrl ? { images: [{ url: s.seo.ogImageUrl }] } : {}) },
    twitter: { card: s.seo.ogImageUrl ? "summary_large_image" : "summary", ...(s.seo.ogImageUrl ? { images: [s.seo.ogImageUrl] } : {}) },
    ...(s.seo.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
export const viewport: Viewport = { themeColor: "#06080b", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [s, ui] = await Promise.all([getPublicSettings(), getUiPrefs()]);
  // `accent` is validated as #rrggbb by the settings schema, so it cannot inject CSS.
  const style = s.branding.accent.toLowerCase() !== DEFAULT_ACCENT ? ({ "--color-lime-400": s.branding.accent } as CSSProperties) : undefined;
  return (
    <html lang="en" className={display.variable} style={style} data-density={ui.density} data-card={s.appearance.cardStyle}>
      <body className="flex min-h-dvh flex-col pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-0">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-lime-400 focus:px-3 focus:py-2 focus:text-on-accent">
          Skip to content
        </a>
        {s.announcement.enabled && s.announcement.text && (
          <div role="status" className="border-b border-lime-400/30 bg-lime-400/10 px-4 py-2 text-center text-sm text-lime-300">{s.announcement.text}</div>
        )}
        <Header />
        <main id="main" className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
