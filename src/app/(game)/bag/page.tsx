import { Suspense } from "react";
import { BagClient } from "./BagClient";

export const metadata = { title: "Bag" };

export default function BagPage() {
  return (
    <Suspense>
      <BagClient />
    </Suspense>
  );
}
