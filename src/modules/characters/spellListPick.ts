// The spell list picked at creation (cl-4, cl-12, cl-13; a5-6; mockup december/63, frames 63-A1 to A6). A class whose
// `spellcasting.listId` is a list of two or more ids offers a choice; the pick is kept on the creation record
// (`spellList`), written through the creation command with the step's other picks, and carried onto the made
// character. One reader of a character's list: every reader of the class's list for a character (first spells, the
// Magic tab, Prepare, the play state) reads the class as the character casts it (`classAsCast`).
import type { FirstSpellsPicks, FirstSpellsPlan, SpellChoice } from './firstSpells.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The creation record's key for the picked list. */
const KEY = 'spellList';

/** Every list id a class names: its `spellcasting.listId`, one id or a list (blanks and repeats left out). */
export function listIdsOf(klass: Record<string, unknown> | null | undefined): string[] {
  const casting = klass && isRecord(klass.spellcasting) ? klass.spellcasting : null;
  if (!casting) return [];
  const raw: unknown[] = Array.isArray(casting.listId) ? casting.listId : [casting.listId];
  return raw.map(text).filter((id, i, all) => id && all.indexOf(id) === i);
}

/** The lists a class offers to pick from (cl-4): two or more ids; none for one id, a list of one, or none. */
export const listChoicesOf = (klass: Record<string, unknown> | null | undefined): string[] => {
  const ids = listIdsOf(klass);
  return ids.length >= 2 ? ids : [];
};

/** The list picked at creation, as the creation record keeps it; null when none is. */
export const pickedListOf = (creation: unknown): string | null => (isRecord(creation) ? text(creation[KEY]) || null : null);

/** The creation record with the picked list (null takes it off). */
export function withSpellList(creation: Record<string, unknown>, id: string | null): Record<string, unknown> {
  const rest = Object.fromEntries(Object.entries(creation).filter(([k]) => k !== KEY));
  return id ? { ...rest, [KEY]: id } : rest;
}

/**
 * The character's spell list (cl-4): the picked list when its class offers a choice (a pick the class doesn't offer
 * reads as none: ''), else the class's one list ('' for a class that casts nothing).
 */
export function characterListId(klass: Record<string, unknown> | null | undefined, creation: unknown): string {
  const choices = listChoicesOf(klass);
  if (choices.length === 0) return listIdsOf(klass)[0] ?? '';
  const picked = pickedListOf(creation);
  return picked && choices.includes(picked) ? picked : '';
}

/** A class's data as the character casts from it: `spellcasting.listId` is the character's one list. Unchanged without spellcasting. */
export function classDataAsCast(klass: Record<string, unknown> | null, creation: unknown): Record<string, unknown> | null {
  if (!klass || !isRecord(klass.spellcasting)) return klass;
  return { ...klass, spellcasting: { ...klass.spellcasting, listId: characterListId(klass, creation) } };
}

/** A class entry as the character casts from it (`classDataAsCast`); the same entry when it casts nothing. */
export function classAsCast<T extends { data: Record<string, unknown> }>(klass: T | null, creation: unknown): T | null {
  if (!klass || !isRecord(klass.data.spellcasting)) return klass;
  return { ...klass, data: classDataAsCast(klass.data, creation)! };
}

/** What a tap on a list's Pick did: the picks after it, the list before and after, and the spells put back. */
export interface ListTap {
  picks: FirstSpellsPicks;
  from: string | null;
  to: string | null;
  putBack: SpellChoice[];
}

/**
 * A list's Pick tapped (cl-12): another list is picked and the spells picked from the one before go at once (Pick N,
 * the known group, each Learned at level N; a roll's row is the class's table, not the list's, and stays); the picked
 * list tapped again is taken off, as a picked row is everywhere on the steps, and its spells go too.
 */
export function listTapped(plan: FirstSpellsPlan, picks: FirstSpellsPicks, id: string): ListTap {
  const from = plan.listPicked;
  const to = from === id ? null : id;
  const options = [...(plan.choose?.options ?? []), ...(plan.cantrips?.options ?? []), ...plan.learned.flatMap((g) => g.options)];
  const ids = [...picks.chosen, ...picks.cantrips, ...Object.values(picks.learned ?? {}).flat()];
  const putBack = [...new Set(ids)].flatMap((s) => options.find((o) => o.id === s) ?? []);
  const rest: FirstSpellsPicks = { ...picks };
  delete rest.list;
  return { picks: { ...rest, ...(to ? { list: to } : {}), chosen: [], cantrips: [], learned: {} }, from, to, putBack };
}

/**
 * The toast after a list's Pick (cl-12), or null when nothing was put back (a first pick says nothing): "Lamp lore
 * picked. Mend the Net put back." (one spell, named); "Lamp lore picked. 2 spells from Marsh rites put back." A list
 * taken off says only what went back.
 */
export function listChangeWords(plan: FirstSpellsPlan, tap: ListTap): string | null {
  if (tap.putBack.length === 0) return null;
  const name = (id: string | null) => plan.lists.find((l) => l.id === id)?.name ?? id ?? '';
  const back = tap.putBack.length === 1 ? `${tap.putBack[0]!.name} put back.` : `${tap.putBack.length} spells from ${name(tap.from)} put back.`;
  return tap.to ? `${name(tap.to)} picked. ${back}` : back;
}
