-- Vehicles + live town (positions and chat)
ALTER TABLE "Character" ADD COLUMN "vehicles" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Character" ADD COLUMN "riding" TEXT;

CREATE TABLE "TownPresence" (
    "characterId" TEXT NOT NULL,
    "x" DOUBLE PRECISION NOT NULL,
    "y" DOUBLE PRECISION NOT NULL,
    "look" TEXT NOT NULL DEFAULT 'front',
    "moving" BOOLEAN NOT NULL DEFAULT false,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TownPresence_pkey" PRIMARY KEY ("characterId")
);
CREATE INDEX "TownPresence_at_idx" ON "TownPresence"("at");
ALTER TABLE "TownPresence" ADD CONSTRAINT "TownPresence_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TownChat" (
    "id" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TownChat_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TownChat_createdAt_idx" ON "TownChat"("createdAt");
ALTER TABLE "TownChat" ADD CONSTRAINT "TownChat_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
