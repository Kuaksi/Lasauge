-- CreateTable
CREATE TABLE "BonusQuestion" (
    "id" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "questionId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "servedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "rawText" TEXT,
    "answerId" TEXT,
    "tier" TEXT,
    "points" INTEGER NOT NULL DEFAULT 0,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "itemId" TEXT,

    CONSTRAINT "BonusQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BonusQuestion_characterId_dayKey_index_key" ON "BonusQuestion"("characterId", "dayKey", "index");

-- CreateIndex
CREATE INDEX "BonusQuestion_characterId_questionId_idx" ON "BonusQuestion"("characterId", "questionId");

-- AddForeignKey
ALTER TABLE "BonusQuestion" ADD CONSTRAINT "BonusQuestion_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
