import { describe, expect, it } from "vitest";
import { damerauLevenshtein, fuzzyThreshold, matchAnswer, matchKey, normalize } from "./normalize";

const answers = [
  { id: "ff7", canonical: "Final Fantasy VII", aliases: ["FF7"] },
  { id: "ff10", canonical: "Final Fantasy X", aliases: ["FFX"] },
  { id: "pokemon-red", canonical: "Pokémon Red", aliases: [] },
  { id: "kotr", canonical: "Knights of the Round", aliases: ["KotR"] },
  { id: "rnc", canonical: "Ratchet & Clank", aliases: [] },
  { id: "witcher", canonical: "The Witcher 3: Wild Hunt", aliases: ["Witcher 3"] },
  { id: "mew", canonical: "Mew", aliases: [] },
  { id: "mewtwo", canonical: "Mewtwo", aliases: [] },
  { id: "halo2", canonical: "Halo 2", aliases: [] },
  { id: "halo3", canonical: "Halo 3", aliases: [] },
  { id: "pacman", canonical: "Pac-Man", aliases: [] },
  { id: "assassins", canonical: "Assassin's Creed", aliases: [] },
  { id: "iambread", canonical: "I Am Bread", aliases: [] },
  { id: "ff1", canonical: "Final Fantasy I", aliases: [] },
];

describe("normalize", () => {
  it("lowercases, trims and collapses whitespace", () => {
    expect(normalize("   Super    MARIO  ")).toBe("super mario");
  });
  it("strips accents", () => {
    expect(normalize("Pokémon")).toBe("pokemon");
    expect(normalize("Ōkami")).toBe("okami");
  });
  it("strips punctuation and handles apostrophes", () => {
    expect(normalize("Assassin's Creed: Unity!")).toBe("assassins creed unity");
    expect(normalize("Spider-Man")).toBe("spider man");
  });
  it("turns & into and", () => {
    expect(normalize("Ratchet & Clank")).toBe("ratchet and clank");
    expect(normalize("Ratchet&Clank")).toBe("ratchet and clank");
  });
  it("removes a leading 'the'", () => {
    expect(normalize("The Legend of Zelda")).toBe("legend of zelda");
    expect(normalize("Theme Hospital")).toBe("theme hospital");
    expect(normalize("the")).toBe("the");
  });
  it("converts roman numerals to arabic", () => {
    expect(normalize("Final Fantasy VII")).toBe("final fantasy 7");
    expect(normalize("Final Fantasy 7")).toBe("final fantasy 7");
    expect(normalize("Grand Theft Auto V")).toBe("grand theft auto 5");
    expect(normalize("Street Fighter IV")).toBe("street fighter 4");
    expect(normalize("Civilization XIV")).toBe("civilization 14");
  });
  it("only treats a lone 'i' as a numeral at the end of a multi-word title", () => {
    expect(normalize("I Am Bread")).toBe("i am bread");
    expect(normalize("Final Fantasy I")).toBe("final fantasy 1");
    expect(normalize("i")).toBe("i");
  });
  it("does not convert words that merely contain numeral letters", () => {
    expect(normalize("Mix Master Civ")).toBe("mix master civ");
    expect(normalize("Vivi")).toBe("vivi");
  });
  it("matchKey removes spaces", () => {
    expect(matchKey("Pac Man")).toBe(matchKey("pacman"));
    expect(matchKey("Pac-Man")).toBe("pacman");
  });
});

describe("damerauLevenshtein", () => {
  it("counts edits", () => {
    expect(damerauLevenshtein("kitten", "sitting")).toBe(3);
    expect(damerauLevenshtein("abc", "abc")).toBe(0);
    expect(damerauLevenshtein("", "abc")).toBe(3);
  });
  it("counts a transposition as one edit", () => {
    expect(damerauLevenshtein("bahamut", "bahaumt")).toBe(1);
    expect(damerauLevenshtein("ab", "ba")).toBe(1);
  });
  it("early-exits above max", () => {
    expect(damerauLevenshtein("aaaaaaaa", "bbbbbbbb", 2)).toBeGreaterThan(2);
  });
});

