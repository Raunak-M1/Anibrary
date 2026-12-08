"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, primaryBtn } from "@/components/auth/ui";

export interface NotifPrefs {
  community: boolean;
  mentions: boolean;
  episodes: boolean;
  announcements: boolean;
  follows: boolean;
  email: boolean;
}

const ROWS: { key: keyof Omit<NotifPrefs, "email">; field: string; label: string; help: string }[] = [
  {
    key: "episodes",
    field: "notifyEpisodes",
    label: "New episodes",
    help: "When a new episode is published for anime you are watching or have favourited.",
  },
  {
    key: "community",
    field: "notifyCommunity",
    label: "Replies",
    help: "Comments on your posts and replies to your comments.",
  },
  {
    key: "mentions",
    field: "notifyMentions",
    label: "Mentions",
    help: "When someone writes @yourname in a post or comment.",
  },
  {
    key: "follows",
    field: "notifyFollows",
    label: "New followers",
    help: "When someone starts following your profile.",
  },
  {
    key: "announcements",
    field: "notifyAnnouncements",
    label: "Site announcements",
    help: "Updates from the site owner.",
  },
];

export function NotificationPrefsForm({ initial, emailAvailable }: { initial: NotifPrefs; emailAvailable: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setSt(null);

    const body: Record<string, boolean> = Object.fromEntries(
      ROWS.map((r) => [r.field, p[r.key]]),
    );

    if (emailAvailable) body.emailNotifications = p.email;

    const r = await api("/api/account/preferences", "PATCH", body);
    setBusy(false);
    setSt({ ok: r.ok, text: r.ok ? "Notification settings saved." : msg(r) });
    if (r.ok) router.refresh();
  }

  const sw = "mt-1 h-5 w-5 shrink-0 accent-lime-400";

  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">In-app notifications</h2>

        {ROWS.map((r) => (
          <label key={r.key} className="mt-3 flex cursor-pointer items-start justify-between gap-4 py-2">
            <span>
              <span className="block text-sm font-medium">{r.label}</span>
              <span className="block text-xs text-muted">{r.help}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={p[r.key]}
              onChange={(e) => {
                setP({ ...p, [r.key]: e.target.checked });
                setSt(null);
              }}
              className={sw}
            />
          </label>
        ))}

        <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
          Always on: account-security alerts, replies from support, and reminders you set yourself on the schedule.
        </p>
      </section>

      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">Email</h2>

        <label className={`mt-3 flex items-start justify-between gap-4 py-2 ${emailAvailable ? "cursor-pointer" : "opacity-60"}`}>
          <span>
            <span className="block text-sm font-medium">Also email me these notifications</span>
            <span className="block text-xs text-muted">
              {emailAvailable
                ? "Sent to your account email. Security alerts are never sent by email from here."
                : "Not available: this site has not set up an email service yet."}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            disabled={!emailAvailable}
            checked={emailAvailable && p.email}
            onChange={(e) => {
              setP({ ...p, email: e.target.checked });
              setSt(null);
            }}
            className={sw}
          />
        </label>
      </section>

      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}

      <button onClick={save} disabled={busy} className={`${primaryBtn} w-full sm:w-fit`}>
        {busy && <Spinner />} Save
      </button>
    </div>
  );
}