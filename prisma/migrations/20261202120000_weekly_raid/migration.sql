-- Weekly party raid boss with a shared HP bar.
ALTER TABLE "Character" ADD COLUMN "raidCelebrated" TEXT;

CREATE TABLE "Raid" (
  "id" TEXT NOT NULL,
  "weekKey" TEXT NOT NULL,
  "bossId" TEXT NOT NULL,
  "maxHp" BIGINT NOT NULL,
  "hp" BIGINT NOT NULL,
  "refDamage" INTEGER NOT NULL,
  "players" INTEGER NOT NULL,
  "deadline" TIMESTAMP(3) NOT NULL,
  "killedAt" TIMESTAMP(3),
  "killerId" TEXT,
  "mvpId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Raid_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Raid_weekKey_key" ON "Raid"("weekKey");

CREATE TABLE "RaidContribution" (
  "raidId" TEXT NOT NULL,
  "characterId" TEXT NOT NULL,
  "fightDamage" BIGINT NOT NULL DEFAULT 0,
  "triviaDamage" BIGINT NOT NULL DEFAULT 0,
  "supportCasts" INTEGER NOT NULL DEFAULT 0,
  "looted" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "RaidContribution_pkey" PRIMARY KEY ("raidId", "characterId")
);
ALTER TABLE "RaidContribution" ADD CONSTRAINT "RaidContribution_raidId_fkey" FOREIGN KEY ("raidId") REFERENCES "Raid"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RaidContribution" ADD CONSTRAINT "RaidContribution_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RaidFight" (
  "id" TEXT NOT NULL,
  "raidId" TEXT NOT NULL,
  "characterId" TEXT NOT NULL,
  "dayKey" TEXT NOT NULL,
  "seed" INTEGER NOT NULL,
  "setup" JSONB NOT NULL,
  "inputLog" JSONB NOT NULL DEFAULT '[]',
  "damage" BIGINT NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RaidFight_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RaidFight_raidId_characterId_dayKey_idx" ON "RaidFight"("raidId", "characterId", "dayKey");
ALTER TABLE "RaidFight" ADD CONSTRAINT "RaidFight_raidId_fkey" FOREIGN KEY ("raidId") REFERENCES "Raid"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RaidBuff" (
  "id" TEXT NOT NULL,
  "raidId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "casterId" TEXT NOT NULL,
  "casterName" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RaidBuff_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RaidBuff_raidId_expiresAt_idx" ON "RaidBuff"("raidId", "expiresAt");
ALTER TABLE "RaidBuff" ADD CONSTRAINT "RaidBuff_raidId_fkey" FOREIGN KEY ("raidId") REFERENCES "Raid"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RaidLog" (
  "id" TEXT NOT NULL,
  "raidId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RaidLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RaidLog_raidId_createdAt_idx" ON "RaidLog"("raidId", "createdAt");
ALTER TABLE "RaidLog" ADD CONSTRAINT "RaidLog_raidId_fkey" FOREIGN KEY ("raidId") REFERENCES "Raid"("id") ON DELETE CASCADE ON UPDATE CASCADE;
