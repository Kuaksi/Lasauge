import { debaterStatus } from "@/lib/debaters";
import Debate from "@/components/Debate";

export const dynamic = "force-dynamic";

export default function Home() {
  return <Debate panel={debaterStatus().map(({ id, name, modelId, ready, keyVar }) => ({ id, name, modelId, ready, keyVar }))} />;
}
