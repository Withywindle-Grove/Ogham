// A supplement's GM toolkit and Adventures rows (docs/specs/supplement-switches.md, "GM toolkit and Adventures", C05,
// ticket #326; mockup december/56, frames 56-1 and 56-3, approved 2026-11-30; sp-12, sp-4, sp-13). Pure: what an
// article's row says it holds, which rows fold, the toast's words, and the library's "Not in this campaign" mark.
// supplementList.ts builds the rows (`supplementLayout`); `PartRows` (src/ui/ruleRows.tsx) draws them.

import { placeTypeOf, typeWord } from '../expedition/placeTree.ts';
import { gateOf, type AllowedSource } from './campaignAllowed.ts';
import { KIND_WORDS } from './kindWords.ts';
import { wordPair } from './libraryList.ts';
import type { EntryKind } from './packFile.ts';
import type { SupplementItem } from './supplementList.ts';
import { partOff, type SupplementPart } from './supplementParts.ts';
import { switchedOffWords } from './pieceUsers.ts';

const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const none = (n: number) => (n === 0 ? 'none' : String(n));

/** One GM toolkit or adventure article as its row draws it (56-3): the whole row a Switch saying what it holds. */
export interface PartRow {
  part: SupplementPart;
  /** "Reed Zine 2. 8 creatures, 1 table": its source, then what it holds (`partHolds`). */
  meta: string;
  allowed: boolean;
  /** An adventure's own rules (sp-13), listed under it while it is allowed, each "From <adventure>"; none for a toolkit. */
  rules: Extract<SupplementItem, { kind: 'rule' }>[];
}

/**
 * A place's word as an article's line counts it: the screen's word for its type ("area", "location"; p2p-1,
 * placeTree.ts), the stored type read by its pack's format version (lb-18, E-D2: `placeTypeOf`).
 */
const placeWord = (data: Record<string, unknown>, formatVersion: number) =>
  typeWord({ type: placeTypeOf(words(data.type), formatVersion), hex: words(data.hex) || null }).toLowerCase();

/** The words an article's line uses where they differ from the library's (56-3: "8 creatures", "12 things"). */
const PART_WORDS: Partial<Record<EntryKind, [string, string]>> = { statBlock: ['creature', 'creatures'], item: ['thing', 'things'] };

/** The order a pack nests its places in (07 `locations`), by the screen's words: an article's line counts them so. */
const PLACE_ORDER = ['region', 'area', 'location', 'floor', 'room', 'building', 'hex', 'place'];

/**
 * What a GM toolkit or adventure article holds, as its row says it (sp-12; 56-3: "8 creatures, 1 table", "1 area, 17
 * locations, 9 creatures, 2 tables"): its places first, by the screen's word for their type, then each other kind in the
 * library's order (`holdsLine`'s), creatures and things in 56's words. Options are left out (an adventure's own rules
 * are listed under it). '' when it holds nothing. `formatVersion` is the pack's (absent: 1, as the place loaders read it).
 * `first` are kinds said before the others, in its order and words (a setting's, page 57: settingChapters.ts).
 */
export function partHolds(entries: readonly { kind: string; data: Record<string, unknown> }[], formatVersion = 1, first: Partial<Record<EntryKind, [string, string]>> = {}): string {
  const placeWords = entries.filter((e) => e.kind === 'location').map((e) => placeWord(e.data, formatVersion));
  const places = PLACE_ORDER.flatMap((word) => {
    const n = placeWords.filter((w) => w === word).length;
    return n === 0 ? [] : [`${n} ${n === 1 ? word : wordPair(word)[1]}`];
  });
  const others = [...new Set([...Object.keys(first), ...Object.keys(KIND_WORDS)] as EntryKind[])].flatMap((kind) => {
    const n = kind === 'location' || kind === 'option' ? 0 : entries.filter((e) => e.kind === kind).length;
    if (n === 0) return [];
    const [one, many] = first[kind] ?? PART_WORDS[kind] ?? KIND_WORDS[kind];
    return [`${n} ${n === 1 ? one : many}`];
  });
  return [...places, ...others].join(', ');
}

/** The articles shown before a kind's fold, in the pack's order, besides every allowed one (56-1, 56-3). */
export const PARTS_SHOWN = 2;

/**
 * A GM toolkit or Adventures kind's rows, split (C9; 56-1, 56-3): the allowed articles always show, with the first two
 * in the pack's order; one switched off that characters still use shows too, so its warning never hides (#448; 60-6,
 * `inUse`); the rest fold under "28 more, none allowed". A fold would hide one row only, so one row left over
 * shows. `held` is the folded ids as the fold opened: while it is open its rows stay in it, so a row switched on there
 * doesn't jump out of it (as tf-2's order holds while a group stays open).
 */
export function partFold(rows: readonly PartRow[], held: readonly string[] | null = null, inUse: (row: PartRow) => boolean = () => false): { shown: PartRow[]; folded: PartRow[]; name: string; count: string } {
  const out = held ? rows.filter((r) => held.includes(r.part.id)) : rows.filter((r, i) => i >= PARTS_SHOWN && !r.allowed && !inUse(r));
  const folded = !held && out.length < 2 ? [] : out;
  return {
    shown: rows.filter((r) => !folded.includes(r)),
    folded,
    name: `${folded.length} more`,
    count: `${none(folded.filter((r) => r.allowed).length)} allowed`,
  };
}

/**
 * The toast after an article's switch on the Rules tab (page 56's words: "Allowed 3 kin-classes.", "Switched off
 * Ash-kin."); switched off, it names the characters holding something from it (#328: "Wren and Pell use it.").
 */
export const partToastWords = (name: string, allowed: boolean, users: readonly string[] = []): string => (allowed ? `Allowed ${name}.` : switchedOffWords(name, users));

/** The library's mark on an entry of an article the campaign doesn't allow (sp-12; spec C, "The campaign's allowed state"). */
export const NOT_IN_CAMPAIGN = 'Not in this campaign';

/**
 * Whether the library marks this entry "Not in this campaign" (sp-12): it is in a toolkit or adventure article its
 * pack's link doesn't allow. '' when it is in play by its part, or its pack has no parts. No screen draws it yet: page
 * 56 has no frame for it (see #326's pull request text, its flag).
 */
export function notInCampaignWords(entry: { packId: string; data: Record<string, unknown> }, packs: readonly (AllowedSource & { packId: string })[]): string {
  const pack = packs.find((p) => p.packId === entry.packId);
  return pack && partOff(entry.data, gateOf(pack)) ? NOT_IN_CAMPAIGN : '';
}
