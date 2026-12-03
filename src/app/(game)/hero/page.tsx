import { Suspense } from "react";
import { HeroClient } from "./HeroClient";

export const metadata = { title: "Hero" };

export default function HeroPage() {
  return (
    <Suspense>
      <HeroClient />
    </Suspense>
  );
}
