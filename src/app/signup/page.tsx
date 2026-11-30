import { redirect } from "next/navigation";

/** Sign-up is just typing a name now (see /login). */
export default function SignupPage() {
  redirect("/login");
}
