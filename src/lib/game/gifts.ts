import { GIFT_SETS } from "@/lib/gear/uniques";

/** The "choose one cosmetic set" letter every hero gets (existing heroes on deploy, new heroes at creation). */
export const SET_CHOICE_GIFT = {
  key: "gift-choose-a-set",
  from: "The Lasauge crew",
  subject: "🎁 Pick your cosmetic set!",
  body: "A gift for every adventurer!\n\nChoose ONE of these 10 cosmetic sets. Tap a set to see it on your hero, then claim it. Choose carefully: you can only pick one.\n\nCosmetics are worn over your gear from the ✨ Cosmetics tab in your Bag, so your stats stay the same.\n\n— Lasauge",
  attachment: { kind: "choice" as const, sets: GIFT_SETS },
};
