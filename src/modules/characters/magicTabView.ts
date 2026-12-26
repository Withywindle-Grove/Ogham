// The Magic tab's page as data (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7, approved 2026-12-24):
// the row of tiles by character, and every prepared spell as one list. Pure, beside magicView.ts's `magicTabLevels`,
// which it composes with the other built readers (`slotsOf`, `patronOf`, `booksOf`, `nextReady`) and
// never repeats. No words: the screens hold them.
import type { Filled } from '../library/fills.ts';
import type { RuleText } from '../library/ruleText.ts';
import { forClass, ruleTextFor } from './firstSpells.ts';
import { nextReady } from './magicState.ts';
import { countSpells, magicTabLevels, type MagicTabRow, type SpellCount, type TabCantrips } from './magicView.ts';
import { patronOf, type Patron, type PatronEntry } from './patrons.ts';
import type { PatronStanding } from './patronStanding.ts';
import { slotsOf, type CharacterPlay } from './playState.ts';
import { booksOf } from './spellBook.ts';

/** The kind of caster the head's chip names: only from the class's own `spellcasting.castingType` (mt-2). */
export type CastingKind = 'arcane' | 'divine';
/** How spells come back (07 `spellcasting.recover`). */
export type RecoverKind = 'rest' | 'restAndStudy' | 'prayer';
/** When a reversible spell's way is chosen (07 `spellcasting.reverseAt`, default `cast`; G-250 no longer lists it). */
export type ReverseAt = 'cast' | 'memorise';

/** A row's marks (mt-23): an ember a casting left, a cold ring a casting spent. */
export interface Embers {
  left: number;
  spent: number;
}

/** One row of the list: the built row, with its embers, its other way and why it can't be cast. */
export interface MagicTabViewRow extends MagicTabRow {
  /** The row's embers, one casting's too (104-A1); null for an always-ready spell with no uses a day. */
  embers: Embers | null;
  /** An always-ready group's spell (mg-2, mg-10): it never leaves the memory. */
  always: boolean;
  /**
   * A reversible spell's other way (the line under its name, "⇄ or Open wounds"): the pack's reversed name ('' when it
   * writes none) and when the way is chosen. Null for a spell that isn't reversible, or whose pack is gone.
   */
  reverse: { name: string; at: ReverseAt } | null;
  /**
   * Why the row is grey: `withheld`, its level is one the patron's disfavour cuts to none; `spent`, no casting is left.
   * Withheld comes first: a night's rest would not bring that spell back.
   */
  blocked: 'withheld' | 'spent' | null;
}

/** What turns the rest's tile red (mgt-33, mgt-45): a displeased patron, or a book that is lost or destroyed. */
export type RestTrouble = 'displeased' | 'lost' | 'destroyed';

/**
 * The tiles in reading order, after the portrait (mgt-42 to mgt-50). `prepare` is not on page 104: it stands under the
 * row as it was built, for a class with no casting kind (#2145 draws its tile).
 */
export type MagicTabTile =
  /** Memorise or Pray, only for a caster with spell slots and a casting kind. */
  | { kind: 'rest'; button: 'memorise' | 'pray'; trouble: RestTrouble | null }
  /** An arcane caster's books. */
  | { kind: 'books'; trouble: 'lost' | 'destroyed' | null }
  /** A divine caster's patron (only with one in play); `favoured` null while the standing is not read, or unreadable. */
  | { kind: 'patron'; patron: Patron; favoured: boolean | null }
  /** An arcane caster's activities (MGT11), and those of a class with its own kind of magic, where a pack gives it one (#1998). */
  | { kind: 'arcana' }
  /** The turning, the divine powers and a divine caster's activities (MGT11). */
  | { kind: 'divinity' }
  | { kind: 'spellcasting' }
  /** Next rest for a class with no casting kind: what it brings back, counted, and whether that is today's set. */
  | { kind: 'prepare'; comes: SpellCount[]; sameAsToday: boolean; button: 'memorise' | 'pray' };

export interface MagicTabView {
  kind: CastingKind | null;
  tiles: MagicTabTile[];
  /** Every prepared spell, by level, then in the order prepared (mgt-44). */
  rows: MagicTabViewRow[];
}

