-- 1v1 arena: ratings and asynchronous duels.
CREATE TABLE "ArenaRating" (
  "characterId" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "rating" INTEGER NOT NULL DEFAULT 1000,
  "wins" INTEGER NOT NULL DEFAULT 0,
  "losses" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ArenaRating_pkey" PRIMARY KEY ("characterId", "mode")
);
CREATE INDEX "ArenaRating_mode_rating_idx" ON "ArenaRating"("mode", "rating");

CREATE TABLE "Duel" (
  "id" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "challengerId" TEXT NOT NULL,
  "opponentId" TEXT NOT NULL,
  "fair" BOOLEAN NOT NULL DEFAULT false,
  "wager" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'open',
  "accepted" BOOLEAN NOT NULL DEFAULT false,
  "data" JSONB NOT NULL DEFAULT '{}',
  "winnerId" TEXT,
  "ratingDelta" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "finishedAt" TIMESTAMP(3),
  "seenByChallenger" BOOLEAN NOT NULL DEFAULT false,
  "seenByOpponent" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "Duel_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Duel_opponentId_status_idx" ON "Duel"("opponentId", "status");
CREATE INDEX "Duel_challengerId_status_idx" ON "Duel"("challengerId", "status");
