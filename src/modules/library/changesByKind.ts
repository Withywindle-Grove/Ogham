// What an Update changes, grouped by kind (spec update-at-scale, D1, C-I1; ticket #380): the one grouping rule the
// single Update's preview and each pack of Update all use, so a thousand changes read as a handful of lines. It reads
// loop 7 spec B's comparison (`comparePacks`, renamed included) and gives one group per kind with anything changed, in
// KIND_WORDS' order, with its counts and its lists. Logic only: the preview keeps spec B's lists until the follow-up
// page draws the grouped lines (spec, D4). Pure.
import { KIND_WORDS } from './kindWords.ts';
import type { comparePacks, EntryKind } from './packFile.ts';

type Diff = ReturnType<typeof comparePacks>;
type Listed = Diff['added'][number];

/** One kind's changes: its words (one, many), its four counts and the entries behind each. */
export interface KindChanges {
  kind: EntryKind;
  /** KIND_WORDS' own pair, one and many. */
  words: readonly [string, string];
  counts: { renamed: number; removed: number; new: number; reworded: number };
  renamed: Diff['renamed'];
  removed: Listed[];
  /** comparePacks' `added`. */
  new: Listed[];
  /** comparePacks' `changed` ("Changed" in loop 7 spec B; "reworded" is page 58's word for it). */
  reworded: Listed[];
}

const ORDER = Object.keys(KIND_WORDS) as EntryKind[];

/**
 * A kind's names A to Z, numbers as numbers ("Room 2" before "Room 10"). One collator, built once: `localeCompare` with
 * options builds a new one for every pair in Safari, and a kind of 9,999 then took seconds to sort (#476).
 */
export const nameOrder = new Intl.Collator(undefined, { numeric: true }).compare;

/** The comparison grouped by kind, in KIND_WORDS' order; a kind with nothing changed is left out. No list is cut. */
export function changesByKind(diff: Diff): KindChanges[] {
  const of = <T>(list: T[], kindOf: (item: T) => EntryKind, kind: EntryKind) => list.filter((item) => kindOf(item) === kind);
  return ORDER.flatMap((kind) => {
    const renamed = of(diff.renamed, (r) => r.to.kind, kind);
    const removed = of(diff.removed, (e) => e.kind, kind);
    const added = of(diff.added, (e) => e.kind, kind);
    const reworded = of(diff.changed, (e) => e.kind, kind);
    const counts = { renamed: renamed.length, removed: removed.length, new: added.length, reworded: reworded.length };
    if (counts.renamed + counts.removed + counts.new + counts.reworded === 0) return [];
    return [{ kind, words: KIND_WORDS[kind], counts, renamed, removed, new: added, reworded }];
  });
}
