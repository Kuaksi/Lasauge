import type { ClassId } from "@/lib/character/classes";
import type { Slot } from "@/lib/game/config";

/**
 * Mythic uniques: one-of-a-kind named items, each a nod to a famous game. Only ONE copy of each
 * exists on the server; once someone owns it, a Mythic roll for that slot falls back to Legendary.
 * Art: scripts/sprites/pixelart/hero/uniques.ts (side + front) — keyed by `id`.
 */
export interface UniqueDef {
  id: string;
  name: string;
  slot: Slot;
  /** null = any class can wear it */
  cls: ClassId | null;
  /** engine effect text (see combat/engine.ts) */
  effect: string;
  /** flavor line shown on the item card */
  lore: string;
  /** what the art should evoke (for artists; original designs, no copied sprites) */
  look: string;
  /** "lasauge" = one of the 5 LASAUGE! items (the rarest tier); default Mythic */
  tier?: "mythic" | "lasauge";
}

/** New any-class effects (engine implements these by exact text). */
export const GENERIC_EFFECTS = {
  revive: "Revive once with 30% HP",
  lifesteal: "Heal for 8% of damage dealt",
  openingCrit: "Your first attack each fight always crits",
  braced: "Take 30% less damage from charged attacks",
  potions: "Potions heal twice as much",
  extraPotion: "+1 potion per fight",
} as const;

