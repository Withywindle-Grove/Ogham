// The rows of a place's book text (PF1 of spec pack-format-for-the-scene, G-304; srp-1 to srp-4): the one reader of
// the marks a pack puts on a place's `gm.text` blocks (07 §2, "Marks in a place's book text"). A block's `id` makes it
// a row the GM can show, with its own eye; `aloud: true` marks the read-aloud words; `tap` says what one tap on the
// box does (start a fight, open a person, an item, a rule of the place, or a hoard). The words are the shared rule
// text reader's (library/ruleText.ts), which reads past the marks, so every other reader prints the same words with
// and without them. Pure: the pack checker (scripts/pack-book-marks.mjs) notes the marks this reader does not read.
// A place entry is the GM's, so nothing here reaches a player (hard rule 5): what the GM shows is the Scene build's.
import { bookPictureAt, type BookPicture } from '../library/packArt.ts';
import { readRuleText, type RuleBlock } from '../library/ruleText.ts';
import { ofKindByRef } from '../library/stack.ts';
import { statNamesOf, type StatNames } from '../library/statLineWords.ts';
import { creaturesNamed, MARK_ID, type CreaturesMet } from './placeCreatures.ts';
import { readPlaceRules, type PlaceRule } from './placeRules.ts';

/** What a `tap` may do, one key each (PF1). */
export const TAP_KINDS = ['fight', 'npc', 'item', 'rule', 'hoard'] as const;
export type TapKind = (typeof TAP_KINDS)[number];

/** A row's id: lower-case letters, digits and dashes, unique in its place, kept across the pack's versions (PF1). */
export const ROW_ID = MARK_ID;

/** The marks a block may carry, beside its marker (PF1). */
export const MARK_KEYS = ['id', 'aloud', 'tap'] as const;

/** The blocks that may be a row: any block but a source line or a stat line (PF1). */
const NO_ROW: readonly RuleBlock['kind'][] = ['source', 'statLine'];
/** Whether a row shows by one eye, whole: a table shows a row at a time, each by its own (#1657). */
export const showsWhole = (block: RuleBlock): boolean => block.kind !== 'table' && block.kind !== 'tableRef';

/** The blocks `aloud` is read on (PF1). */
export const ALOUD_ON: readonly RuleBlock['kind'][] = ['p', 'box'];

/** What a `tap` may do on each block it is read on (PF1); a list opens its treasure or its item, and no more (#2382). */
const TAPS_ON: Partial<Record<RuleBlock['kind'], readonly TapKind[]>> = { box: TAP_KINDS, lead: TAP_KINDS, p: TAP_KINDS, list: ['item', 'hoard'] };
/** The kinds of `tap` a block takes: none where a `tap` is not read. */
export const tapsOn = (block: RuleBlock['kind']): readonly TapKind[] => TAPS_ON[block] ?? [];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWords = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** A `tap` as written: its one known key and value, or why it can't be read. */
export type TapRead = { ok: true; kind: TapKind; value: unknown } | { ok: false; why: 'no key' | 'two keys' | 'unknown key'; keys: string[] };

/** Whether a person's entry is a group: a gang, a guild, a society (`group: true`, #2242). */
export const isGroup = (person: unknown): boolean => isObject(person) && person.group === true;

/** Reads a block's `tap`: exactly one key, one of `kinds`, those its block takes (PF1). */
export function readTap(tap: unknown, kinds: readonly TapKind[] = TAP_KINDS): TapRead {
  const keys = isObject(tap) ? Object.keys(tap) : [];
  if (keys.length === 0) return { ok: false, why: 'no key', keys };
  if (keys.length > 1) return { ok: false, why: 'two keys', keys };
  const key = keys[0]!;
  if (!(kinds as readonly string[]).includes(key)) return { ok: false, why: 'unknown key', keys };
  return { ok: true, kind: key as TapKind, value: (tap as Record<string, unknown>)[key] };
}

/**
 * Whether a `tap` as written marks a danger box: it has the key `fight`, whatever the fight holds and whatever stands
 * beside it. Such a block is never a row (hard rule 5), even when the tap can't be read or starts no fight.
 */
export const isDangerTap = (tap: unknown): boolean => isObject(tap) && 'fight' in tap;

