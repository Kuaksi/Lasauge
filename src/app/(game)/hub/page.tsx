import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { HubScene } from "./HubScene";

export const metadata = { title: "Town Square" };

export default async function HubPage() {
  await requireUser();
  return (
    <Suspense>
      <HubScene />
    </Suspense>
  );
}
