// A class's own word for what it has in place of spells (#2657, point 3; page 124, clw-11, approved 2027-01-01): mental
// powers, glamours, runes. The word is the pack's: the one name that the class's spell list gives to every level it names
// (`levelNames`, 07). A class that casts from a book, or prays, has spells, whatever its list calls a level. Pure.
import { knownListId } from '../library/minorCaster.ts';
import { ofKindByRef } from '../library/stack.ts';
import { levelNameOf, type LevelName } from './levelNames.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
type Lists = readonly { packEntryId: string; name: string; data: Record<string, unknown> }[];

/** Whether the class's `spellcasting` is for powers: neither a book nor prayers. */
const isForPowers = (casting: unknown): boolean => isRecord(casting) && casting.type !== 'book' && casting.type !== 'divine';

/** The one word a list has for its spells at every level; null when a level has no name, or another one. */
export function oneWordOf(list: { data: Record<string, unknown> } | null | undefined): LevelName | null {
  const named = isRecord(list?.data.levelNames) ? list.data.levelNames : {};
  const levels = [...Object.keys(named).map(Number), ...(Array.isArray(list?.data.levels) ? list.data.levels : []).flatMap((l) => (isRecord(l) && typeof l.level === 'number' ? [l.level] : []))];
  const words = levels.flatMap((level) => levelNameOf(list, level) ?? []);
  return words.length > 0 && words.length === levels.length && words.every((w) => w.one === words[0]!.one && w.many === words[0]!.many) ? words[0]! : null;
}

/** The class's word for one power and for several ("mental power", "mental powers"); null for a caster of spells, and where the pack has none. */
export function powerWordOf(casting: unknown, lists: Lists): LevelName | null {
  if (!isForPowers(casting)) return null;
  return oneWordOf(ofKindByRef(lists, 'spellList', knownListId(casting)));
}

/** A class row's word for its magic: "casts"; for a class of powers "has mental powers", or "has" and its list's name. */
export function magicWords(casting: unknown, lists: Lists): string {
  const list = isForPowers(casting) ? ofKindByRef(lists, 'spellList', knownListId(casting)) : undefined;
  const word = powerWordOf(casting, lists)?.many ?? list?.name.trim();
  return word ? `has ${word}` : 'casts';
}
