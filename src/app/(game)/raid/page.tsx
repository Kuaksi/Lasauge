import { Suspense } from "react";
import { RaidClient } from "./RaidClient";

export const metadata = { title: "Raids" };

/** `/raid` is the weekly raid, `/raid?raid=daily` today's daily raid. */
export default async function RaidPage({ searchParams }: { searchParams: Promise<{ raid?: string }> }) {
  const which = (await searchParams).raid === "daily" ? "daily" : "weekly";
  return (
    <Suspense>
      <RaidClient key={which} which={which} />
    </Suspense>
  );
}
