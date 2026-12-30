// Which levels still owe the class's roll, by the character's level and its classes' own, and which spells such a roll may
// give (#2569): one table for the app's reader and the stand-in (src/modules/characters/earlierLevels.test.ts) and the real database (supabase/tests/earlier-rolls-2569.test.ts).
const warden = (level?: unknown) => ({ classRef: 'lantern-warden', xp: 0, ...(level === undefined ? {} : { level }) });
const walker = { classRef: 'reed-walker', xp: 0, level: 2 };

export const EARLIER_LEVEL_CASES: { what: string; level: number; classes: object[]; owed: number[] }[] = [
  { what: 'one class, both levels alike', level: 3, classes: [warden(3)], owed: [2, 3] },
  { what: 'one class, the GM lowered the character', level: 2, classes: [warden(5)], owed: [2] },
  { what: 'one class, the GM raised the character', level: 5, classes: [warden(3)], owed: [2, 3, 4, 5] },
  { what: 'one class with no level of its own', level: 3, classes: [warden()], owed: [2, 3] },
  { what: 'two classes, the first at its own level', level: 5, classes: [warden(3), walker], owed: [2, 3] },
  { what: 'two classes, the first with no level', level: 4, classes: [warden(), walker], owed: [2, 3, 4] },
  { what: 'two classes, the first with a part of a level', level: 5, classes: [warden(3.7), walker], owed: [2, 3] },
  { what: 'two classes, the first with a level that is no number', level: 4, classes: [warden('three'), walker], owed: [2, 3, 4] },
  { what: 'the first level', level: 1, classes: [warden(1)], owed: [] },
];

/** The spells of a campaign's pack, and what a roll for level 2 or 4 of a level 3 warden may put in the book; the
 *  stand-in and the real database are held to the same cases. `said`: the refusal, null for none. */
export const EARLIER_SPELLS = [
  { id: 'marsh-door', name: 'Marsh Door', replaces: ['fen-door'] },
  { id: 'quiet-oar', name: 'Quiet Oar', replaces: ['still-water'] },
  { id: 'low-lamp', name: 'Low Lamp', replaces: ['still-water'] },
];
const NOT_IN_RULES = "That spell isn't in your setting rules.";
export const EARLIER_SPELL_CASES: { what: string; level: number; spells: string[]; said: string | null }[] = [
  { what: 'a spell of the pack', level: 2, spells: ['marsh-door'], said: null },
  { what: 'an old id that one spell replaces', level: 2, spells: ['fen-door'], said: null },
  { what: 'an old id that two spells claim', level: 2, spells: ['still-water'], said: NOT_IN_RULES },
  { what: 'a spell the book has, in no pack', level: 2, spells: ['cold-wick'], said: null },
  { what: 'one known and one unknown', level: 2, spells: ['marsh-door', 'the-sky-itself'], said: NOT_IN_RULES },
  { what: 'a name every object has', level: 2, spells: ['constructor'], said: NOT_IN_RULES },
  { what: 'an unknown spell at a level that owes none: the spell is said first', level: 4, spells: ['the-sky-itself'], said: NOT_IN_RULES },
  { what: 'a known spell at a level that owes none', level: 4, spells: ['marsh-door'], said: 'No roll is left for that level.' },
];
