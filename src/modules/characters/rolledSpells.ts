// The spells a class's roll at a level put into the character's spells (#2569): creation's First spells, put off and
// finished later (#2577), must not read one of them as its own pick.
import type { Db } from '../../core/supabase.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the level records' and the earlier rolls' `picks.roll.added` name, those undone left out; null when they can't be read. */
export async function loadRolledSpells(db: Db, actorId: string): Promise<string[] | null> {
  const [levels, earlier] = await Promise.all([
    db.from('level_ups').select('picks, undone').eq('actor_id', actorId),
    db.from('earlier_rolls').select('picks, undone').eq('actor_id', actorId),
  ]);
  if (levels.error || earlier.error) return null;
  const added = [...(levels.data ?? []), ...(earlier.data ?? [])].flatMap(({ picks, undone }) => (!undone && isRecord(picks) && isRecord(picks.roll) && Array.isArray(picks.roll.added) ? picks.roll.added : []));
  return [...new Set(added.filter((id): id is string => typeof id === 'string'))];
}
