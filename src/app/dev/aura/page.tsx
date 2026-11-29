import { notFound } from "next/navigation";
import { AuraPreview } from "./AuraPreview";

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <AuraPreview />;
}
