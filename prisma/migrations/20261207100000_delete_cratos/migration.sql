-- One-time: delete the "Cratos" account (its owner lost the login). The hero, items, mail, pets, runs and
-- everything else tied to it go with it (all relations cascade). Also catches a login named Cratos with no hero yet.
DELETE FROM "user"
WHERE id IN (SELECT "userId" FROM "Character" WHERE "nameKey" = 'cratos')
   OR (lower(name) = 'cratos' AND id NOT IN (SELECT "userId" FROM "Character"));
