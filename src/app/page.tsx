import Chat from "@/components/Chat";
import { usingDefaultPassword } from "@/lib/auth";
import { providerStatus } from "@/lib/providers";
import { loadSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function Home() {
  const s = await loadSettings();
  return <Chat name={s.name} rebuttals={s.rebuttals} webSearch={s.webSearch} panel={providerStatus(s)} art={s.art} defaultPassword={await usingDefaultPassword()} />;
}
