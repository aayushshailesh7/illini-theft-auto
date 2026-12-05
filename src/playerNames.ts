/**
 * Rules for the names players choose, shared by the game (to say so before connecting) and the
 * server (which has the last word): no offensive names, and no two players with the same name.
 */

import { NAME_MOST_LENGTH } from "./netSync.ts";

/**
 * Words that are offensive wherever they appear in a name, even run together with other words
 * ("xXfuckXx") or spaced out ("f u c k"). Only words with no common innocent word containing
 * them belong here.
 */
const ANYWHERE = [
  "fuck",
  "shit",
  "cunt",
  "nigger",
  "nigga",
  "faggot",
  "retard",
  "whore",
  "slut",
  "bitch",
  "hitler",
  "nazi",
  "porn",
  "rapist",
  "asshole",
  "pussy",
  "penis",
  "vagina",
  "dildo",
  "molest",
  "tranny",
  "kkk",
];

/**
 * Words that are offensive only as a whole word: inside longer words they are usually innocent
 * ("grape", "Dickson", "spicy", "class").
 */
const WHOLE_WORD = [
  "ass",
  "dick",
  "cock",
  "cum",
  "fag",
  "rape",
  "spic",
  "chink",
  "kike",
  "tits",
  "twat",
  "wank",
  "piss",
  "jizz",
  "nig",
  "coon",
  "gook",
  "pedo",
];

/** Characters people put in place of letters to get round a filter. */
const LOOKALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "!": "i",
  "|": "i",
  "3": "e",
  "4": "a",
  "@": "a",
  "5": "s",
  $: "s",
  "7": "t",
  "8": "b",
  "9": "g",
};

/** A word as a pattern that also matches it with letters held down ("fuuuck"). */
function stretchable(word: string, isWhole: boolean): RegExp {
  const letters = [...word].map((letter) => `${letter}+`).join("");
  return new RegExp(isWhole ? `^${letters}$` : letters);
}

const ANYWHERE_PATTERNS = ANYWHERE.map((word) => stretchable(word, false));
const WHOLE_WORD_PATTERNS = WHOLE_WORD.map((word) => stretchable(word, true));

/** Lower case, accents taken off, lookalike characters read as the letters they stand for. */
function normalized(name: string): string {
  return [...name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()]
    .map((character) => LOOKALIKES[character] ?? character)
    .join("");
}

/** True if a name contains an offensive word, however it is disguised. */
export function isOffensiveName(name: string): boolean {
  const text = normalized(name);
  const lettersOnly = text.replace(/[^a-z]/g, "");
  if (ANYWHERE_PATTERNS.some((pattern) => pattern.test(lettersOnly))) {
    return true;
  }
  const words = text.split(/[^a-z]+/).filter((word) => word.length > 0);
  return words.some((word) => WHOLE_WORD_PATTERNS.some((pattern) => pattern.test(word)));
}

/**
 * The name to give a player: the one asked for if nobody has it, or else with the lowest number
 * that makes it unique ("Sam 2", "Sam 3"), cut short if need be to stay within the most letters.
 * Names count as the same whatever their capitals.
 */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((other) => other.toLowerCase()));
  if (!used.has(name.toLowerCase())) {
    return name;
  }
  for (let number = 2; ; number += 1) {
    const suffix = ` ${number}`;
    const base = [...name]
      .slice(0, NAME_MOST_LENGTH - suffix.length)
      .join("")
      .trimEnd();
    const candidate = `${base}${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
}
