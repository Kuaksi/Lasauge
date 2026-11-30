import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSession()) redirect("/hub");
  const { next } = await searchParams;
  return (
    <AuthShell title="Who Are You?">
      <LoginForm next={next} />
    </AuthShell>
  );
}
