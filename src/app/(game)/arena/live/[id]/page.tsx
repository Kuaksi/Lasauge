import { LiveDuelClient } from "./LiveDuelClient";

export const metadata = { title: "Live Duel" };

export default async function LiveDuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LiveDuelClient key={id} duelId={id} />;
}
