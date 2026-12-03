-- Event raids: a bonus boss in the same week as the weekly raid.
ALTER TABLE "Raid" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'weekly';
DROP INDEX "Raid_weekKey_key";
CREATE UNIQUE INDEX "Raid_weekKey_kind_key" ON "Raid"("weekKey", "kind");
