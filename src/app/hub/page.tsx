import { requireCharacter } from "@/lib/auth/session";

export default async function HubPage() {
  const { character } = await requireCharacter();
  return <main className="p-6 font-pixel text-gold-300">Welcome, {character.name}</main>;
}
