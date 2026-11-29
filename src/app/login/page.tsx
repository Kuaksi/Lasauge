import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSession()) redirect("/hub");
  const { next } = await searchParams;
  return (
    <AuthShell title="Welcome Back" footer={<>New here? <Link className="text-gold-300 underline" href="/signup">Create an account</Link></>}>
      <LoginForm next={next} />
    </AuthShell>
  );
}
