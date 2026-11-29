import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { getSession } from "@/lib/auth/session";
import { SignupForm } from "./SignupForm";

export const metadata = { title: "Sign up" };

export default async function SignupPage() {
  if (await getSession()) redirect("/hub");
  return (
    <AuthShell title="New Adventurer" footer={<>Already have an account? <Link className="text-gold-300 underline" href="/login">Log in</Link></>}>
      <SignupForm />
    </AuthShell>
  );
}
