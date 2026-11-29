import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotForm } from "./ForgotForm";

export const metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthShell title="Lost Password" footer={<Link className="text-gold-300 underline" href="/login">Back to login</Link>}>
      <ForgotForm />
    </AuthShell>
  );
}