export const UNIQUES: UniqueDef[] = [
  // ── Wizard ──
  { id: "guardian-greatstaff", name: "Greatstaff of the Guardian", slot: "weapon", cls: "wizard", effect: "Fireball chains to 1 extra target", lore: "Once carried by the last guardian of the tower. (WoW)", look: "tall dark staff topped by a carved raven head with a glowing violet orb" },
  { id: "hylian-tome", name: "Tome of the Ancient Tongue", slot: "offhand", cls: "wizard", effect: "Arcane Barrage fires 2 extra bolts", lore: "Translates any ancient tablet. (Zelda)", look: "floating blue book with a golden triangle crest and glowing pages" },
  { id: "black-mage-hat", name: "Pointed Hat of the Black Mage", slot: "helmet", cls: "wizard", effect: "Frost Nova also deals heavy damage", lore: "Only the eyes are ever seen. (Final Fantasy)", look: "huge floppy straw-brown pointed hat with a wide brim; face in deep shadow, two glowing yellow eyes" },
  { id: "dino-feather-cape", name: "Feather Cape of the Dinosaur Isle", slot: "cape", cls: "wizard", effect: GENERIC_EFFECTS.openingCrit, lore: "Spin, glide, and land with style. (Mario)", look: "bright yellow short cape with a red lining, flaring out" },
  // ── Rogue ──
  { id: "fade-butterfly", name: "Butterfly Knives of the Fade", slot: "weapon", cls: "rogue", effect: "Backstab always crits", lore: "Factory new. Never drops below Mythic. (CS:GO)", look: "two flip knives with split handles; blades fading pink→purple→yellow" },
  { id: "soul-orb", name: "Empress Soul Orb", slot: "offhand", cls: "rogue", effect: GENERIC_EFFECTS.lifesteal, lore: "Devour. Dismiss. Repeat. (Valorant)", look: "floating violet orb with a glowing eye-like iris and purple wisps" },
  { id: "creed-hood", name: "Hood of the Creed", slot: "helmet", cls: "rogue", effect: "Smoke Bomb lasts twice as long", lore: "Nothing is true; everything is permitted. (Assassin's Creed)", look: "white hood with a beak-shaped peak, red sash trim, face shadowed" },
  { id: "dragon-lore-coat", name: "Dragon Lore Longcoat", slot: "chest", cls: "rogue", effect: "Poison stacks twice as fast", lore: "Embroidered with a coiling dragon. (CS:GO)", look: "tan long coat embroidered with a green-gold dragon and knot patterns" },
  // ── Warrior ──
  { id: "evils-bane", name: "Blade of Evil's Bane", slot: "weapon", cls: "warrior", effect: "Cleave hits twice", lore: "It sleeps in a pedestal until a hero wakes it. (Zelda)", look: "longsword with a violet wing-shaped crossguard, yellow gem, bright silver blade" },
  { id: "hylian-crest", name: "Shield of the Triple Crest", slot: "offhand", cls: "warrior", effect: "Shield Wall reflects damage", lore: "A red bird under three golden triangles. (Zelda)", look: "blue kite shield with a silver rim, red bird emblem under a golden triangle" },
  { id: "spartan-visor", name: "Spartan Assault Visor", slot: "helmet", cls: "warrior", effect: GENERIC_EFFECTS.revive, lore: "Wake me when you need me. (Halo)", look: "olive-green armored helmet with a big gold reflective visor" },
  { id: "lich-runeplate", name: "Frostbound Runeplate of the Lich King", slot: "chest", cls: "warrior", effect: "Battle Cry heals 15% HP", lore: "The cold whispers your name. (WoW)", look: "icy blue-black plate with spiked skull pauldrons and glowing cyan runes" },
  // ── Shaman ──
  { id: "doom-hammer", name: "Doom-Hammer of the Warchief", slot: "weapon", cls: "shaman", effect: "Chain Lightning jumps 2 extra times", lore: "Forged for a warchief of the free clans. (WoW)", look: "huge black two-handed warhammer with a spiked head and runes on the haft" },
  { id: "fire-flower", name: "Fire Flower Lantern", slot: "offhand", cls: "shaman", effect: GENERIC_EFFECTS.potions, lore: "Touch it and your hands burn bright. (Mario)", look: "floating red-orange-white flower with two eyes and a green stem, glowing" },
  { id: "moon-mask", name: "Mask of the Falling Moon", slot: "helmet", cls: "shaman", effect: "Earthbind also stuns", lore: "You've met with a terrible fate, haven't you? (Zelda)", look: "purple heart-shaped mask with spikes around the rim and yellow-orange eyes" },
  { id: "arbiter-cloak", name: "Cloak of the Arbiter", slot: "cape", cls: "shaman", effect: "Healing Totem heals twice as fast", lore: "Were it so easy. (Halo)", look: "long silver-grey ornate cape with bronze trim and alien glyphs" },
  // ── Hunter ──
  { id: "bow-of-light", name: "Bow of Light", slot: "weapon", cls: "hunter", effect: "Aimed Shot ignores armor", lore: "Its arrows are made of pure light. (Zelda)", look: "golden ornate bow with white-gold glowing string and a sun motif" },
  { id: "ancient-quiver", name: "Quiver of the Ancient Hunt", slot: "offhand", cls: "hunter", effect: "Multi-Shot fires twice", lore: "Each arrow remembers a dragon. (WoW)", look: "dark wood quiver with dragon-scale leather and glowing green fletchings" },
  { id: "hero-of-time-cap", name: "Cap of the Hero of Time", slot: "helmet", cls: "hunter", effect: "Pet attacks twice", lore: "Hey! Listen! (Zelda)", look: "long green floppy cap drooping backwards; a tiny glowing fairy near it" },
  { id: "recon-cloak", name: "Owl-Drone Recon Cloak", slot: "cape", cls: "hunter", effect: GENERIC_EFFECTS.braced, lore: "I am the hunter. (Valorant)", look: "dark blue hooded cloak with a glowing blue owl emblem and arrow feathers" },
  // ── Any class ──
  { id: "one-up-signet", name: "One-Up Mushroom Signet", slot: "ring", cls: null, effect: GENERIC_EFFECTS.revive, lore: "An extra life, worn on a finger. (Mario)", look: "gold ring set with a tiny green-spotted mushroom" },
  { id: "deagle-ring", name: "Ring of the One-Tap", slot: "ring", cls: null, effect: GENERIC_EFFECTS.openingCrit, lore: "Click. Headshot. (CS:GO)", look: "steel band shaped like a gun barrel with a red dot gem" },
  { id: "heart-container", name: "Heart Container Pendant", slot: "amulet", cls: null, effect: GENERIC_EFFECTS.extraPotion, lore: "One more heart for the road. (Zelda)", look: "big red crystal heart with a gold rim on a chain" },
  { id: "hearth-pendant", name: "Hearthstone Pendant", slot: "amulet", cls: null, effect: GENERIC_EFFECTS.lifesteal, lore: "Home is only a 10-second cast away. (WoW)", look: "round tan stone with a glowing blue rune, on a leather cord" },
  { id: "pegasus-boots", name: "Pegasus Boots", slot: "boots", cls: null, effect: GENERIC_EFFECTS.braced, lore: "Dash faster than the wind. (Zelda)", look: "brown boots with little white wings at the heels" },
  { id: "power-glove", name: "The Power Glove", slot: "gloves", cls: null, effect: GENERIC_EFFECTS.openingCrit, lore: "It's so bad. (NES)", look: "chunky grey gauntlet with a keypad and buttons on the forearm" },
  { id: "defuse-kit-belt", name: "Defuser's Utility Belt", slot: "belt", cls: null, effect: GENERIC_EFFECTS.potions, lore: "Cut the red wire. (CS:GO)", look: "black tactical belt with pouches, a pair of wire cutters and a blinking red light" },
  { id: "plumber-overalls", name: "Plumber's Overalls", slot: "pants", cls: null, effect: GENERIC_EFFECTS.extraPotion, lore: "Let's-a go! (Mario)", look: "blue overalls with big gold buttons" },
  { id: "mjolnir-plate", name: "Mjolnir Assault Armor", slot: "chest", cls: null, effect: GENERIC_EFFECTS.braced, lore: "Finish the fight. (Halo)", look: "olive-green power armor with dark undersuit and segmented plates" },
  { id: "pickaxe-gauntlets", name: "Diamond-Tipped Gauntlets", slot: "gloves", cls: null, effect: GENERIC_EFFECTS.lifesteal, lore: "Never dig straight down. (Minecraft)", look: "chunky blocky cyan diamond gauntlets made of square pixels" },
];

