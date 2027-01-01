// How a kindred and a class read together (F49; plan dec-1 1d; clw-11, 124-7). Pure.
import { classKindredId, type CreationEntry } from './creation.ts';
import { idsOfEntry } from '../library/stack.ts';

/** Whether a class is this kindred as a class, whatever it does with the kindred's traits. */
export function isOwnKindred(klass: { data: Record<string, unknown> } | null | undefined, race: CreationEntry | null | undefined): boolean {
  const own = classKindredId(klass?.data);
  return !!own && !!race && idsOfEntry(race).includes(own);
}

/**
 * "Bog folk Lantern Warden"; a class named as its kindred reads once ("Elf", not "Elf Elf"; F49). `own`: the class is
 * this kindred as a class (`isOwnKindred`), so it reads once also when a pack marks its name in brackets to keep the two
 * apart ("Stone kin (kindred-class)": "Stone kin"; clw-11, 124-7).
 */
export function kindredAndClassWords(kindred: string | null, klass: string, own = false): string {
  if (!kindred) return klass;
  const bare = (name: string) => name.trim().toLowerCase();
  if (bare(kindred) === bare(klass)) return klass;
  return own && bare(klass.replace(/\s*\([^()]*\)\s*$/, '')) === bare(kindred) ? kindred : `${kindred} ${klass}`;
}

/**
 * The review's one-line kindred and class (plan dec-1 1d on 1c): the raw names decide whether the kindred is read
 * (so "Elf (from Fen rules) Elf" never comes back), then each name read gets its source words, `fromWords(entry)`
 * (" (from Fen rules)" for a namesake, else ""): "Bog folk (from Fen rules) Lantern Warden".
 */
export function kindredAndClassNamed<E extends { name: string }>(kindred: E | null | undefined, klass: E, fromWords: (entry: E) => string, own = false): string {
  const named = (entry: E) => `${entry.name}${fromWords(entry)}`;
  if (!kindred) return named(klass);
  const words = kindredAndClassWords(kindred.name, klass.name, own);
  return words === klass.name ? named(klass) : words === kindred.name ? named(kindred) : `${named(kindred)} ${named(klass)}`;
}
