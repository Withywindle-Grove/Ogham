// The Magic tab's whole view as data (loop 9a, RC-1 #979; specs/magic-tab-read-and-cast.md, The readers; page 84,
// 84-A1 and 84-B1). Pure, beside magicView.ts's `magicTabLevels`, which it composes with the other built readers
// (`slotsOf`, `livePins`, `patronOf`, `spellsKnown`, `nextReady`, the saves) and never repeats. No words: the screens
// hold them. The turning tile's data comes from the turning reader (RC-2), passed in as it is.
import type { Filled } from '../library/fills.ts';
import type { RuleText } from '../library/ruleText.ts';
import { forClass, ruleTextFor } from './firstSpells.ts';
import { nextReady } from './magicState.ts';
import { countSpells, magicTabLevels, type MagicTabLevel, type MagicTabRow, type SpellCount, type TabCantrips } from './magicView.ts';
import type { Save } from './play.ts';
import { patronOf, type Patron, type PatronEntry } from './patrons.ts';
import { livePins, slotsOf, type CharacterPlay } from './playState.ts';
import { spellsKnown } from './spellBook.ts';

/** The kind of caster the head's chip names: only from the class's own `spellcasting.castingType` (mt-2). */
export type CastingKind = 'arcane' | 'divine';
/** How spells come back (07 `spellcasting.recover`). */
export type RecoverKind = 'rest' | 'restAndStudy' | 'prayer';
/** When a reversible spell's way is chosen (07 `spellcasting.reverseAt`, default `cast`; G-250 no longer lists it). */
export type ReverseAt = 'cast' | 'memorise';

/** A row's or a level's marks (mt-23): an ember a casting left, a cold ring a casting spent. */
export interface Embers {
  left: number;
  spent: number;
}

/** One row of the rebuilt tab: the built row, with its pin, its embers and its other way. */
export interface MagicTabViewRow extends MagicTabRow {
  /** A spell pin, live (`livePins`), holds this spell (the row's star is filled, mt-38 finding 5). */
  pinned: boolean;
  /** The row's embers, as `dots` counts them: null where `dots` is empty (a spell ready once: no marks, mt-4). */
  embers: Embers | null;
  /**
   * A reversible spell's other way (the line under its name, "⇄ or Open wounds"): the pack's reversed name ('' when it
   * writes none) and when the way is chosen. Null for a spell that isn't reversible, or whose pack is gone.
   */
  reverse: { name: string; at: ReverseAt } | null;
}

export interface MagicTabViewLevel extends Omit<MagicTabLevel, 'rows'> {
  rows: MagicTabViewRow[];
}

/**
 * The bento's tiles, in reading order (84-R1, 84-R2, `magic-bento-18-dec`): In memory today, Spell save, Next rest, Spell
 * book or Serves, Running now, Turn the undead. The grid places Spell save and Next rest in the right column (MagicTab.css).
 * `Turn` is the turning reader's data (RC-2), passed through as given; the tile is there only when the caller gives it.
 */
export type MagicTabTile<Turn = never> =
  /** Each level's castings left and spent, every ready spell together; levels with none are left out. */
  | { kind: 'inMemory'; levels: ({ level: number } & Embers)[] }
  /**
   * What the next rest brings back (counted), whether that is today's set (`sameAsToday`, nothing new chosen), the
   * kind of recovery (null where the pack writes none, or a word the app doesn't know) and the button's word.
   */
  | { kind: 'nextRest'; comes: SpellCount[]; sameAsToday: boolean; recover: RecoverKind | null; button: 'memorise' | 'pray' }
  /** An arcane caster's book: how many spells it holds. */
  | { kind: 'spellBook'; count: number }
  /** A divine caster's patron (only with one). */
  | { kind: 'serves'; patron: Patron }
  /** The save against spells (84-R1; only where a save says so). */
  | { kind: 'spellSave'; save: Save }
  /** Running now (B1): what runs is the light's state, which the screen reads; the tile holds its place. */
  | { kind: 'runningNow' }
  | { kind: 'turnUndead'; turning: Turn };

