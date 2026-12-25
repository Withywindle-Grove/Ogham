// The Magic tab's pack fields (#1738; specs/magic-tab.md, MGT1; 07, "The Magic tab's fields"): one reader for each, with
// what stands in when a pack leaves it out. No screen reads them yet. Pure; never throws on odd input. The patron's
// picture is `pictureOf` (packArt.ts) with the artist's name read here.
import { isSetIconName, type SetIconName } from '../../ui/iconSet.ts';
import { pictureOf, type EntryPicture } from './packArt.ts';
import type { PackEntry } from './packFile.ts';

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
 * repeated id wins). No `kind`, or one none has: the first kind. No kind at all: the app's words.
 */
export function patronKindOf(rulesSets: readonly Record<string, unknown>[], kindId: unknown): PatronKind {
  const kinds = rulesSets.flatMap((set) => records(set.patronKinds)).filter((kind) => text(kind.id));
  const named = text(kindId);
  return patronKind((named ? kinds.find((kind) => text(kind.id) === named) : undefined) ?? kinds[0] ?? {});
}

/** A patron's picture and its artist's name ('' when the pack names none); null without a picture the import kept. */
export function patronPictureOf(entry: Pick<PackEntry, 'kind' | 'data'>, packId: string): (EntryPicture & { credit: string }) | null {
  const picture = entry.kind === 'patron' ? pictureOf(entry, packId) : null;
  return picture ? { ...picture, credit: text(entry.data.imageCredit) } : null;
}

/**
 * Whether a caster of this kind ('arcane', 'divine' or a pack's own word) sees a section of the magic chapter: a
 * section that `magic.sections` gives to no kind of caster is for every caster.
 */
export function magicSectionShown(magic: unknown, heading: string, castingType: string): boolean {
  const marks = isRecord(magic) ? records(magic.sections) : [];
  const types = marks.filter((mark) => text(mark.heading) === heading.trim()).flatMap((mark) => texts(mark.castingTypes));
  return types.length === 0 || types.includes(castingType);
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

/**
 * The limit of a power picked from a list, at the caster's level: the spell's own `usage`, else the class's
 * `known.usesPerDay`; null (no limit) with neither.
 */
export function powerLimitOf(spell: Record<string, unknown>, known: unknown, level: number): PowerLimit | null {
  const perDay = isRecord(known) ? known.usesPerDay : undefined;
  return usageAt(spell.usage, level) ?? (whole(perDay) ? { per: 'day', times: perDay } : null);
}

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