/** The ids a `fight` names, in order, a stat block's or a group's of the place (#2096): a list (one id alone is read as a list of one). */
export const fightIds = (value: unknown): string[] => (typeof value === 'string' ? [value] : list(value)).filter(isWords).map((id) => id.trim());

/** Who a danger box meets: a creature with its count and hit points at the place, and its entry (null: no pack has it). */
export type BookFoe<E> = CreaturesMet & { entry: E | null };

/** What a tap opens, resolved against the pack's entries; `entry`, `rule` or `found` say when it names nothing. */
export type BookTap<E> =
  | { kind: 'fight'; foes: BookFoe<E>[] }
  | { kind: 'npc' | 'item'; id: string; entry: E | null }
  | { kind: 'rule'; id: string; rule: PlaceRule | null }
  | { kind: 'hoard'; name: string; found: boolean };

/** One block of a place's book text, in the book's order, with its marks. */
export interface BookRow<E> {
  /** The block's words, as the shared rule text reader reads them. */
  block: RuleBlock;
  /** The row's id: the GM may show it to the players. Null: never shown. */
  id: string | null;
  /** The read-aloud text (a `p` or a `box`). */
  aloud: boolean;
  /** What one tap does; null when the block has none, or it can't be read. */
  tap: BookTap<E> | null;
  /** A player's row, which has no tap to tell it: the title is a person's, an item's or a creature's name (#2081). */
  named?: true;
  /** A box about a group: a gang, a guild, a society (`group`, #2242); the person of its tap may carry the mark. */
  group?: true;
  /** What the stat block of each stat line in the box calls its figures, by the id the line names; none without one. */
  statNames?: ReadonlyMap<string, StatNames>;
}

/** A picture of a place's book text (#2046), and the part of the text it stands in. */
export interface BookRowPicture {
  /** The image's id: its eye's name, and its file's in the pack. */
  id: string;
  /** Null: the import kept none, so there is nothing to draw. */
  kept: BookPicture | null;
  /** 0: before the first heading; else under that heading, counted from 1. */
  heading: number;
}

type Entry = { kind: string; packEntryId: string; data?: unknown };

/** The entry of `kind` an id names (an old id after a rename too), or null. */
const named = <E extends Entry>(entries: readonly E[], kind: string, id: string): E | null =>
  ofKindByRef(
    entries.filter((e) => e.kind === kind),
    kind,
    id,
  ) ?? null;

/** The names of the stat blocks that a box's stat lines name, where a pack has them. */
const statNamesIn = <E extends Entry>(block: RuleBlock, entries: readonly E[]): Map<string, StatNames> =>
  new Map(
    (block.kind === 'box' ? block.blocks : []).flatMap((line) => {
      const id = line.kind === 'statLine' ? line.statBlockId : null;
      const entry = id === null ? null : named(entries, 'statBlock', id);
      return id !== null && entry ? [[id, statNamesOf(entry)] as const] : [];
    }),
  );

/** Whether a treasure line of the place names this hoard (a hoard is the lines sharing its name, 07 §2). */
const hasHoard = (place: Record<string, unknown>, name: string): boolean => list(place.treasure).some((t) => isObject(t) && isWords(t.hoard) && t.hoard.trim() === name);

function resolveTap<E extends Entry>(read: TapRead, place: Record<string, unknown>, entries: readonly E[], own: string | null): BookTap<E> | null {
  if (!read.ok) return null;
  switch (read.kind) {
    case 'fight': {
      const foes = creaturesNamed(place.contents, fightIds(read.value), own).map((met) => ({ ...met, entry: named(entries, 'statBlock', met.statBlockId) }));
      return foes.length > 0 ? { kind: 'fight', foes } : null;
    }
    case 'npc':
    case 'item':
      return isWords(read.value) ? { kind: read.kind, id: read.value.trim(), entry: named(entries, read.kind, read.value.trim()) } : null;
    case 'rule': {
      if (!isWords(read.value)) return null;
      const id = read.value.trim();
      return { kind: 'rule', id, rule: readPlaceRules(place).find((r) => r.id === id) ?? null };
    }
    case 'hoard':
      return isWords(read.value) ? { kind: 'hoard', name: read.value.trim(), found: hasHoard(place, read.value.trim()) } : null;
  }
}

/** The shared reader's one block of a block as written; null when it leaves it out. */
function blockOf(raw: unknown): RuleBlock | null {
  const read = readRuleText({ blocks: [raw] }).value;
  return (read !== null && typeof read !== 'string' ? read.blocks[0] : undefined) ?? null;
}

