import Link from "next/link";
import { SettingsSection } from "@/components/admin/SettingsSection";
import { requireOwnerPage } from "@/lib/owner/runtime";

export default async function AdminSettings() {
  await requireOwnerPage();
  return (
    <div className="grid max-w-2xl gap-5">
      <h1 className="text-2xl font-extrabold">Settings</h1>
      <p className="text-sm text-muted">These values are public by design. Secrets (API keys, SMTP, Owner credentials) are environment variables and are never stored or shown here. Logo, navigation, card style and feature switches are under <Link href="/admin/appearance" className="text-lime-400 underline">Appearance</Link>.</p>
      <SettingsSection keys={["social", "announcement", "maintenance", "incident", "seo", "player"]} />
    </div>
  );
}
