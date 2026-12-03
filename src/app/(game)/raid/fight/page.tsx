import { BattleClient } from "../../battle/[stage]/BattleClient";

export const metadata = { title: "Raid Fight" };

export default async function RaidFightPage({ searchParams }: { searchParams: Promise<{ raid?: string }> }) {
  const which = (await searchParams).raid === "daily" ? "daily" : "weekly";
  return <BattleClient stageId={0} raid={which} />;
}
