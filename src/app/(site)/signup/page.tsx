import type { Metadata } from "next";
import { SignupEmail } from "@/components/auth/SignupEmail";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return <div className="grid min-h-[70dvh] place-items-center px-4 py-12"><SignupEmail /></div>;
}