export interface MagicTabViewInput {
  /** The class's data (its `spellcasting`), or null. */
  klass: Record<string, unknown> | null;
  /** The character's filled figures (`slotsOf` reads its spell slots). */
  filled: Filled;
  play: Pick<CharacterPlay, 'prepared' | 'spellsCast' | 'chosen'>;
  packSpells?: ReadonlySet<string>;
  cantrips?: TabCantrips | null;
  /** The character's stored books, or its one old list (`booksOf` reads either). */
  spellBook: unknown;
  /** The character's creation record and the setting's patrons (`patronOf` reads them). */
  creation: unknown;
  patrons: readonly PatronEntry[];
  /** The patron's standing: null or left out while it is not read, or unreadable. */
  standing?: Pick<PatronStanding, 'favoured' | 'spellsADay'> | null | undefined;
  /** A spell's pack data by id, or null when its pack is gone. */
  spellData: (spell: string) => Record<string, unknown> | null;
  /** The class's and list's ids, for a spell field that differs by class (`forClass`). */
  classKeys: readonly string[];
  /** Whether the character turns at its level (RC-2's reader): Divinity is there then, whatever its casting kind. */
  turns: boolean;
  /** Whether the packs give the class a downtime activity (`listedActivities`). */
  activities: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const RECOVER: readonly RecoverKind[] = ['rest', 'restAndStudy', 'prayer'];

/** The class's casting kind (mt-2): only its own `spellcasting.castingType`, arcane or divine; else null. */
export function castingKindOf(klass: Record<string, unknown> | null | undefined): CastingKind | null {
  const own = castingWordOf(klass);
  return own === 'arcane' || own === 'divine' ? own : null;
}

/** The class's own word for its magic (07 `spellcasting.castingType`, a pack's own word too, ZS-T5); '' without one. */
export const castingWordOf = (klass: Record<string, unknown> | null | undefined): string => (isRecord(klass?.spellcasting) ? text(klass.spellcasting.castingType) : '');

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

/** The spell levels that the patron's disfavour cuts to none; the pinned spells read it too (#1005). */
export const withheldLevels = (standing: MagicTabViewInput['standing']): ReadonlySet<number> =>
  new Set(standing && !standing.favoured ? standing.spellsADay.filter((c) => c.count === 0).map((c) => c.level) : []);

/**
 * The whole page as data (MGT6): the casting kind, the tiles by character (the table in the rulings, mgt-42 to mgt-50)
 * and the one list of prepared spells. No words: the screens hold them.
 */
export function magicTabView(input: MagicTabViewInput): MagicTabView {
  const kind = castingKindOf(input.klass);
  const reverseAt = reverseAtOf(input.klass);
  const slots = slotsOf(input.filled);
  const caster = isRecord(input.klass?.spellcasting) && slots.some((n) => n > 0);
  const standing = input.standing ?? null;
  const withheld = withheldLevels(standing);

  const rows = magicTabLevels(input.play, slots, input.packSpells, input.cantrips).flatMap((l) =>
    l.rows.map((r): MagicTabViewRow => {
      const always = l.group === 'always';
      return {
        ...r,
        always,
        embers: always && r.usesPerDay === undefined ? null : { left: r.left, spent: r.cast },
        reverse: r.power ? null : spellReverse(input.spellData(r.spell), input.classKeys, reverseAt),
        blocked: !r.power && withheld.has(r.level) ? 'withheld' : r.offersCast ? null : 'spent',
      };
    }),
  );

  // A turner with no spells (RC-2), or a class with powers alone (104-A8), has no tile of a caster's own.
  const own = caster || rows.some((r) => !r.power);
  // The activities of a class of powers, or of its own kind of magic, stand in Arcana; a divine one's in Divinity.
  const powers = rows.some((r) => r.power);
  const patron = own && kind === 'divine' ? patronOf(input.creation, input.patrons) : null;
  const button = restSheetOf(input.klass);
  const states = booksOf(input.spellBook).map((book) => book.state);
  const book = kind !== 'arcane' ? null : states.includes('lost') ? 'lost' : states.includes('destroyed') ? 'destroyed' : null;

  const tiles: MagicTabTile[] = [];
  if (caster && kind) tiles.push({ kind: 'rest', button, trouble: book ?? (patron && standing?.favoured === false ? 'displeased' : null) });
  if (own && kind === 'arcane') tiles.push({ kind: 'books', trouble: book });
  if (patron) tiles.push({ kind: 'patron', patron, favoured: standing ? standing.favoured : null });
  if ((kind === 'arcane' && (own || (powers && input.activities))) || (kind === null && input.activities && !input.turns)) tiles.push({ kind: 'arcana' });
  if (input.turns || (kind === 'divine' && (own || (powers && input.activities)))) tiles.push({ kind: 'divinity' });
  tiles.push({ kind: 'spellcasting' });
  if (caster && !kind) tiles.push({ kind: 'prepare', comes: countSpells(nextReady(input.play)), sameAsToday: input.play.chosen === null, button });

  return { kind, tiles, rows };
}
