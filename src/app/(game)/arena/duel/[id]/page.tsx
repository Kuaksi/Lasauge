import { DuelClient } from "./DuelClient";

export const metadata = { title: "Duel" };

export default async function DuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DuelClient key={id} duelId={id} />;
}
