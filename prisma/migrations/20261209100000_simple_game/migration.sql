-- Simple game: lazy per-hero conversion marker, and the daily quest reward shown on the results page
ALTER TABLE "Character" ADD COLUMN "simpleVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Run" ADD COLUMN "reward" JSONB;
