// The Off mark on a kept class, kindred and patron (ticket #467; page 61, frames 61-3 and 61-7, approved 2026-12-03).
// An entry its pack's newest version removed while this character still used it is kept, marked removed (#316). The
// full sheet says so in one muted line under the identity line (⚑ 2 B), the names in that line's order (I8 a), and
// under the patron's heading; a tap on either says what still works (I9): an off class still levels up, an off patron
// still gives her ladder. The words of the mark itself are `removedOffWords`', the one place they are made. Pure.
import { removedOffWords, REMOVED_OFF } from '../library/stack.ts';
import { andList } from './kindredTables.ts';

/** One Off line and the pop-up its tap opens (61-7). */
export interface OffNote {
  /** "Off: Lantern Warden and Ash-kin, no longer in The Reed Zine". */
  line: string;
  /** "Lantern Warden and Ash-kin are off". */
  title: string;
  /** "Lantern Warden and Ash-kin are no longer in The Reed Zine. Wren keeps them and still levels up." */
  why: string;
}

/** An entry as the sheet holds it: its name, its pack, and its mark (`optionOff`; `REMOVED_OFF` once removed). */
export interface MarkedEntry {
  name: string;
  packId?: string;
  optionOff?: string;
}

const removed = (entry: MarkedEntry | null | undefined): entry is MarkedEntry => entry?.optionOff === REMOVED_OFF;

/**
 * The identity line's Off lines (61-3): the class's and the kindred's removed entries, in the identity line's order
 * (class, then kindred; I8 a), one line for each pack that removed one (two packs: two lines). Empty when none is off.
 */
export function identityOffNotes(
  entries: readonly (MarkedEntry | null | undefined)[],
  packName: (packId: string) => string,
  character: string,
): OffNote[] {
  const byPack = new Map<string, string[]>();
  for (const entry of entries.filter(removed)) byPack.set(entry.packId ?? '', [...(byPack.get(entry.packId ?? '') ?? []), entry.name]);
  return [...byPack].map(([packId, names]) => {
    const what = andList(names);
    const pack = packName(packId);
    const many = names.length > 1;
    return {
      line: removedOffWords(pack, what),
      title: `${what} ${many ? 'are' : 'is'} off`,
      why: `${what} ${many ? 'are' : 'is'} no longer in ${pack}. ${character} keeps ${many ? 'them' : 'it'} and still levels up.`,
    };
  });
}

/**
 * The patron's Off line (61-3) and its pop-up (61-7), or null for a patron in play. `pronoun` is the sheet's own word
 * ("her", "his", "their"; updateNames' `voiceOf`), or '' without one: then "the patron and its ladder", never a guess.
 */
export function patronOffNote(patron: MarkedEntry | null | undefined, packName: (packId: string) => string, character: string, pronoun: string): OffNote | null {
  if (!removed(patron)) return null;
  const pack = packName(patron.packId ?? '');
  const keeps = pronoun ? `${pronoun} patron and ${pronoun} ladder` : 'the patron and its ladder';
  return { line: removedOffWords(pack), title: `${patron.name} is off`, why: `${patron.name} is no longer in ${pack}. ${character} keeps ${keeps}.` };
}
