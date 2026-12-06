import type { Metadata } from "next";
import { SignupEmail } from "@/components/auth/SignupEmail";
import { getSocialFlags } from "@/lib/auth/social";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage() {
  const social = await getSocialFlags();
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4 py-12">
      <SignupEmail google={social.google} apple={social.apple} />
    </div>
  );
}