describe("fuzzyThreshold", () => {
  it("follows the 3 / 4–5 / 6–9 / 10+ rule", () => {
    expect(fuzzyThreshold(3)).toBe(0);
    expect(fuzzyThreshold(4)).toBe(1);
    expect(fuzzyThreshold(5)).toBe(1);
    expect(fuzzyThreshold(9)).toBe(2);
    expect(fuzzyThreshold(10)).toBe(3);
  });
  it("fixes typos to the closest answer and rejects far-off text", () => {
    const geo = [
      { id: "fr", canonical: "France", aliases: [] },
      { id: "li", canonical: "Liechtenstein", aliases: [] },
      { id: "au", canonical: "Austria", aliases: [] },
      { id: "aus", canonical: "Australia", aliases: [] },
    ];
    expect(matchAnswer("frnace", geo)).toMatchObject({ kind: "fuzzy", answerId: "fr" });
    expect(matchAnswer("lichtenstien", geo)).toMatchObject({ kind: "fuzzy", answerId: "li" });
    expect(matchAnswer("austira", geo)).toMatchObject({ kind: "fuzzy", answerId: "au" });
    expect(matchAnswer("germany", geo)).toEqual({ kind: "none" });
  });
});

describe("matchAnswer", () => {
  it("matches canonical, aliases and numeral variants exactly", () => {
    expect(matchAnswer("final fantasy 7", answers)).toEqual({ kind: "exact", answerId: "ff7" });
    expect(matchAnswer("FF7", answers)).toEqual({ kind: "exact", answerId: "ff7" });
    expect(matchAnswer("Final Fantasy 10", answers)).toEqual({ kind: "exact", answerId: "ff10" });
    expect(matchAnswer("pokemon red", answers)).toEqual({ kind: "exact", answerId: "pokemon-red" });
    expect(matchAnswer("ratchet and clank", answers)).toEqual({ kind: "exact", answerId: "rnc" });
    expect(matchAnswer("Witcher 3 Wild Hunt", answers)).toEqual({ kind: "exact", answerId: "witcher" });
    expect(matchAnswer("pacman", answers)).toEqual({ kind: "exact", answerId: "pacman" });
    expect(matchAnswer("Assassins Creed", answers)).toEqual({ kind: "exact", answerId: "assassins" });
    expect(matchAnswer("Final Fantasy 1", answers)).toEqual({ kind: "exact", answerId: "ff1" });
  });
  it("forgives one typo on 5–8 character answers", () => {
    expect(matchAnswer("Mewtow", answers)).toMatchObject({ kind: "fuzzy", answerId: "mewtwo" });
  });
  it("forgives two typos on 9+ character answers", () => {
    expect(matchAnswer("Knigths of teh Round", answers)).toMatchObject({ kind: "fuzzy", answerId: "kotr" });
  });
  it("never fuzzy-matches answers of 4 characters or fewer", () => {
    expect(matchAnswer("Mow", answers)).toEqual({ kind: "none" });
    expect(matchAnswer("Mewe", answers)).toEqual({ kind: "none" });
  });
  it("treats a fuzzy hit on multiple answers as ambiguous", () => {
    const r = matchAnswer("Halo 4", answers);
    expect(r.kind).toBe("ambiguous");
  });
  it("prefers an exact match over fuzzy neighbours", () => {
    expect(matchAnswer("Halo 2", answers)).toEqual({ kind: "exact", answerId: "halo2" });
    expect(matchAnswer("Mew", answers)).toEqual({ kind: "exact", answerId: "mew" });
  });
  it("rejects empty and junk input", () => {
    expect(matchAnswer("", answers)).toEqual({ kind: "none" });
    expect(matchAnswer("   !!! ", answers)).toEqual({ kind: "none" });
    expect(matchAnswer("Zelda", answers)).toEqual({ kind: "none" });
  });
  it("is not fooled by extra unrelated words", () => {
    expect(matchAnswer("Final Fantasy VII Remake Intergrade", answers)).toEqual({ kind: "none" });
  });
});

describe("sound-alike misspellings", () => {
  const answers = ["Philadelphia", "Bubble gum", "Chicken", "Tiger", "Mississippi", "Zucchini", "Cappuccino"].map((c, i) => ({ id: String(i), canonical: c, aliases: [] }));
  it.each([
    ["filadelfia", "Philadelphia"],
    ["bublegum", "Bubble gum"],
    ["chiken", "Chicken"],
    ["tyger", "Tiger"],
    ["misisipi", "Mississippi"],
    ["zukini", "Zucchini"],
    ["capucino", "Cappuccino"],
  ])("%s counts as %s", (typed, expected) => {
    const r = matchAnswer(typed, answers);
    expect(r.kind).toBe("fuzzy");
    expect(answers[Number((r as { answerId: string }).answerId)].canonical).toBe(expected);
  });
  it("still rejects unrelated words", () => {
    expect(matchAnswer("cheese", answers).kind).toBe("none");
  });
});
