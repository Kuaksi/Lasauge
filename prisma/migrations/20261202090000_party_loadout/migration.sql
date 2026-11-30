-- Pets are now captured monsters (up to 3 per fight) and heroes equip 4 battle abilities.
ALTER TABLE "Character" ADD COLUMN "party" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Character" ADD COLUMN "loadout" JSONB;
