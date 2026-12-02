import { SettingsSection } from "@/components/admin/SettingsSection";
import { requireOwnerPage } from "@/lib/owner/runtime";

export default async function AdminAppearance() {
  await requireOwnerPage();
  return (
    <div className="grid max-w-2xl gap-5">
      <h1 className="text-2xl font-extrabold">Appearance &amp; features</h1>
      <p className="text-sm text-muted">Changes show on the public site after saving (a page refresh may be needed). Uploads go to the public <code>site-art</code> storage bucket.</p>
      <SettingsSection keys={["branding", "appearance", "features"]} />
    </div>
  );
}
