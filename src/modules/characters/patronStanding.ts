// The patron's standing (MP-1, #989; docs/specs/magic-tab-memorise-and-pray.md, The data; sitting B, B2): a character
// is favoured by its patron or not, and while not, the GM's penalty (−X to attack, spells a day by level, other words),
// why and how to atone. Kept in its own table (public.patron_standings,
// supabase/migrations/20261217060000_mp1_989_patron_standing.sql) that only the GM writes and only the GM and the
// character's player read (hard rule 5). One command sets the whole standing; Undo is the log's reversing event. No
// screen here: the readers are MP-2 and Pray (MP-4, `loadStanding`), the pop-ups MP-5 and MP-6.
import { defineCommand, fromError, isGm, ok, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { LogEvent } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';

type Target = { id: string; campaignId: string };

/** A spell level's spells a day under a penalty: `count` 0 withholds the level. */
export interface SpellsADay {
  level: number;
  count: number;
}

/** What the GM sets: the whole standing at once (favoured holds no penalty and no words: turning it on clears them). */
export interface StandingSet {
  favoured: boolean;
  /** X of "−X to attack"; null for none. */
  rolls: number | null;
  spellsADay: SpellsADay[];
  other: string | null;
  why: string | null;
  atone: string | null;
}

/** A character's standing as stored: the set, and since (the campaign clock's seconds when favoured last changed). */
export interface PatronStanding extends StandingSet {
  since: number | null;
}

/** No row is a character favoured, with nothing set. */
export const NO_STANDING: PatronStanding = { favoured: true, since: null, rolls: null, spellsADay: [], other: null, why: null, atone: null };

const wholeOrNull = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const wordsOrNull = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value : null);

/** A stored row (or none) as a standing; anything out of shape reads as nothing set. */
export function readStanding(row: unknown): PatronStanding {
  if (!row || typeof row !== 'object') return NO_STANDING;
  const r = row as Record<string, unknown>;
  const list = Array.isArray(r.spells_a_day) ? r.spells_a_day : [];
  return {
    favoured: r.favoured !== false,
    since: wholeOrNull(r.since),
    rolls: wholeOrNull(r.rolls),
    spellsADay: list.flatMap((e) => {
      const level = wholeOrNull((e as Record<string, unknown> | null)?.level);
      const count = wholeOrNull((e as Record<string, unknown> | null)?.count);
      return level !== null && count !== null ? [{ level, count }] : [];
    }),
    other: wordsOrNull(r.other),
    why: wordsOrNull(r.why),
    atone: wordsOrNull(r.atone),
  };
}

/** One character's standing, read (no row: favoured, nothing set); null if unreadable. Pray reads it (MP-4, 84-D2). */
export async function loadStanding(db: Db, actorId: string): Promise<PatronStanding | null> {
  const { data, error } = await db.from('patron_standings').select('favoured, since, rolls, spells_a_day, other, why, atone').eq('actor_id', actorId).maybeSingle();
  return error ? null : readStanding(data);
}

/**
 * Set a character's standing with its patron (84-N2): the GM's only; the simple log; its Undo (toast or log) puts the
 * standing before back. The database refuses anyone else, and a penalty out of shape. Gives back the standing saved.
 */
export const setPatronStanding = defineCommand({
  name: 'character.setPatronStanding',
  target: (input: { character: Target } & StandingSet) => input.character,
  allowed: (user: CurrentUser, character: Target) => isGm(user, character.campaignId),
  wrote: (input) => ({ table: 'patron_standings', id: input.character.id }),
  // "Sam marked Wren disfavoured by their patron." / "… favoured …" / "Sam changed Wren's disfavour." The
  // patron by the word its pack has for its kind ("their circle"; #2190), where the log's page has read it.
  describe: (entry, { by, named, names }) => {
    const who = named(names.characters, entry.main.targetId, 'a character');
    const after = entry.main.after ?? {};
    if (typeof after.favoured === 'boolean') return by(`marked ${who} ${after.favoured ? 'favoured' : 'disfavoured'} by their ${names.patronWords?.get(String(entry.main.targetId)) ?? 'patron'}`);
    return by(`changed ${who}'s disfavour`);
  },
  run: async (db, _user, input): Promise<CommandResult<PatronStanding>> => {
    const { data, error } = await db.rpc('set_patron_standing', {
      actor: input.character.id,
      favoured: input.favoured,
      rolls: input.rolls as number,
      spells_a_day: input.spellsADay as unknown as Json,
      other: input.other as string,
      why: input.why as string,
      atone: input.atone as string,
    });
    if (error) return fromError(error);
    return ok(readStanding(data));
  },
});

/** The characters whose patron the lines on a page of the log name, each once (#2190). */
export const patronLineActors = (events: readonly Pick<LogEvent, 'type' | 'targetId'>[]): string[] =>
  [...new Set(events.flatMap((e) => (e.type === setPatronStanding.name && e.targetId ? [e.targetId] : [])))].sort();

/** The creation records of these characters by id, as far as the reader may read them: each names its patron. Null if unreadable. */
export async function loadCreationsOf(db: Db, actorIds: readonly string[]): Promise<Map<string, unknown> | null> {
  const { data, error } = await db.from('actors').select('id, creation').in('id', [...actorIds]);
  if (error || !data) return null;
  return new Map(data.map((a) => [a.id, a.creation]));
}

export const PATRON_STANDING_COMMANDS = [setPatronStanding] as const;
