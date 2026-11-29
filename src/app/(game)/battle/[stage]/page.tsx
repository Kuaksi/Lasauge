import { notFound } from "next/navigation";
import { BattleClient } from "./BattleClient";

export const metadata = { title: "Battle" };

export default async function StagePage({ params }: { params: Promise<{ stage: string }> }) {
  const { stage } = await params;
  const id = Number(stage);
  if (!Number.isInteger(id) || id < 1 || id > 50) notFound();
  return <BattleClient key={id} stageId={id} />;
}
