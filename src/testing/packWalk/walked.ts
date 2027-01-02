// What a pack walk sees of a character (`npm run pack:walk`, #2867): what the screens asked, and what then stands on the
// character. Words in here are compared with the pack's in memory, never printed.

/** A step of creation as the walk left it. */
export interface StepMade {
  title: string;
  picked: string[];
  /** It could only be put off. */
  putOff: boolean;
}

/** A level taken. */
export interface Taken {
  level: number;
  /** The name of each choice the page listed. */
  asked: string[];
  /** What was picked for each, in the same order. */
  picked: string[][];
}

/** The character as its player reads it. */
export interface Seen {
  level: number;
  classId: string;
  raceId: string | null;
  /** Everything that stands on the character, in one text: names and ids. */
  words: string;
  attack: string;
  hitDice: string;
  saves: Record<string, string>;
  slots: number[];
  coins: Record<string, number>;
  creation: unknown;
  book: string[];
  scores: Record<string, number>;
  languages: number;
  weaponSkills: unknown;
  expertise: unknown;
  /** The ids of what To finish lists. */
  toFinish: string[];
}
