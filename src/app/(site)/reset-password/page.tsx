import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "@/components/auth/PasswordForms";
import { getMe } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New password" };

export default async function ResetPasswordPage() {
  if (!(await getMe())) redirect("/forgot-password?error=expired"); // only reachable via a valid emailed link
  return <div className="grid min-h-[70dvh] place-items-center px-4 py-12"><ResetPasswordForm /></div>;
}
