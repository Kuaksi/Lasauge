/**
 * Movie & game references for non-set Epic and Legendary gear.
 *   Epic      → a famous material / faction + the base: "Valyrian Steel Greathelm", "Beskar Gauntlets".
 *   Legendary → owned by an iconic hero of your class: "Gandalf's Spellstaff", "Kratos' Warboots".
 * The lore line (shown on the item card) names the movie or game.
 */
import type { ClassId } from "@/lib/character/classes";

export interface GearRef {
  /** text before the base type */
  prefix: string;
  source: string;
  lore: string;
}

export const EPIC_REFS: GearRef[] = [
  { prefix: "Valyrian Steel", source: "Game of Thrones", lore: "Forged with dragonfire, or so the maesters say." },
  { prefix: "Beskar", source: "The Mandalorian", lore: "This is the way." },
  { prefix: "Mithril", source: "The Lord of the Rings", lore: "Light as a feather, hard as dragon scales." },
  { prefix: "Vibranium", source: "Black Panther", lore: "Wakanda's finest metal. Absorbs every hit." },
  { prefix: "Adamantium", source: "X-Men", lore: "Practically indestructible. Bub." },
  { prefix: "Daedric", source: "Skyrim", lore: "Forged under a blood moon with a daedra heart." },
  { prefix: "Dwemer", source: "Skyrim", lore: "Ancient dwarven bronze, still humming." },
  { prefix: "Jedi", source: "Star Wars", lore: "An elegant piece for a more civilized age." },
  { prefix: "Sith", source: "Star Wars", lore: "Peace is a lie. There is only passion." },
  { prefix: "Hylian", source: "The Legend of Zelda", lore: "It's dangerous to go alone. Take this." },
  { prefix: "Witcher", source: "The Witcher", lore: "Steel for humans, silver for monsters." },
  { prefix: "Horadric", source: "Diablo", lore: "Stay awhile and listen." },
  { prefix: "Chozo", source: "Metroid", lore: "Ancient bird-folk technology." },
  { prefix: "Vault-Tec", source: "Fallout", lore: "Prepare for the future!" },
  { prefix: "N7", source: "Mass Effect", lore: "Standard issue for Alliance special forces." },
  { prefix: "Kingsguard", source: "Game of Thrones", lore: "Sworn to protect the king." },
  { prefix: "Gondorian", source: "The Lord of the Rings", lore: "For Gondor!" },
  { prefix: "Asgardian", source: "Thor", lore: "Forged in the heart of a dying star." },
  { prefix: "Firelink", source: "Dark Souls", lore: "Praise the Sun! \\[T]/" },
  { prefix: "Tarnished", source: "Elden Ring", lore: "Arise now, ye Tarnished." },
  { prefix: "Hallownest", source: "Hollow Knight", lore: "No cost too great." },
  { prefix: "Rathalos", source: "Monster Hunter", lore: "Carved from the King of the Skies." },
  { prefix: "Stark Industries", source: "Iron Man", lore: "Built in a cave… with a box of scraps!" },
  { prefix: "Shinra", source: "Final Fantasy VII", lore: "Property of the Shinra Electric Power Company." },
  { prefix: "Night's Watch", source: "Game of Thrones", lore: "I am the sword in the darkness." },
  { prefix: "Umbrella Corp", source: "Resident Evil", lore: "Our business is life itself." },
  { prefix: "Aperture Science", source: "Portal", lore: "The cake is a lie." },
  { prefix: "Ghostbusters", source: "Ghostbusters", lore: "Who you gonna call?" },
  { prefix: "Hogwarts", source: "Harry Potter", lore: "Mischief managed." },
  { prefix: "Nuka-Cola", source: "Fallout", lore: "Zap that thirst!" },
];

