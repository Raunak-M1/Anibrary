import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SettingsTabs } from "@/components/account/SettingsTabs";
import { requireProfile } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requireProfile("/settings/account"); // guests → /login?next=…, unfinished signups → /signup/profile
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="mb-4 text-2xl font-extrabold">Settings</h1>
      <SettingsTabs />
      <div className="mt-6 grid gap-6">{children}</div>
    </div>
  );
}