export interface MagicTabView<Turn = never> {
  head: { kind: CastingKind | null };
  reverseAt: ReverseAt;
  tiles: MagicTabTile<Turn>[];
  levels: MagicTabViewLevel[];
}

export interface MagicTabViewInput<Turn = never> {
  /** The class's data (its `spellcasting`), or null. */
  klass: Record<string, unknown> | null;
  /** The character's filled figures (`slotsOf` reads its spell slots). */
  filled: Filled;
  play: Pick<CharacterPlay, 'prepared' | 'spellsCast' | 'chosen' | 'pins'>;
  packSpells?: ReadonlySet<string>;
  cantrips?: TabCantrips | null;
  /** The character's stored spell book (`spellsKnown` reads it). */
  spellBook: unknown;
  /** The character's creation record and the setting's patrons (`patronOf` reads them). */
  creation: unknown;
  patrons: readonly PatronEntry[];
  /** The character's saves (`savesOf`). */
  saves: readonly Save[];
  /** A spell's pack data by id, or null when its pack is gone. */
  spellData: (spell: string) => Record<string, unknown> | null;
  /** The class's and list's ids, for a spell field that differs by class (`forClass`). */
  classKeys: readonly string[];
  /** The turning tile's data (RC-2's reader), when the character turns at its level. */
  turning?: Turn | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const RECOVER: readonly RecoverKind[] = ['rest', 'restAndStudy', 'prayer'];

/**
 * The save against spells, among the built saves: the first whose key, name or short word holds the word "spell" or
 * "spells". The pack format marks no save as the one against spells (a ⚑ in RC-1's status), so this reads the pack's
 * own words and never guesses past them: null where none says so.
 */
export function spellSaveOf(saves: readonly Save[]): Save | null {
  const says = (s: string) => /\bspells?\b/i.test(s);
  return saves.find((s) => says(s.key) || says(s.name) || says(s.short)) ?? null;
}

/** The class's casting kind (mt-2): only its own `spellcasting.castingType`, arcane or divine; else null. */
export function castingKindOf(klass: Record<string, unknown> | null | undefined): CastingKind | null {
  const casting = isRecord(klass?.spellcasting) ? klass.spellcasting : {};
  const own = text(casting.castingType);
  return own === 'arcane' || own === 'divine' ? own : null;
}

/** How the class's spells come back (07 `spellcasting.recover`): null where the pack writes none, or a word the app doesn't know. */
export function recoverOf(klass: Record<string, unknown> | null | undefined): RecoverKind | null {
  const casting = isRecord(klass?.spellcasting) ? klass.spellcasting : {};
  return RECOVER.find((r) => r === casting.recover) ?? null;
}

/**
 * How many minutes the class needs after the night's sleep to make its spells ready (07 `spellcasting.recoverMinutes`,
 * G-318; SB26 of spec scene-build): null where the pack writes none, or anything but a whole number of 1 or more.
 */
export function recoverMinutesOf(klass: Record<string, unknown> | null | undefined): number | null {
  const minutes = isRecord(klass?.spellcasting) ? klass.spellcasting.recoverMinutes : null;
  return typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= 1 ? minutes : null;
}

/** The sheet Next rest opens (mt-5): Pray for a divine caster, or, with no kind, a pack whose spells come back by prayer; else Memorise. */
export function restSheetOf(klass: Record<string, unknown> | null | undefined): 'memorise' | 'pray' {
  const kind = castingKindOf(klass);
  return kind === 'divine' || (kind === null && recoverOf(klass) === 'prayer') ? 'pray' : 'memorise';
}

/** When the class chooses a reversible spell's way (07 `spellcasting.reverseAt`): `cast` unless it says `memorise`. */
export function reverseAtOf(klass: Record<string, unknown> | null | undefined): ReverseAt {
  const casting = isRecord(klass?.spellcasting) ? klass.spellcasting : {};
  return casting.reverseAt === 'memorise' ? 'memorise' : 'cast';
}

/**
 * A spell's other way, as a row shows it: the pack's reversed name ('' when it writes none) and when the way is chosen.
 * Null for a spell that isn't reversible for these class keys, or whose pack data is gone.
 */
export function spellReverse(data: Record<string, unknown> | null, classKeys: readonly string[], at: ReverseAt): MagicTabViewRow['reverse'] {
  if (!data || forClass(data.reversible, classKeys) !== true) return null;
  return { name: reversedForm(data, classKeys).name, at };
}

/**
 * A reversible spell's reversed form as the pack writes it (07, a5-7): `reversed: { name, range?, duration?, text? }`,
 * its own figures and words (#1293) for this class or list, `reversedName` read as `reversed.name`. Each '' where the
 * pack writes none, and `text` null.
 */
export function reversedForm(data: Record<string, unknown>, classKeys: readonly string[]): { name: string; range: string; duration: unknown; text: RuleText | null } {
  const own = forClass(data.reversed, classKeys);
  const reversed = isRecord(own) ? own : {};
  return {
    name: text(forClass(data.reversedName, classKeys)) || text(forClass(reversed.name, classKeys)),
    range: text(forClass(reversed.range, classKeys)),
    duration: forClass(reversed.duration, classKeys) ?? '',
    text: ruleTextFor(reversed.text, classKeys),
  };
}

const embersOf = (dots: readonly boolean[]): Embers | null => (dots.length === 0 ? null : { left: dots.filter((d) => !d).length, spent: dots.filter((d) => d).length });

/**
 * The whole Magic tab as data (RC-1; page 84): the head's casting kind, the bento's tiles in order, and the levels of
 * rows. Composes the built readers (`magicTabLevels`, `slotsOf`, `livePins`, `patronOf`, `spellsKnown`, `nextReady`,
 * the saves) and works out nothing they already do. No words: the screens hold them.
 */
export function magicTabView<Turn = never>(input: MagicTabViewInput<Turn>): MagicTabView<Turn> {
  const kind = castingKindOf(input.klass);
  const reverseAt = reverseAtOf(input.klass);
  const recover = recoverOf(input.klass);

  const built = magicTabLevels(input.play, slotsOf(input.filled), input.packSpells, input.cantrips);
  const ready = built.flatMap((l) => l.rows);
  const book = spellsKnown(input.spellBook);
  const live = livePins(input.play.pins, { spell: (key) => book.includes(key) || ready.some((r) => r.spell === key), trait: () => false });
  const reverseOf = (spell: string) => spellReverse(input.spellData(spell), input.classKeys, reverseAt);
  const levels: MagicTabViewLevel[] = built.map((l) => ({
    ...l,
    rows: l.rows.map((r) => ({ ...r, pinned: live.some((p) => p.kind === 'spell' && p.key === r.spell), embers: embersOf(r.dots), reverse: reverseOf(r.spell) })),
  }));

  // In memory today (mt-15): every casting that runs out, a spell ready once too; an always-ready glimmer without uses
  // a day is never spent, so it is left out (user story 13).
  const inMemory = built
    .map((l) => {
      const counted = l.rows.filter((r) => !(l.group === 'always' && r.usesPerDay === undefined));
      return { level: l.level, left: counted.reduce((n, r) => n + r.left, 0), spent: counted.reduce((n, r) => n + r.cast, 0) };
    })
    .filter((l) => l.left + l.spent > 0);

  const tiles: MagicTabTile<Turn>[] = [{ kind: 'inMemory', levels: inMemory }];
  const save = spellSaveOf(input.saves);
  if (save) tiles.push({ kind: 'spellSave', save });
  // The button's word follows the kind; with none, the pack's own `recover` (prayer: Pray…), else Memorise….
  const button = restSheetOf(input.klass);
  tiles.push({ kind: 'nextRest', comes: countSpells(nextReady(input.play)), sameAsToday: input.play.chosen === null, recover, button });
  const patron = kind === 'divine' ? patronOf(input.creation, input.patrons) : null;
  if (kind === 'arcane') tiles.push({ kind: 'spellBook', count: book.length });
  else if (patron) tiles.push({ kind: 'serves', patron });
  tiles.push({ kind: 'runningNow' });
  if (input.turning !== undefined && input.turning !== null) tiles.push({ kind: 'turnUndead', turning: input.turning });

  return { head: { kind }, reverseAt, tiles, levels };
}
