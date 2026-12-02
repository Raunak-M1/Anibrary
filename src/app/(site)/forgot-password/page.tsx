import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/PasswordForms";

export const metadata: Metadata = { title: "Reset password" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  return <div className="grid min-h-[70dvh] place-items-center px-4 py-12"><ForgotPasswordForm expired={sp.error === "expired"} /></div>;
}
