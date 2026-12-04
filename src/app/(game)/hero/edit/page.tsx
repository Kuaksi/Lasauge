import { CharacterCreator } from "@/components/create/CharacterCreator";
import { requireCharacter } from "@/lib/auth/session";
import { parseAppearance } from "@/lib/character/appearance";
import { fromDbClass } from "@/lib/character/classes";
import { equippedTiers } from "@/lib/server/character";
import { db } from "@/lib/server/db";

export const metadata = { title: "Change your look" };

export default async function EditLookPage() {
  const { character } = await requireCharacter();
  const items = await db.item.findMany({ where: { characterId: character.id, equipped: true } });
  return <CharacterCreator edit={{ name: character.name, cls: fromDbClass(character.class), appearance: parseAppearance(character.appearance), gear: equippedTiers(items) }} />;
}
