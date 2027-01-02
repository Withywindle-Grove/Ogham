// The Magic tab's pack fields (#1738; specs/magic-tab.md, MGT1; 07, "The Magic tab's fields"): one reader for each, with
// what stands in when a pack leaves it out. Pure; never throws on odd input. The patron's words and icons are read by
// `patronWordsOf` alone (MGT12, #2134): no screen has a second fallback. The patron's picture is `pictureOf` (packArt.ts)
// with the artist's name read here.
import { isSetIconName, type SetIconName } from '../../ui/iconSet.ts';
import { pictureOf, type EntryPicture } from './packArt.ts';
import { plainTrimmed } from './linkMarks.ts';
import type { PackEntry } from './packFile.ts';
import { entryByRef } from './stack.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.map(text).filter(Boolean) : []);
const records = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const whole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0;
const icon = (value: unknown): SetIconName | null => (isSetIconName(value) ? value : null);

/** A kind of patron: the words and icons the app uses for a deity, a demon or a circle. */
export interface PatronKind {
  id: string;
  name: string;
  /** The tile's word. */
  tile: string;
  /** The word in place of "deity". */
  word: string;
  /** The name of its disfavour, and the reference panel it opens ('' for none). */
  disfavour: { label: string; ruleId: string };
  /** Null is the app's own: the calf when favoured, the mask in disfavour. */
  icons: { favoured: SetIconName | null; disfavoured: SetIconName | null };
  /** The label of a patron's `realm`; '' for none. */
  realmLabel: string;
  /** The item read in place of "Holy symbol"; '' for none. */
  symbolItemId: string;
}

function patronKind(raw: Record<string, unknown>): PatronKind {
  const disfavour = isRecord(raw.disfavour) ? raw.disfavour : {};
  const icons = isRecord(raw.icons) ? raw.icons : {};
  return {
    id: text(raw.id),
    name: text(raw.name) || 'Patron',
    tile: text(raw.tile) || 'Patron',
    word: text(raw.word) || 'deity',
    disfavour: { label: text(disfavour.label) || 'Disfavour', ruleId: text(disfavour.ruleId) },
    icons: { favoured: icon(icons.favoured), disfavoured: icon(icons.disfavoured) },
    realmLabel: text(raw.realmLabel),
    symbolItemId: text(raw.symbolItemId),
  };
}

/**
 * A patron's kind, by its `kind`, from the `patronKinds` of the rules sets given (in the order given; the first of a
 * repeated id wins). No `kind`, or one none has: the first kind. No kind at all: the app's words, its "Deity disfavour"
 * as before the packs had kinds (#2134).
 */
export function patronKindOf(rulesSets: readonly Record<string, unknown>[], kindId: unknown): PatronKind {
  const kinds = rulesSets.flatMap((set) => records(set.patronKinds)).filter((kind) => text(kind.id));
  const named = text(kindId);
  return patronKind((named ? kinds.find((kind) => text(kind.id) === named) : undefined) ?? kinds[0] ?? { disfavour: { label: 'Deity disfavour' } });
}

/** A patron's words and icons as every screen says them (MGT12, #2134; mgt-25, mgt-67, mgt-68). */
export interface PatronWords {
  /** The heading's word: "Patron", "Circle". */
  tile: string;
  /** The same inside a sentence: "your patron", "your circle". */
  said: string;
  /** What the patron is: "deity", "demon", "circle". */
  word: string;
  /** The name of its disfavour, as the link to its rule says it: "Deity disfavour", "Disfavour". */
  disfavour: string;
  /** The reference panel that holds that rule; '' where the kind names none. */
  disfavourRuleId: string;
  icons: { favoured: SetIconName | 'calf'; disfavoured: SetIconName };
  /** The label of its realm. */
  realm: string;
  /** The label of its symbol: "Holy symbol", or the name of the pack's own item. */
  symbol: string;
}

/** What the words are read from: a campaign's setting. */
export interface PatronWordsFrom {
  rulesSets: readonly Record<string, unknown>[];
  all: readonly { kind: string; packEntryId: string; name: string; data: Record<string, unknown> }[];
}

/**
 * The words and icons for this patron, from its kind in the setting's rules. With no patron to read (none picked, or
 * one whose pack is gone) or no setting yet: the app's own words.
 */
export function patronWordsOf(from: PatronWordsFrom | null, patron: { kind: string } | null): PatronWords {
  const kind = patronKindOf(patron && from ? from.rulesSets : [], patron?.kind);
  return {
    tile: kind.tile,
    said: kind.tile.toLowerCase(),
    word: kind.word,
    disfavour: kind.disfavour.label,
    disfavourRuleId: kind.disfavour.ruleId,
    icons: { favoured: kind.icons.favoured ?? 'calf', disfavoured: kind.icons.disfavoured ?? 'oni' },
    realm: kind.realmLabel || 'Realm',
    symbol: (kind.symbolItemId && entryByRef(from?.all, 'item', kind.symbolItemId)?.name) || 'Holy symbol',
  };
}

/** What to call the patrons offered together, before one is picked: their word when all share it, else the app's own. */
export function patronsWordOf(from: PatronWordsFrom | null, patrons: readonly { kind: string }[]): Pick<PatronWords, 'tile' | 'said'> {
  const [first, ...others] = patrons.map((patron) => patronWordsOf(from, patron));
  return first && others.every((words) => words.tile === first.tile) ? first : patronWordsOf(from, null);
}

