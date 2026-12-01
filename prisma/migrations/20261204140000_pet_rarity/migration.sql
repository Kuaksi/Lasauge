-- Pet grades become rarities (Common 50% … Mythic 1%); older grade names map onto the new scale
UPDATE "CharacterPet" SET "grade" = CASE "grade" WHEN 'shiny' THEN 'rare' WHEN 'alpha' THEN 'epic' WHEN 'prismatic' THEN 'legendary' ELSE 'common' END
  WHERE "grade" NOT IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic');
ALTER TABLE "CharacterPet" ALTER COLUMN "grade" SET DEFAULT 'common';
-- party entries "<pet>@<grade>" with the old names
UPDATE "Character" SET "party" = (
  SELECT COALESCE(jsonb_agg(to_jsonb(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(e, '@shiny$', '@rare'), '@alpha$', '@epic'), '@prismatic$', '@legendary'), '@normal$', '')
  )), '[]'::jsonb)
  FROM jsonb_array_elements_text("party") AS e
) WHERE "party"::text ~ '@(shiny|alpha|prismatic|normal)"';
