import SettingsForm from "@/components/SettingsForm";
import { usingDefaultPassword } from "@/lib/auth";
import { canDraw } from "@/lib/art";
import { mockMode, providerStatus } from "@/lib/providers";
import { canSave, loadSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const s = await loadSettings();
  return <SettingsForm initial={s} panel={providerStatus(s)} canSave={canSave()} mock={mockMode} canDraw={canDraw()} defaultPassword={await usingDefaultPassword()} />;
}
