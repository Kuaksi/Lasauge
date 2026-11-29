import { AuthShell, FormError } from "@/components/auth/AuthShell";
import { ResetForm } from "./ResetForm";

export const metadata = { title: "Reset password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { token, error } = await searchParams;
  return (
    <AuthShell title="New Password">
      {token && !error ? <ResetForm token={token} /> : <FormError message="This reset link is invalid or has expired. Request a new one." />}
    </AuthShell>
  );
}
