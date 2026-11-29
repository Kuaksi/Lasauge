-- AlterTable
ALTER TABLE "Character" ADD COLUMN     "activePetId" TEXT;

-- CreateTable
CREATE TABLE "CharacterPet" (
    "characterId" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "obtainedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL DEFAULT 'daily',

    CONSTRAINT "CharacterPet_pkey" PRIMARY KEY ("characterId","petId")
);

-- AddForeignKey
ALTER TABLE "CharacterPet" ADD CONSTRAINT "CharacterPet_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
