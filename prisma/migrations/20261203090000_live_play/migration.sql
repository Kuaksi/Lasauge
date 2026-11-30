-- Live play over polling: presence + Live Raid Night sessions.
ALTER TABLE "Character" ADD COLUMN "lastSeenAt" TIMESTAMP(3);

CREATE TABLE "RaidSession" (
  "id" TEXT NOT NULL,
  "raidId" TEXT NOT NULL,
  "hostId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'lobby',
  "players" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "fights" JSONB NOT NULL DEFAULT '{}',
  "inputs" JSONB NOT NULL DEFAULT '{}',
  "pending" JSONB NOT NULL DEFAULT '{}',
  "round" INTEGER NOT NULL DEFAULT 0,
  "roundStartedAt" TIMESTAMP(3),
  "ghosts" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "RaidSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RaidSession_raidId_status_idx" ON "RaidSession"("raidId", "status");
