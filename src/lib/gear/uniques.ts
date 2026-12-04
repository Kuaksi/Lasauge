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
 * arrive by mail. Art in scripts/sprites/pixelart/hero/uniques-<set>.ts (ac, lol, wow, rambo, cs, zelda, rs,
 * iron, gueg, bolo).
 */
export const GIFT_COSMETICS: (UniqueDef & { set: string })[] = [
  { id: "ac-hood", set: "Assassin's Creed", name: "Assassin's Hood", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Nothing is true; everything is permitted. (Assassin's Creed)", look: "white hood with a beak-shaped peak and red trim" },
  { id: "ac-robe", set: "Assassin's Creed", name: "Assassin's Robes", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Work in the dark to serve the light. (Assassin's Creed)", look: "white robes with a red sash band" },
  { id: "ac-trousers", set: "Assassin's Creed", name: "Assassin's Trousers", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Made for rooftops. (Assassin's Creed)", look: "charcoal fitted trousers" },
  { id: "ac-bracers", set: "Assassin's Creed", name: "Hidden Blade Bracers", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Stay your blade from the flesh of an innocent. (Assassin's Creed)", look: "leather bracers with a hidden blade" },
  { id: "ac-boots", set: "Assassin's Creed", name: "Assassin's Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Silent steps, long falls, soft haystacks. (Assassin's Creed)", look: "tall strapped leather boots" },
  { id: "ac-sash", set: "Assassin's Creed", name: "Brotherhood Sash", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Hide in plain sight. (Assassin's Creed)", look: "red sash with the insignia buckle" },
  { id: "ac-cape", set: "Assassin's Creed", name: "Assassin's Half-Cape", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Requiescat in pace. (Assassin's Creed)", look: "short red-lined white half-cape" },
  { id: "lol-helm", set: "League of Legends", name: "Demacian Winged Helm", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "DEMACIA! (League of Legends)", look: "silver-blue winged helm with gold trim" },
  { id: "lol-plate", set: "League of Legends", name: "Demacian Battleplate", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "For the might of Demacia. (League of Legends)", look: "polished silver-blue plate with gold trim and a winged emblem" },
  { id: "lol-greaves", set: "League of Legends", name: "Demacian Greaves", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Hold the line! (League of Legends)", look: "silver plate greaves with blue cloth" },
  { id: "lol-gauntlets", set: "League of Legends", name: "Demacian Gauntlets", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Justice is swift. (League of Legends)", look: "gold-trimmed silver gauntlets" },
  { id: "lol-boots", set: "League of Legends", name: "Demacian Sabatons", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Victory. (League of Legends)", look: "silver plated boots with gold caps" },
  { id: "lol-cape", set: "League of Legends", name: "Demacia Cape", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "The Might of Demacia. (League of Legends)", look: "royal blue cape with gold trim" },
  { id: "wow-helm", set: "World of Warcraft", name: "Helm of the Frozen King", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "All that I am: anger, cruelty, vengeance. (World of Warcraft)", look: "spiked frost-blue crown helm with glowing blue eyes" },
  { id: "wow-plate", set: "World of Warcraft", name: "Frozen King's Battleplate", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Frostmourne hungers. (World of Warcraft)", look: "dark steel plate with frost runes and skull shoulders" },
  { id: "wow-legs", set: "World of Warcraft", name: "Frozen King's Legplates", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "No king rules forever. (World of Warcraft)", look: "dark steel legplates with frost runes" },
  { id: "wow-gauntlets", set: "World of Warcraft", name: "Frozen King's Gauntlets", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Kneel before the Lich King. (World of Warcraft)", look: "spiked dark gauntlets with frost glow" },
  { id: "wow-boots", set: "World of Warcraft", name: "Frozen King's Sabatons", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Icecrown awaits. (World of Warcraft)", look: "dark spiked sabatons" },
  { id: "wow-blade", set: "World of Warcraft", name: "Frostbound Runeblade", slot: "weapon", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "It hungers for souls. (World of Warcraft)", look: "huge runeblade with a skull hilt and glowing blue runes" },
  { id: "rambo-headband", set: "Rambo", name: "Red Headband", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Nothing is over! (Rambo)", look: "red cloth headband with trailing ends over messy hair" },
  { id: "rambo-vest", set: "Rambo", name: "Commando Tank & Bandolier", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "They drew first blood, not me. (Rambo)", look: "olive tank top with a crossed ammo bandolier" },
  { id: "rambo-pants", set: "Rambo", name: "Jungle Camo Pants", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Live for nothing, or die for something. (Rambo)", look: "green-brown jungle camo pants" },
  { id: "rambo-belt", set: "Rambo", name: "Ammo Belt", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "To survive a war, you gotta become war. (Rambo)", look: "leather belt lined with brass bullets" },
  { id: "rambo-boots", set: "Rambo", name: "Combat Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Mission accomplished. (Rambo)", look: "black laced combat boots" },
  { id: "rambo-knife", set: "Rambo", name: "Survival Knife", slot: "weapon", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "A real survival tool. (Rambo)", look: "big serrated survival knife with a dark handle" },
  { id: "cs-helmet", set: "CS:GO", name: "Counter-Terrorist Helmet", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Counter-Terrorists win. (CS:GO)", look: "dark tactical helmet with goggles" },
  { id: "cs-vest", set: "CS:GO", name: "Kevlar Vest", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Kevlar + helmet, please. (CS:GO)", look: "navy kevlar vest with pouches" },
  { id: "cs-pants", set: "CS:GO", name: "Tactical Pants", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Rush B, don't stop. (CS:GO)", look: "dark grey tactical pants with knee pads" },
  { id: "cs-gloves", set: "CS:GO", name: "Specialist Gloves", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Inspect element. (CS:GO)", look: "black tactical gloves" },
  { id: "cs-boots", set: "CS:GO", name: "Tactical Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Footsteps give you away. (CS:GO)", look: "black tactical boots" },
  { id: "cs-rifle", set: "CS:GO", name: "Redline Rifle", slot: "weapon", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "One tap. (CS:GO)", look: "black assault rifle with red line accents and a curved magazine" },
  { id: "zelda-cap", set: "Zelda", name: "Hero's Green Cap", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "It's dangerous to go alone! (Zelda)", look: "long pointed green cap" },
  { id: "zelda-tunic", set: "Zelda", name: "Hero's Green Tunic", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Courage need not be remembered. (Zelda)", look: "green tunic with a brown belt strap and white undershirt" },
  { id: "zelda-tights", set: "Zelda", name: "Hero's Tights", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Hyaaah! (Zelda)", look: "white tights" },
  { id: "zelda-gauntlets", set: "Zelda", name: "Hero's Gauntlets", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Hey! Listen! (Zelda)", look: "brown leather gauntlets" },
  { id: "zelda-boots", set: "Zelda", name: "Hero's Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "A long way to Hyrule. (Zelda)", look: "brown leather boots" },
  { id: "zelda-shield", set: "Zelda", name: "Hylian-Style Shield", slot: "offhand", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Courage, wisdom and power. (Zelda)", look: "blue kite shield with a red bird crest and three gold triangles" },
  { id: "rs-partyhat", set: "RuneScape", name: "Blue Partyhat", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Selling blue partyhat, 1b. (RuneScape)", look: "blue paper party crown with points" },
  { id: "rs-platebody", set: "RuneScape", name: "Rune Platebody", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Rune armour, the dream at level 40. (RuneScape)", look: "cyan-blue rune platebody" },
  { id: "rs-platelegs", set: "RuneScape", name: "Rune Platelegs", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Buying gf. (RuneScape)", look: "cyan-blue rune platelegs" },
  { id: "rs-boots", set: "RuneScape", name: "Rune Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Doubling money at the GE. (RuneScape)", look: "cyan-blue rune boots" },
  { id: "rs-cape", set: "RuneScape", name: "Skill Cape of Mastery", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "99! (RuneScape)", look: "gold-trimmed skill cape with a small emblem" },
  { id: "rs-scimitar", set: "RuneScape", name: "Rune Scimitar", slot: "weapon", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "The classic. (RuneScape)", look: "curved cyan-blue rune scimitar" },
  { id: "iron-helmet", set: "Iron Man", name: "Iron Helmet", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "I am Iron Man. (Iron Man)", look: "red and gold armored helmet with glowing eye slits" },
  { id: "iron-chest", set: "Iron Man", name: "Arc Reactor Armor", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Proof that Tony Stark has a heart. (Iron Man)", look: "red armor chest with gold trim and a glowing round arc reactor" },
  { id: "iron-legs", set: "Iron Man", name: "Iron Leg Armor", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Sometimes you gotta run before you can walk. (Iron Man)", look: "red and gold leg armor" },
  { id: "iron-gauntlets", set: "Iron Man", name: "Repulsor Gauntlets", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Repulsors online. (Iron Man)", look: "red gauntlets with glowing palm repulsors" },
  { id: "iron-boots", set: "Iron Man", name: "Thruster Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Flight systems ready. (Iron Man)", look: "red-gold armored boots with glowing thrusters" },
  { id: "iron-belt", set: "Iron Man", name: "Stark Utility Belt", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Built in a cave. (Iron Man)", look: "gold armored belt with a small glow" },
  { id: "gueg-mask", set: "El Güegüense", name: "Güegüense Mask & Hat", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "¡Macho ratón! (El Güegüense, Nicaragua)", look: "pink mask with black mustache under a wide feathered hat with mirrors and ribbons" },
  { id: "gueg-jacket", set: "El Güegüense", name: "Güegüense Jacket", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Patrimonio de Nicaragua. (El Güegüense)", look: "embroidered red and gold jacket with lace cuffs" },
  { id: "gueg-pants", set: "El Güegüense", name: "Güegüense Lace Pants", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Baile de Diriamba. (El Güegüense, Nicaragua)", look: "dark pants with white lace trim" },
  { id: "gueg-boots", set: "El Güegüense", name: "Güegüense Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Fiesta de San Sebastián. (El Güegüense, Nicaragua)", look: "shiny black boots" },
  { id: "gueg-sash", set: "El Güegüense", name: "Nicaraguan Sash", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "¡Viva Nicaragua! (El Güegüense)", look: "blue-white-blue sash" },
  { id: "gueg-sonaja", set: "El Güegüense", name: "Sonaja Rattle", slot: "offhand", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Al ritmo del son. (El Güegüense, Nicaragua)", look: "decorated gourd rattle with colorful ribbons" },
  { id: "bolo-cap", set: "El Bolo", name: "Bolo's Backwards Cap", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "¿Y vos qué me ves? (El Bolo, Nicaragua)", look: "backwards red cap, slightly crooked" },
  { id: "bolo-shirt", set: "El Bolo", name: "Stained Guayabera", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Una más y nos vamos. (El Bolo, Nicaragua)", look: "half-unbuttoned white guayabera with a stain" },
  { id: "bolo-shorts", set: "El Bolo", name: "Fiesta Shorts", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "La última, de verdad. (El Bolo, Nicaragua)", look: "khaki shorts" },
  { id: "bolo-chinelas", set: "El Bolo", name: "Chinelas", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "¿Dónde dejé el carro? (El Bolo, Nicaragua)", look: "blue flip-flops on bare feet" },
  { id: "bolo-tona", set: "El Bolo", name: "Toña Bien Helada", slot: "offhand", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Una Toña bien helada. (El Bolo, Nicaragua)", look: "green beer bottle with a red and yellow label, frosty" },
];
for (const u of GIFT_COSMETICS) LASAUGE_BY_ID[u.id] = u;

/** Silly prizes for whoever finishes #1 on the daily leaderboard (a random one they don't have yet). */
export const FUNNY_COSMETICS: UniqueDef[] = [
  { id: "funny-cone", name: "Traffic Cone Hat", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily Champion prize. Caution: genius at work.", look: "an orange and white traffic cone worn as a hat" },
  { id: "funny-propeller", name: "Propeller Beanie", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily Champion prize. Thinks so fast the hat spins.", look: "a rainbow propeller beanie" },
  { id: "funny-chicken", name: "Rubber Chicken", slot: "weapon", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily Champion prize. SQUEAK.", look: "a yellow rubber chicken held like a sword" },
  { id: "funny-clown-shoes", name: "Clown Shoes", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily Champion prize. Honk honk, make way.", look: "huge red clown shoes" },
  { id: "funny-tutu", name: "Champion's Tutu", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily Champion prize. Pirouette on the competition.", look: "a puffy pink ballet tutu" },
  { id: "funny-flamingo", name: "Flamingo Floatie", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily Champion prize. Stays afloat at the top.", look: "an inflatable pink flamingo pool ring around the waist" },
];
for (const u of FUNNY_COSMETICS) LASAUGE_BY_ID[u.id] = u;

/** One-off cosmetics made for a single hero (mail-only, never in the set choice). */
export const PERSONAL_COSMETICS: UniqueDef[] = [
  { id: "big-eggplant", name: "Nerrry's Third Leg", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Made for Nerrry. Size matters, and Nerrry never had to worry. 🍆", look: "a giant shiny black eggplant costume worn around the legs" },
  { id: "angel-wings", name: "Angel Wings", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Made for Kuaksi, the Creator. Heaven sent.", look: "big white feathered angel wings" },
  { id: "creator-spark", name: "Creator's Spark", slot: "ring", cls: null, tier: "lasauge", effect: "Cosmetic · Creator Aura", lore: "Made for Kuaksi, the Creator. The first light of the Lasauge world, still burning.", look: "a gold ring holding a tiny swirling galaxy" },
];
for (const u of PERSONAL_COSMETICS) LASAUGE_BY_ID[u.id] = u;

/**
 * Daily-raid cosmetic sets: each themed daily raid drops one piece to everyone who fought it (see
 * DAILY_THEMES in lib/raid/config.ts). Art in scripts/sprites/pixelart/hero/uniques-gundam.ts.
 */
export const RAID_COSMETICS: (UniqueDef & { set: string })[] = [
  { id: "gundam-helmet", set: "Gundam", name: "V-Fin Gundam Helmet", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily raid drop. Amuro, launching! (Gundam)", look: "white helmet with a yellow V-fin, green eyes and a red chin" },
  { id: "gundam-chest", set: "Gundam", name: "Core Block Chestplate", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily raid drop. Luna Titanium, of course. (Gundam)", look: "blue chest with yellow vents and white shoulders" },
  { id: "gundam-gloves", set: "Gundam", name: "Manipulator Gauntlets", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily raid drop. Steady hands on the beam saber. (Gundam)", look: "white forearms with grey mechanical hands" },
  { id: "gundam-belt", set: "Gundam", name: "V-Waist Armor", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily raid drop. The V stands for Victory. (Gundam)", look: "red waist with a yellow V and white skirt plates" },
  { id: "gundam-pants", set: "Gundam", name: "Mobile Suit Leg Armor", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily raid drop. 18 meters tall, give or take. (Gundam)", look: "white leg armor with panel lines" },
  { id: "gundam-boots", set: "Gundam", name: "Thruster Feet", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", lore: "Daily raid drop. Built for atmospheric re-entry. (Gundam)", look: "chunky red and white mech feet with thrusters" },
  { id: "gundam-aura", set: "Gundam", name: "Psycho-Frame Core", slot: "ring", cls: null, tier: "lasauge", effect: "Cosmetic: the Newtype Aura, a green psycho-frame glow", lore: "Daily raid drop. Feel the Newtype flash. (Gundam)", look: "white mech ring with a gold V-fin holding a glowing green crystal" },
];
for (const u of RAID_COSMETICS) LASAUGE_BY_ID[u.id] = u;

/** The Shop: cosmetics sold one piece at a time, for 🪙 gold OR 💠 Essence. Weapons are for one class each. */
export interface ShopPrice { gold: number; essence: number }
/** every class weapon costs the same */
const WEAPON_PRICE: ShopPrice = { gold: 650, essence: 6500 };
export const SHOP_COSMETICS: (UniqueDef & { set: string; price: ShopPrice })[] = [
  { id: "ff-dragoon-helm", set: "Final Fantasy", name: "Dragoon Helm", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 350, essence: 3500 }, lore: "Jump! And come down like a falling star. (Final Fantasy)", look: "sleek cobalt-blue dragon-head helm with a tall swept-back crest and a gold brow" },
  { id: "ff-soldier-uniform", set: "Final Fantasy", name: "SOLDIER 1st Class Uniform", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 500, essence: 5000 }, lore: "Embrace your dreams, and protect your honor. (Final Fantasy)", look: "dark navy sleeveless turtleneck with a big silver pauldron on one shoulder and crossed brown harness straps" },
  { id: "ff-soldier-trousers", set: "Final Fantasy", name: "SOLDIER Trousers", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 250, essence: 2500 }, lore: "Standard issue, legendary wearer. (Final Fantasy)", look: "baggy dark navy combat trousers" },
  { id: "ff-materia-bracers", set: "Final Fantasy", name: "Materia Bracers", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 200, essence: 2000 }, lore: "A glowing green orb hums in the slot. (Final Fantasy)", look: "black gloves with steel bracers, each holding a glowing green materia orb" },
  { id: "ff-chocobo-boots", set: "Final Fantasy", name: "Chocobo Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 150, essence: 1500 }, lore: "Kweh! (Final Fantasy)", look: "fluffy bright-yellow feathered boots with orange chocobo-toe tips" },
  { id: "ff-materia-belt", set: "Final Fantasy", name: "Materia Belt", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 100, essence: 1000 }, lore: "Green, red, blue, yellow: collect them all. (Final Fantasy)", look: "brown leather belt with a silver buckle and four glowing materia orbs (green, red, blue, yellow)" },
  { id: "ff-crystal-mantle", set: "Final Fantasy", name: "Crystal Mantle", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 400, essence: 4000 }, lore: "The crystals chose you. (Final Fantasy)", look: "long crimson cape with a gold hem and a glowing blue crystal clasp" },
  { id: "ff-buster-blade", set: "Final Fantasy", name: "Buster Blade", slot: "weapon", cls: "warrior", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Bigger than its owner. Exactly as intended. (Final Fantasy)", look: "a huge broad steel cleaver-sword with two round holes near the hilt and a wrapped grip" },
  { id: "ff-mage-masher", set: "Final Fantasy", name: "Mage Mashers", slot: "weapon", cls: "rogue", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Steal first, ask later. (Final Fantasy)", look: "a pair of curved silver daggers with gold guards and violet grips" },
  { id: "ff-crystal-rod", set: "Final Fantasy", name: "Firaga Rod", slot: "weapon", cls: "wizard", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Fire, Fira, Firaga. (Final Fantasy)", look: "a long golden rod topped by a caged crimson crystal with a small flame" },
  { id: "ff-moogle-totem", set: "Final Fantasy", name: "Moogle Totem", slot: "weapon", cls: "shaman", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Kupo! (Final Fantasy)", look: "a wooden totem mace topped with a little white moogle with tiny bat wings and a red pom-pom" },
  { id: "ff-artemis-bow", set: "Final Fantasy", name: "Artemis Bow", slot: "weapon", cls: "hunter", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Fired by moonlight. (Final Fantasy)", look: "an elegant silver-white bow with glowing blue crystal tips and a pale moonlight string" },
  // Transformers
  { id: "tf-prime-helm", set: "Transformers", name: "Prime Helm", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 400, essence: 4000 }, lore: "Autobots, roll out! (Transformers)", look: "blue robot head helmet with tall antenna fins on both sides, a silver faceplate over the mouth and glowing blue eyes" },
  { id: "tf-autobot-chest", set: "Transformers", name: "Autobot Chestplate", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 550, essence: 5500 }, lore: "Freedom is the right of all sentient beings. (Transformers)", look: "red truck-cab chest armor with two blue glass window panels, a silver grille in the middle and big red shoulder blocks" },
  { id: "tf-truck-legs", set: "Transformers", name: "Truck Leg Armor", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 300, essence: 3000 }, lore: "Half robot, half eighteen-wheeler. (Transformers)", look: "blue robotic leg plating with silver knee plates and panel lines" },
  { id: "tf-servo-gauntlets", set: "Transformers", name: "Servo Gauntlets", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 250, essence: 2500 }, lore: "Transform and grip. (Transformers)", look: "blue mechanical gauntlets with silver knuckles and a red stripe" },
  { id: "tf-wheel-boots", set: "Transformers", name: "Wheel Boots", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 200, essence: 2000 }, lore: "Built-in tires for a quick getaway. (Transformers)", look: "chunky blue robot feet with small black tires with silver hubs on the sides" },
  { id: "tf-matrix-belt", set: "Transformers", name: "Matrix Belt", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 150, essence: 1500 }, lore: "Light our darkest hour. (Transformers)", look: "grey metal belt with a glowing blue spark-core buckle in a gold frame" },
  { id: "tf-smokestacks", set: "Transformers", name: "Exhaust Stacks", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 450, essence: 4500 }, lore: "Every great leader needs chrome. (Transformers)", look: "two tall shiny chrome truck exhaust pipes rising behind the shoulders, worn on the back" },
  { id: "tf-energon-axe", set: "Transformers", name: "Energon Axe", slot: "weapon", cls: "warrior", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Forged from pure Energon. (Transformers)", look: "a robotic battle axe with a glowing orange-pink energon blade on a grey mechanical haft" },
  { id: "tf-decepticon-blades", set: "Transformers", name: "Decepticon Blades", slot: "weapon", cls: "rogue", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Decepticons, attack! (Transformers)", look: "a pair of jagged purple energy blades on black mechanical handles" },
  { id: "tf-allspark-staff", set: "Transformers", name: "AllSpark Staff", slot: "weapon", cls: "wizard", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "The cube that gives life to machines. (Transformers)", look: "a grey metal staff topped by a glowing blue AllSpark cube covered in glyphs" },
  { id: "tf-wrecker-hammer", set: "Transformers", name: "Wrecker Hammer", slot: "weapon", cls: "shaman", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Wreck and rule! (Transformers)", look: "a big mechanical war hammer with a glowing blue energon core and red stripes" },
  { id: "tf-ion-bow", set: "Transformers", name: "Ion Bow", slot: "weapon", cls: "hunter", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Locked on target. (Transformers)", look: "a mechanical folding bow with blue armor plates and a glowing cyan ion string" },
  // Pokémon
  { id: "pk-trainer-cap", set: "Pokémon", name: "Trainer's Cap", slot: "helmet", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 300, essence: 3000 }, lore: "Gotta catch 'em all! (Pokémon)", look: "red-and-white baseball cap with a red-and-white ball emblem on the front, worn by a Pokémon trainer" },
  { id: "pk-trainer-vest", set: "Pokémon", name: "Trainer's Vest", slot: "chest", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 400, essence: 4000 }, lore: "I choose you! (Pokémon)", look: "blue sleeveless vest with white trim over a black t-shirt" },
  { id: "pk-trainer-jeans", set: "Pokémon", name: "Trainer's Jeans", slot: "pants", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 200, essence: 2000 }, lore: "Ready for the long road to Victory Road. (Pokémon)", look: "blue jeans" },
  { id: "pk-trainer-gloves", set: "Pokémon", name: "Trainer's Gloves", slot: "gloves", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 150, essence: 1500 }, lore: "A good throw starts with a good grip. (Pokémon)", look: "green fingerless gloves" },
  { id: "pk-sneakers", set: "Pokémon", name: "Running Sneakers", slot: "boots", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 250, essence: 2500 }, lore: "Hold B to run. (Pokémon)", look: "red-white-and-black sneakers" },
  { id: "pk-pokeball-belt", set: "Pokémon", name: "Poké Ball Belt", slot: "belt", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 350, essence: 3500 }, lore: "Six slots, six friends. (Pokémon)", look: "black belt holding six small red-and-white capture balls" },
  { id: "pk-pikachu-buddy", set: "Pokémon", name: "Pikachu Buddy", slot: "cape", cls: null, tier: "lasauge", effect: "Cosmetic", price: { gold: 600, essence: 6000 }, lore: "Pika pika! It refuses to ride in a ball. (Pokémon)", look: "a little yellow electric mouse with red cheeks and black-tipped ears riding on your back, peeking over your shoulder" },
  { id: "pk-aegislash-blade", set: "Pokémon", name: "Aegislash Blade", slot: "weapon", cls: "warrior", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "A sword that chooses its king. (Pokémon)", look: "a living ghost sword: steel blade, golden hilt and guard, purple ribbon and a single purple eye on the guard" },
  { id: "pk-scyther-blades", set: "Pokémon", name: "Scyther Blades", slot: "weapon", cls: "rogue", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Faster than the eye can follow. (Pokémon)", look: "a pair of green curved scythe blades with pale edges" },
  { id: "pk-psychic-spoon", set: "Pokémon", name: "Psychic Spoon", slot: "weapon", cls: "wizard", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Bend it with your mind. (Pokémon)", look: "a long staff ending in a big shiny silver spoon with a pink psychic glow" },
  { id: "pk-bone-club", set: "Pokémon", name: "Bone Club", slot: "weapon", cls: "shaman", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Bonemerang! (Pokémon)", look: "a big white bone club with knobbed ends" },
  { id: "pk-leaf-bow", set: "Pokémon", name: "Leaf Arrow Bow", slot: "weapon", cls: "hunter", tier: "lasauge", effect: "Cosmetic", price: WEAPON_PRICE, lore: "Every arrow a feather. (Pokémon)", look: "a wooden bow wrapped in green leaves with a vine string and a leaf-feather arrow" },
];
for (const u of SHOP_COSMETICS) LASAUGE_BY_ID[u.id] = u;
export const SHOP_BY_ID: Record<string, (typeof SHOP_COSMETICS)[number]> = Object.fromEntries(SHOP_COSMETICS.map((u) => [u.id, u]));

export const UNIQUE_BY_ID: Record<string, UniqueDef> = Object.fromEntries(UNIQUES.map((u) => [u.id, u]));

/** Uniques a class can roll for a slot. */
export function uniquesFor(cls: ClassId, slot: Slot): UniqueDef[] {
  return UNIQUES.filter((u) => u.slot === slot && (u.cls === null || u.cls === cls));
}

/** The gift sets in the order they're offered. */
export const GIFT_SETS: string[] = [...new Set(GIFT_COSMETICS.map((g) => g.set))];

/**
 * Simple game: every Mythic one-of-a-kind is also a cosmetic that EVERY hero owns (worn like any other
 * cosmetic; its art and franchise aura come along).
 */
export const MYTHIC_COSMETICS: UniqueDef[] = UNIQUES.filter((u) => u.tier !== "lasauge");
for (const u of UNIQUES) if (!LASAUGE_BY_ID[u.id]) LASAUGE_BY_ID[u.id] = u;
export const isMythicCosmetic = (id: string) => !!UNIQUE_BY_ID[id] && UNIQUE_BY_ID[id].tier !== "lasauge";

/** Every hero owns these: all the Mythic one-of-a-kinds and every gift set. */
export const STARTER_COSMETICS: UniqueDef[] = [...MYTHIC_COSMETICS, ...GIFT_COSMETICS];

/** Daily quest rewards: a random piece the hero doesn't own yet from the old Shop sets (more sets to come). */
export const DAILY_REWARD_COSMETICS: UniqueDef[] = [...SHOP_COSMETICS];

/** How the Wardrobe groups cosmetics. Every cosmetic is in exactly one group. */
export interface CosmeticSet {
  name: string;
  /** how you get it */
  how: string;
  ids: string[];
  /** a real outfit (one piece per slot, plus a weapon per class): has a "Wear set" button */
  outfit: boolean;
}
const setsOf = (list: { id: string; set: string }[], how: string): CosmeticSet[] =>
  [...new Set(list.map((u) => u.set))].map((name) => ({ name, how, outfit: true, ids: list.filter((u) => u.set === name).map((u) => u.id) }));
export const COSMETIC_SETS: CosmeticSet[] = [
  ...setsOf(GIFT_COSMETICS, "Everyone has it"),
  ...setsOf(SHOP_COSMETICS, "Daily quest rewards"),
  ...setsOf(RAID_COSMETICS, "Raid boss kills"),
  { name: "Mythic one-of-a-kinds", how: "Everyone has them", outfit: false, ids: MYTHIC_COSMETICS.map((u) => u.id) },
  { name: "Funny prizes", how: "#1 on the daily leaderboard", outfit: false, ids: FUNNY_COSMETICS.map((u) => u.id) },
  { name: "LASAUGE! specials", how: "Very rare gifts", outfit: false, ids: [...LASAUGE_ITEMS.map((u) => u.id), ...UNIQUES.filter((u) => u.tier === "lasauge").map((u) => u.id), ...PERSONAL_COSMETICS.map((u) => u.id)] },
];
export const SET_OF: Record<string, string> = Object.fromEntries(COSMETIC_SETS.flatMap((s) => s.ids.map((id) => [id, s.name])));

/** Weapons and off-hands belong to a class: a Wizard's staff can't go in a Warrior's hand. */
export const CLASS_LOCKED_SLOTS: readonly Slot[] = ["weapon", "offhand"];
/** The class a cosmetic is locked to, or null if any hero can wear it. */
export function cosmeticClassLock(id: string): ClassId | null {
  const d = LASAUGE_BY_ID[id];
  return d && d.cls && CLASS_LOCKED_SLOTS.includes(d.slot) ? d.cls : null;
}
