import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignupProfileForm } from "@/components/auth/SignupProfileForm";
import { getMe } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Create your profile" };

export default async function SignupProfilePage() {
  const me = await getMe();
  // Page 2 opens ONLY after email verification created a session; nothing else gets in.
  if (!me) redirect("/signup");
  if (me.profile) redirect("/");
  const meta = (me.user.user_metadata ?? {}) as Record<string, unknown>;
  const defaultName = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "";
  return <div className="grid min-h-[70dvh] place-items-center px-4 py-12"><SignupProfileForm defaultName={defaultName.slice(0, 50)} /></div>;
}
