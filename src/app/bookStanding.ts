// Where the reader of a place's book stands, and what is refused there: the one place that says it (#2303; it stood in
// placeBookHere.tsx until #2385).

/** Where the reader of the book stands. */
export interface Standing {
  /** Reading a place the party isn't in. */
  ahead: boolean;
  /** An expedition is under way. */
  underWay: boolean;
  /** The party's move is shown and its answer is not in: nothing of the new place may be shown or changed yet (#2302). */
  coming?: boolean;
  /** The eyes work wherever the reader stands (a town's page, #2246). Left out: only where the party is, on an expedition. */
  eyesAnywhere?: boolean;
  /** A fight starts wherever the reader stands, with no expedition, also from a table that is open there (a town between
   *  expeditions, #2278). */
  fightsAnywhere?: boolean;
}

/** What a tap on the book asks for. */
export type BookDeed =
  /** Show something to the players. */
  | 'eye'
  /** The same of a line of the place's text: read ahead, the line waits for the party (#2388). */
  | 'line'
  /** Share a Knowledge section, on the Region sheet; its rules and switches are `region`. */
  | 'section'
  | 'region'
  /** Tell the players a request that the words link. */
  | 'tell'
  /** Start an encounter with who a box or a row names. */
  | 'fight'
  /** Open the treasure that stands here. */
  | 'hoard'
  /** Say who a rule caught. */
  | 'hit'
  /** Change a trap. */
  | 'trap'
  /** Use what a creature's or a person's sheet, or a table read ahead, hands out. */
  | 'use';

/** A refusal's pop-up: a short title, and why. */
export interface Refusal {
  title: string;
  why: string;
}

/**
 * The pop-up that a change to the place opens while reading ahead: a picture's eye, treasure, a fight, a trap (the
 * blocked action's pattern in 06). The eyes of the text's lines work there (#2388; bookRowEyes.tsx). The words are a ⚑
 * for Francis.
 */
export const NOT_HERE = { title: "The party isn't here", why: 'Do this once the party arrives.' } as const;
/** The same at a place of a town that is not in the campaign yet (#2246): its eyes work, and the first one opened makes it. */
export const NOT_THERE = { title: "The party isn't here", why: 'You can show what is here. Give and change it once the party arrives.' } as const;
/**
 * In town between expeditions (piece E, TC1; story 8): Move on and an eye stay tappable and open these pop-ups, which
 * write nothing (the database refuses a show while no expedition is under way). The words are a ⚑ for Francis.
 */
export const NOT_UNDER_WAY = { title: 'No expedition under way', why: 'The party is in town. Move on works on an expedition: open ⋯ and tap Start expedition.' } as const;
/** A tap at a place the party's move has shown before the database agreed (#2302): the strip's own words for a save under way. */
export const STILL_SAVING = { title: 'Still saving…', why: '' } as const;
export const NOT_SHOWN_YET = { title: 'Not shown yet', why: 'Players are shown things during an expedition: open ⋯ and tap Start expedition.' } as const;

/** What is refused between expeditions, and the words that say so. Treasure still opens, and a sheet's buttons work. */
const BETWEEN: Partial<Record<BookDeed, Refusal>> = {
  eye: NOT_SHOWN_YET,
  line: NOT_SHOWN_YET,
  section: NOT_SHOWN_YET,
  fight: { title: NOT_UNDER_WAY.title, why: 'Encounters start during an expedition: open ⋯ and tap Start expedition.' },
  hit: { title: NOT_UNDER_WAY.title, why: 'A place’s rules catch people during an expedition: open ⋯ and tap Start expedition.' },
  trap: { title: NOT_UNDER_WAY.title, why: 'A trap changes during an expedition: open ⋯ and tap Start expedition.' },
};

/** Why `deed` does nothing where the reader stands; null when it works. */
export function refusedAt({ ahead, underWay, coming = false, eyesAnywhere = false, fightsAnywhere = false }: Standing, deed: BookDeed): Refusal | null {
  if (coming) return STILL_SAVING;
  if (((deed === 'eye' || deed === 'line') && eyesAnywhere) || (deed === 'fight' && fightsAnywhere)) return null;
  if (deed === 'line' && ahead) return null;
  const between = underWay ? null : (BETWEEN[deed] ?? null);
  // The database refuses a share between expeditions wherever the section belongs, so that is what is said first.
  const away = eyesAnywhere ? NOT_THERE : NOT_HERE;
  if (deed === 'section') return between ?? (ahead ? away : null);
  return ahead ? away : between;
}

/** What a sheet's buttons and its picture's eye say in place of acting. Null: they work. */
export interface SheetHeld {
  /** Reading ahead: the buttons say that the party isn't here. */
  held: ((button: Element | null) => void) | null;
  /**
   * The closed eye's own: as `held`, and between expeditions, when nothing new is shown to players (town-rest, story 50).
   * A picture they still see has its eye open, and its tap hides it.
   */
  eyeHeld: ((button: Element | null) => void) | null;
}

/** The same, where the reader stands; null: they work. */
export function sheetHeld(standing: Standing, explain: (title: string, why: string, button?: Element | null) => void): SheetHeld {
  const heldFor = (deed: BookDeed) => {
    const no = refusedAt(standing, deed);
    return no && ((from: Element | null) => explain(no.title, no.why, from));
  };
  return { held: heldFor('use'), eyeHeld: heldFor('eye') };
}