/** The pictures of a place's book text, in the book's order (sfm-1, #2043); `bookRowsOf` reads the words beside them. */
export function bookPicturesOf(place: Record<string, unknown>): BookRowPicture[] {
  const text = isObject(place.gm) ? place.gm.text : null;
  let heading = 0;
  return (isObject(text) ? list(text.blocks) : []).flatMap((raw) => {
    if (blockOf(raw)?.kind === 'h') heading++;
    const picture = bookPictureAt(place, raw);
    return picture ? [{ ...picture, heading }] : [];
  });
}

/**
 * A place's book text as rows (PF1): its `gm.text` blocks in order, each with its id (or none), whether it is read
 * aloud, and its tap resolved against `entries` (the pack's library entries: stat blocks, people, items) and the
 * place's own rules and hoards. A block the rule text reader leaves out is left out here too. A mark where it is not
 * read gives nothing: an id on a source, a stat line or a danger box (a `tap` with the key `fight`, as written), an id that is not lower case or that an earlier
 * block has, `aloud` off a `p` or a `box`, a `tap` its block does not take (`tapsOn`). Marks are read on the text's own blocks, never
 * inside a box. A plain-string `gm.text` is one paragraph with no row. When the text has no `source` block and
 * the place has a `source`, its source line comes last (srp-11). No book text: no rows. `own`: the id other packs name the
 * place's pack by, for a fight's count (`creaturesOf`).
 */
export function bookRowsOf<E extends Entry>(place: Record<string, unknown>, entries: readonly E[], own: string | null = null): BookRow<E>[] {
  const gm = isObject(place.gm) ? place.gm : {};
  const text = gm.text;
  const rows: BookRow<E>[] = [];
  if (isWords(text)) rows.push({ block: { kind: 'p', text: text.trim() }, id: null, aloud: false, tap: null });
  else if (isObject(text) && Array.isArray(text.blocks)) {
    const seen = new Set<string>();
    for (const raw of text.blocks) {
      const block = blockOf(raw);
      if (!block || !isObject(raw)) continue;
      const tap = raw.tap !== undefined ? resolveTap(readTap(raw.tap, tapsOn(block.kind)), place, entries, own) : null;
      const rawId = isWords(raw.id) ? raw.id.trim() : null;
      const id = rawId !== null && ROW_ID.test(rawId) && !seen.has(rawId) && !NO_ROW.includes(block.kind) && !isDangerTap(raw.tap) ? rawId : null;
      if (rawId !== null) seen.add(rawId);
      const names = statNamesIn(block, entries);
      const group = block.kind === 'box' && (raw.group === true || (tap?.kind === 'npc' && isGroup(tap.entry?.data)));
      rows.push({ block, id, aloud: raw.aloud === true && ALOUD_ON.includes(block.kind), tap, ...(group ? { group } : {}), ...(names.size > 0 && { statNames: names }) });
    }
  }
  if (rows.length > 0 && !rows.some((r) => r.block.kind === 'source') && isWords(place.source)) {
    rows.push({ block: { kind: 'source', text: place.source.trim() }, id: null, aloud: false, tap: null });
  }
  return rows;
}

/** The stat block a person uses, from their entry as the pack has it; null: none named. */
export function ownStatBlock(data: unknown): string | null {
  const id = isObject(data) ? data.statBlockId : null;
  return typeof id === 'string' ? id.trim() || null : null;
}

/**
 * Whose sheet a place's text opens, by the ids it names: the person of a tap, and the creature of a stat line in a box,
 * but for a person's own line in their box, which opens the person.
 */
export function sheetsOf<E extends Entry>(rows: readonly BookRow<E>[]): { kind: 'npc' | 'statBlock'; id: string }[] {
  return rows.flatMap(({ block, tap }) => {
    const person = tap?.kind === 'npc' ? tap : null;
    const own = person ? ownStatBlock(person.entry?.data) : null;
    const lines = block.kind === 'box' ? block.blocks.flatMap((b) => (b.kind === 'statLine' && b.statBlockId !== null && b.statBlockId !== own ? [{ kind: 'statBlock' as const, id: b.statBlockId }] : [])) : [];
    return person ? [{ kind: 'npc' as const, id: person.id }, ...lines] : lines;
  });
}
