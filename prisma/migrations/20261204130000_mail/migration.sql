-- In-game mail (gifts and rewards to claim)
CREATE TABLE "Mail" (
    "id" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "from" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "attachment" JSONB,
    "readAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Mail_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Mail_characterId_key_key" ON "Mail"("characterId", "key");
CREATE INDEX "Mail_characterId_createdAt_idx" ON "Mail"("characterId", "createdAt");
ALTER TABLE "Mail" ADD CONSTRAINT "Mail_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