export const LEGENDARY_REFS: Record<ClassId, GearRef[]> = {
  warrior: [
    { prefix: "Kratos'", source: "God of War", lore: "BOY." },
    { prefix: "Aragorn's", source: "The Lord of the Rings", lore: "A day may come… but it is not this day!" },
    { prefix: "Thor's", source: "Avengers", lore: "Bring me Thanos!" },
    { prefix: "Arthas'", source: "Warcraft", lore: "Frostmourne hungers." },
    { prefix: "Guts'", source: "Berserk", lore: "It was too big to be called a sword." },
    { prefix: "Leonidas'", source: "300", lore: "THIS IS SPARTA!" },
    { prefix: "Artorias'", source: "Dark Souls", lore: "Walker of the Abyss." },
    { prefix: "Doom Slayer's", source: "DOOM", lore: "Rip and tear, until it is done." },
    { prefix: "Maximus'", source: "Gladiator", lore: "Are you not entertained?!" },
  ],
  wizard: [
    { prefix: "Gandalf's", source: "The Lord of the Rings", lore: "You shall not pass!" },
    { prefix: "Dumbledore's", source: "Harry Potter", lore: "Happiness can be found even in the darkest of times." },
    { prefix: "Yennefer's", source: "The Witcher", lore: "Lilac and gooseberries." },
    { prefix: "Doctor Strange's", source: "Doctor Strange", lore: "Dormammu, I've come to bargain." },
    { prefix: "Jaina's", source: "Warcraft", lore: "The tides of magic answer to her." },
    { prefix: "Vivi's", source: "Final Fantasy IX", lore: "How do you prove that you exist?" },
    { prefix: "Khadgar's", source: "Warcraft", lore: "Archmage of the Kirin Tor." },
    { prefix: "Mickey's", source: "Fantasia", lore: "The Sorcerer's Apprentice. Watch the brooms." },
  ],
  rogue: [
    { prefix: "Ezio's", source: "Assassin's Creed II", lore: "Nothing is true, everything is permitted." },
    { prefix: "Corvo's", source: "Dishonored", lore: "The Royal Protector strikes from the shadows." },
    { prefix: "Garrett's", source: "Thief", lore: "Master thief of the City." },
    { prefix: "Snake's", source: "Metal Gear Solid", lore: "Kept you waiting, huh?" },
    { prefix: "Arya's", source: "Game of Thrones", lore: "A girl has no name." },
    { prefix: "Jack Sparrow's", source: "Pirates of the Caribbean", lore: "Why is the rum always gone?" },
    { prefix: "Nathan Drake's", source: "Uncharted", lore: "Sic parvis magna." },
    { prefix: "Sam Fisher's", source: "Splinter Cell", lore: "Three green lights in the dark." },
  ],
  hunter: [
    { prefix: "Legolas'", source: "The Lord of the Rings", lore: "That still only counts as one!" },
    { prefix: "Aloy's", source: "Horizon Zero Dawn", lore: "Machine hunter of the Nora." },
    { prefix: "Katniss'", source: "The Hunger Games", lore: "I volunteer as tribute!" },
    { prefix: "Hawkeye's", source: "Avengers", lore: "The city is flying, we're fighting an army of robots, and I have a bow and arrow." },
    { prefix: "Lara Croft's", source: "Tomb Raider", lore: "Everything lost is meant to be found." },
    { prefix: "Robin Hood's", source: "Robin Hood", lore: "Rob from the rich, give to the poor." },
    { prefix: "Sylvanas'", source: "Warcraft", lore: "Ranger-General of Silvermoon." },
    { prefix: "Rexxar's", source: "Warcraft", lore: "Champion of the Horde, never alone in the wild." },
  ],
  shaman: [
    { prefix: "Thrall's", source: "Warcraft", lore: "For the Horde!" },
    { prefix: "Aang's", source: "Avatar: The Last Airbender", lore: "Yip yip!" },
    { prefix: "Raiden's", source: "Mortal Kombat", lore: "Thunder god of Earthrealm." },
    { prefix: "Storm's", source: "X-Men", lore: "Do you know what happens to a toad when it's struck by lightning?" },
    { prefix: "Yoda's", source: "Star Wars", lore: "Do. Or do not. There is no try." },
    { prefix: "Rafiki's", source: "The Lion King", lore: "It is time." },
    { prefix: "Toph's", source: "Avatar: The Last Airbender", lore: "The greatest earthbender in the world." },
    { prefix: "Drek'Thar's", source: "Warcraft", lore: "The elements will guide us." },
  ],
};

const ALL: GearRef[] = [...EPIC_REFS, ...Object.values(LEGENDARY_REFS).flat()].sort((a, b) => b.prefix.length - a.prefix.length);

/** The movie / game reference behind an Epic or Legendary item name, if any. */
export function referenceFor(name: string): GearRef | null {
  return ALL.find((r) => name.startsWith(r.prefix + " ")) ?? null;
}
