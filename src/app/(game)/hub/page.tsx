import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { TownMap } from "@/components/game/town/TownMap";

export const metadata = { title: "Town" };

export default async function HubPage() {
  await requireUser();
  return (
    <Suspense>
      <TownMap />
    </Suspense>
  );
}
