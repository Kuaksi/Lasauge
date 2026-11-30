import { RaidNightClient } from "./RaidNightClient";

export const metadata = { title: "Live Raid Night" };

export default async function RaidNightPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RaidNightClient key={id} sessionId={id} />;
}
