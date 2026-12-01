-- Trivia Strike: questions answered mid-fight and their hit multipliers
ALTER TABLE "BattleAttempt" ADD COLUMN "strikes" JSONB NOT NULL DEFAULT '[]';