/** A patron's picture and its artist's name ('' when the pack names none); null without a picture the import kept. */
export function patronPictureOf(entry: Pick<PackEntry, 'kind' | 'data'>, packId: string): (EntryPicture & { credit: string }) | null {
  const picture = entry.kind === 'patron' ? pictureOf(entry, packId) : null;
  return picture ? { ...picture, credit: text(entry.data.imageCredit) } : null;
}

/**
 * The kinds of caster ('arcane', 'divine' or a pack's own word) that `magic.sections` gives a section of the magic
 * chapter to; empty for a section it does not mark, which is for every caster. Where the chapter has the heading more
 * than once (#2287), `of` says which of them this is (`nth` 0 the first): marks that name it more than once are one for
 * each, in the chapter's order; a single mark is for all of them.
 */
export function magicSectionCasters(magic: unknown, heading: string, of: { nth: number; count: number } = { nth: 0, count: 1 }): string[] {
  const marks = (isRecord(magic) ? records(magic.sections) : []).filter((mark) => text(mark.heading) === heading.trim());
  const mine = of.count > 1 && marks.length > 1 ? marks.slice(of.nth, of.nth + 1) : marks;
  return mine.flatMap((mark) => texts(mark.castingTypes));
}

/** A power's icon: an ability's `icon`, or a spell's picked from a list; the sun without one the app has. */
export const powerIconOf = (power: Record<string, unknown>): SetIconName => icon(power.icon) ?? 'sun';

/** How often a power may be used: `times` for each `per`. */
export interface PowerLimit {
  per: string;
  times: number;
}

/** A spell's `usage` at a level: `times`, or the highest `byLevel` row reached. Null when it gives no figure. */
function usageAt(usage: unknown, level: number): PowerLimit | null {
  if (!isRecord(usage) || !text(usage.per)) return null;
  const rows = records(usage.byLevel)
    .filter((row) => whole(row.level) && row.level <= level && whole(row.times))
    .sort((a, b) => Number(b.level) - Number(a.level));
  const times = whole(usage.times) ? usage.times : rows[0]?.times;
  return whole(times) ? { per: text(usage.per), times } : null;
}

/** Whether a power has begun at `level`: false only where its `usage` goes by level and the first row is a later one. */
export function powerStarted(usage: unknown, level: number): boolean {
  if (!isRecord(usage) || whole(usage.times)) return true;
  const levels = records(usage.byLevel).flatMap((row) => (whole(row.level) && whole(row.times) ? [row.level] : []));
  return levels.length === 0 || levels.some((at) => at <= level);
}

/**
 * The limit of a power picked from a list, at the caster's level: the spell's own `usage`, else the class's
 * `known.usesPerDay`; null (no limit) with neither. A `usage` with words and no count wins over the class's count: such a
 * power has nothing to use (#2661).
 */
export function powerLimitOf(spell: Record<string, unknown>, known: unknown, level: number): PowerLimit | null {
  const perDay = isRecord(known) && !limitWordsOf(spell.usage) ? known.usesPerDay : undefined;
  return usageAt(spell.usage, level) ?? (whole(perDay) ? { per: 'day', times: perDay } : null);
}

/**
 * A power's limit in the book's words (07 `spells[].usage.text`, #2520), as they stand in its line: whole, without the
 * full stop at their end; '' where the pack writes none. The app counts nothing from them.
 */
export const limitWordsOf = (usage: unknown): string => (isRecord(usage) ? plainTrimmed(usage.text).replace(/\.$/, '') : '');

/** A downtime activity as Arcana or Divinity shows it; `data` is the activity as written. */
export interface MagicActivity {
  id: string;
  name: string;
  icon: SetIconName;
  button: string;
  data: Record<string, unknown>;
}

/**
 * The activities of a `downtime` section that this caster has: those whose `classes` names one of their classes, or
 * whose `castingTypes` names their kind of magic. An activity with neither is not shown.
 */
export function magicActivitiesOf(downtime: unknown, caster: { classIds: readonly string[]; castingType: string }): MagicActivity[] {
  return records(isRecord(downtime) ? downtime.activities : undefined)
    .filter((a) => texts(a.castingTypes).includes(caster.castingType) || texts(a.classes).some((id) => caster.classIds.includes(id)))
    .map((a) => ({ id: text(a.id), name: text(a.name) || text(a.id), icon: icon(a.icon) ?? 'hourglass', button: text(a.button) || 'Downtime', data: a }));
}

/**
 * The ids of the spells that a scroll or a book holds, each once; none when the pack names none. `item` is a line's copy
 * or a library entry's data: the database leaves `spells` off both for a player while anything of the thing is hidden.
 */
export const heldSpellsOf = (item: Record<string, unknown>): string[] => [...new Set(texts(item.spells))];

export const SCROLL_COPY_FAILURES = ['never', 'nextLevel', 'again'] as const;
export const SCROLL_COPY_TIMES = ['anyTime', 'downtime'] as const;

const oneOf = <T extends string>(words: readonly T[], value: unknown, otherwise: T): T => words.find((w) => w === value) ?? otherwise;

/** What a failed copy does to that spell, and when a copy is made, from a class's `spellcasting`. */
export function scrollCopyOf(spellcasting: unknown): { onFailure: (typeof SCROLL_COPY_FAILURES)[number]; when: (typeof SCROLL_COPY_TIMES)[number] } {
  const copy = isRecord(spellcasting) && isRecord(spellcasting.scrollCopy) ? spellcasting.scrollCopy : {};
  return { onFailure: oneOf(SCROLL_COPY_FAILURES, copy.onFailure, 'again'), when: oneOf(SCROLL_COPY_TIMES, copy.when, 'anyTime') };
}
