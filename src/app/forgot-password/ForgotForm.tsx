"use client";
import { useState } from "react";
import { Field, FormError, FormNotice } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

export function ForgotForm() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    setError(null);
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setBusy(false);
    if (error) return setError(error.message ?? "Request failed.");
    setNotice("If that email has an account, a reset link is on its way.");
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email">
        <input className="input-pixel" name="email" type="email" autoComplete="email" required />
      </Field>
      <FormError message={error} />
      <FormNotice message={notice} />
      <Button type="submit" block disabled={busy}>Send reset link</Button>
    </form>
  );
}
