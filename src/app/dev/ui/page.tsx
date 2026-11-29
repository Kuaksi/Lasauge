import type { Metadata } from "next";
import { Showcase } from "./Showcase";

export const metadata: Metadata = { title: "UI Kit" };

export default function DevUiPage() {
  return <Showcase />;
}
