import { BattleClient } from "../../battle/[stage]/BattleClient";

export const metadata = { title: "Raid Fight" };

export default function RaidFightPage() {
  return <BattleClient stageId={0} raid />;
}
