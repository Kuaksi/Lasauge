-- Pet grades: captured pets roll Normal / Shiny / Alpha / Prismatic (stronger)
ALTER TABLE "CharacterPet" ADD COLUMN "grade" TEXT NOT NULL DEFAULT 'normal';
