/** Deploy-time catch-up: mail every past daily #1 their prize (the nightly rollover does it from then on). Run with --conditions=react-server. */
import { awardDailyChampions } from "../src/lib/server/champions";
import { db } from "../src/lib/server/db";

awardDailyChampions()
  .then((sent) => console.log(`daily champions: ${sent.length} letter(s)`, sent.map((s) => `${s.day} ${s.name} → ${s.prize ?? "legendary"}`).join(", ")))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
