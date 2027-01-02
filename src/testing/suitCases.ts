// The one case table of what a worn suit carries as in the armour mode (al-1, #2448): each case is one character who wears
// one suit, with the load word that gives. The app's reading runs it in src/modules/inventory/suitCarriesAs.test.ts; the
// real database in supabase/tests/fix-2448-suits-carry-as.test.ts (private.load_tier_words), so the copies can't part.
// Invented rules and numbers only (hard rule 2).
const MOVEMENT = [
  { armour: 'none', withoutTreasure: '100 ft', withTreasure: '70 ft' },
  { armour: 'light', withoutTreasure: '80 ft', withTreasure: '60 ft' },
  { armour: 'heavy', withoutTreasure: '50 ft', withTreasure: '30 ft' },
];
const TYPES = { quilted: 'light', mail: 'heavy', plate: 'heavy' };

export const SUIT_RULES = {
  /** The pack says which row its word "medium" is. */
  mapped: { mode: 'armour', armour: { movement: MOVEMENT, armourTypes: { ...TYPES, medium: 'light' } } },
  /** The pack's map leaves "medium" out. */
  unmapped: { mode: 'armour', armour: { movement: MOVEMENT, armourTypes: TYPES } },
} as const;

/** The ordinary suits a chosen base is picked from. */
export const SUIT_BASES = [
  { id: 'eel-mail', name: 'Eel mail', category: 'armour', slot: 'armour', armourType: 'mail', armour: { base: 4 } },
  { id: 'reed-coat', name: 'Reed coat', category: 'armour', slot: 'armour', armourType: 'quilted', armour: { base: 3, type: 'light' } },
  { id: 'fen-plate', name: 'Fen plate', category: 'armour', slot: 'armour', armourType: 'plate', armour: { base: 6, type: 'medium' } },
  // Its pack gave it another id in an update: a suit found before that still names the old one.
  { id: 'moss-plate', name: 'Moss plate', category: 'armour', slot: 'armour', armourType: 'plate', armour: { base: 6 }, replaces: ['bog-plate'] },
];

export interface SuitCase {
  what: string;
  rules: keyof typeof SUIT_RULES;
  /** The suit as its entry gives it, less its name. */
  suit: { armourType?: string; slot?: string; armour?: Record<string, unknown> };
  base?: string;
  identified?: boolean;
  word: string;
  /** What the load's breakdown says it carries as; nothing when the row is the one it is worn in. */
  says?: string;
}

const choose = { choose: SUIT_BASES.map((b) => b.id) };
const NONE = 'Move 100 ft';
const LIGHT = 'Move 80 ft';
const HEAVY = 'Move 50 ft';

export const SUIT_CASES: SuitCase[] = [
  { what: 'a plain suit with no category of its own', rules: 'mapped', suit: { armourType: 'mail', armour: { base: 4 } }, word: HEAVY },
  { what: 'a plain suit of a type the pack maps nowhere', rules: 'mapped', suit: { armourType: 'bark', armour: { base: 4 } }, word: NONE },
  { what: 'worn as mail, carries as light', rules: 'mapped', suit: { armourType: 'mail', armour: { type: 'light' } }, word: LIGHT, says: 'light' },
  { what: 'worn as quilted, carries as heavy', rules: 'mapped', suit: { armourType: 'quilted', armour: { type: 'heavy' } }, word: HEAVY, says: 'heavy' },
  { what: 'worn as quilted, carries as no armour', rules: 'mapped', suit: { armourType: 'quilted', armour: { type: 'none' } }, word: NONE, says: 'none' },
  { what: 'medium, with a row in the map', rules: 'mapped', suit: { armourType: 'plate', armour: { type: 'medium' } }, word: LIGHT, says: 'medium' },
  { what: 'medium, with no row in the map: as it is worn', rules: 'unmapped', suit: { armourType: 'plate', armour: { type: 'medium' } }, word: HEAVY },
  { what: 'a category that is no word of the format: as it is worn', rules: 'mapped', suit: { armourType: 'mail', armour: { type: 'feathery' } }, word: HEAVY },
  { what: 'a shield whose block names a category', rules: 'mapped', suit: { slot: 'shield', armour: { acBonus: 1, type: 'heavy' } }, word: NONE },
  { what: 'a cloak whose block names a category', rules: 'mapped', suit: { slot: 'worn', armour: { acBonus: 1, type: 'heavy' } }, word: NONE },
  { what: 'a chosen base: as the base picked', rules: 'mapped', suit: { armourType: 'chosen', armour: { baseArmour: choose } }, base: 'eel-mail', word: HEAVY },
  { what: 'a chosen base with a category: as the base carries', rules: 'mapped', suit: { armourType: 'chosen', armour: { baseArmour: choose } }, base: 'fen-plate', word: LIGHT, says: 'medium' },
  { what: 'a chosen base, and a category of its own', rules: 'mapped', suit: { armourType: 'chosen', armour: { type: 'light', baseArmour: choose } }, base: 'eel-mail', word: LIGHT, says: 'light' },
  { what: 'a chosen base, medium with no row in the map: as the base is worn', rules: 'unmapped', suit: { armourType: 'chosen', armour: { type: 'medium', baseArmour: choose } }, base: 'eel-mail', word: HEAVY },
  { what: 'a base not picked yet', rules: 'mapped', suit: { armourType: 'chosen', armour: { baseArmour: choose } }, word: NONE },
  { what: 'not identified: as it is worn', rules: 'mapped', suit: { armourType: 'mail', armour: { type: 'light' } }, identified: false, word: HEAVY },
  { what: 'a chosen base whose id its pack changed: as that base', rules: 'mapped', suit: { armourType: 'chosen', armour: { baseArmour: { choose: ['bog-plate'] } } }, base: 'bog-plate', word: HEAVY },
  { what: 'a chosen shield whose base names a category', rules: 'mapped', suit: { slot: 'shield', armourType: 'chosen', armour: { acBonus: 1, baseArmour: choose } }, base: 'fen-plate', word: NONE },
  { what: 'a chosen base with a category, and another of its own: its own', rules: 'mapped', suit: { armourType: 'chosen', armour: { type: 'none', baseArmour: choose } }, base: 'fen-plate', word: NONE, says: 'none' },
  { what: 'not identified, a chosen base and a category of its own: as the base', rules: 'mapped', suit: { armourType: 'chosen', armour: { type: 'light', baseArmour: choose } }, base: 'eel-mail', identified: false, word: HEAVY },
];
