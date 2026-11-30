import { isNameAccount } from "@/lib/auth/name-login";
import { requireUser } from "@/lib/auth/session";
import { SettingsClient } from "./SettingsClient";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return <SettingsClient email={user.email} emailVerified={user.emailVerified} nameLogin={isNameAccount(user.email) ? user.name : null} />;
}