/**
 * The 5 LASAUGE! items: COSMETIC ONLY (no stats, no effects) and anyone can get them (no ownership limit).
 * Equipping one changes how that slot LOOKS; the real gear underneath keeps its stats.
 */
export const LASAUGE_EFFECTS = {
  burger: "Cosmetic",
  golf: "Cosmetic",
  sauce: "Cosmetic",
  wife: "Cosmetic: a swirl of pink hearts follows you",
  flag: "Cosmetic",
} as const;
export const LASAUGE_BY_ID: Record<string, UniqueDef> = {};

export const LASAUGE_ITEMS: UniqueDef[] = [
  { id: "ph-burger-hat", name: "PH Burger Hat", slot: "helmet", cls: null, tier: "lasauge", effect: LASAUGE_EFFECTS.burger, lore: "Extra pickles. No regrets.", look: "a big juicy burger worn as a hat: sesame bun top, lettuce, tomato, cheese drip, patty, bottom bun around the head" },
  { id: "carls-golf-club", name: "Carl's Golf Club", slot: "weapon", cls: null, tier: "lasauge", effect: LASAUGE_EFFECTS.golf, lore: "Carl never misses. Fore!", look: "a shiny golf driver: long silver shaft, black rubber grip, big glossy gold-and-black driver head with a little sparkle" },
  { id: "lasauge-sauce", name: "Lasauge Sauce", slot: "offhand", cls: null, tier: "lasauge", effect: LASAUGE_EFFECTS.sauce, lore: "The secret recipe. Do not ask.", look: "a glowing squeeze bottle of bright red-orange sauce with a gold cap and a hand-drawn 'L' label, little sauce drops sparkling" },
  { id: "wife-aggro", name: "Wife Aggro", slot: "ring", cls: null, tier: "lasauge", effect: LASAUGE_EFFECTS.wife, lore: "Nobody, not even a boss, ignores her.", look: "a gold wedding ring with a huge sparkling heart-cut pink diamond and a tiny angry face sparkle" },
  { id: "nicaragua-cape", name: "Nicaraguan Flag Cape", slot: "cape", cls: null, tier: "lasauge", effect: LASAUGE_EFFECTS.flag, lore: "¡Pinolero hasta la muerte!", look: "a flowing cape in the flag of Nicaragua: blue-white-blue horizontal stripes with a small gold-ringed triangle emblem in the white middle stripe" },
];

for (const u of LASAUGE_ITEMS) LASAUGE_BY_ID[u.id] = u;

/**
 * Gift cosmetic sets: worn over your gear like LASAUGE! cosmetics (no stats), but never dropped — they only
 * arrive by mail. Art in scripts/sprites/pixelart/hero/uniques-ac.ts.
 */
export const GIFT_COSMETICS: (UniqueDef & { set: string })[] = [
  { id: "ac-hood", set: "Assassin's Creed", name: "Assassin's Hood", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Nothing is true; everything is permitted. (Assassin's Creed)", look: "white hood with a beak-shaped peak and red trim" },
  { id: "ac-robe", set: "Assassin's Creed", name: "Assassin's Robes", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Work in the dark to serve the light. (Assassin's Creed)", look: "white robes with a red sash band" },
  { id: "ac-trousers", set: "Assassin's Creed", name: "Assassin's Trousers", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Made for rooftops. (Assassin's Creed)", look: "charcoal fitted trousers" },
  { id: "ac-bracers", set: "Assassin's Creed", name: "Hidden Blade Bracers", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Stay your blade from the flesh of an innocent. (Assassin's Creed)", look: "leather bracers with a hidden blade" },
  { id: "ac-boots", set: "Assassin's Creed", name: "Assassin's Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Silent steps, long falls, soft haystacks. (Assassin's Creed)", look: "tall strapped leather boots" },
  { id: "ac-sash", set: "Assassin's Creed", name: "Brotherhood Sash", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Hide in plain sight. (Assassin's Creed)", look: "red sash with the insignia buckle" },
  { id: "ac-cape", set: "Assassin's Creed", name: "Assassin's Half-Cape", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Requiescat in pace. (Assassin's Creed)", look: "short red-lined white half-cape" },
];
for (const u of GIFT_COSMETICS) LASAUGE_BY_ID[u.id] = u;

export const UNIQUE_BY_ID: Record<string, UniqueDef> = Object.fromEntries(UNIQUES.map((u) => [u.id, u]));

/** Uniques a class can roll for a slot. */
export function uniquesFor(cls: ClassId, slot: Slot): UniqueDef[] {
  return UNIQUES.filter((u) => u.slot === slot && (u.cls === null || u.cls === cls));
}
