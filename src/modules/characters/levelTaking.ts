// What the level-up preview reads as it opens (the level-up loop, LU12b, #834; lu-17, lu-31): the training allowed for
// each level (Confirm marks it done) and the newest undone record of each level (the preview reopens with its picks).
import type { Db } from '../../core/supabase.ts';
import { toLevelUpRecord, toTraining, type LevelUpRecord, type Training } from './levelUpData.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the preview reads as it opens: the trainings allowed, and the undone records whose picks it reopens with. */
export interface LevelTaking {
  /** The allowed training for a level, if any: Confirm marks it done (lu-17). */
  trainingFor: (level: number) => Training | null;
  /** The newest undone record of a level, if any (lu-31). */
  undoneFor: (level: number) => LevelUpRecord | null;
}

export const NO_TAKING: LevelTaking = { trainingFor: () => null, undoneFor: () => null };

/** The two reads, for one character; null when either can't be read (the preview then opens with no picks). */
export async function loadLevelTaking(db: Db, actorId: string): Promise<LevelTaking | null> {
  const [trainings, records] = await Promise.all([
    db.from('trainings').select('*').eq('actor_id', actorId),
    db.from('level_ups').select('*').eq('actor_id', actorId).order('created_at', { ascending: false }),
  ]);
  if (trainings.error || records.error) return null;
  const allowed = (trainings.data ?? []).filter(isRecord).map(toTraining).filter((t) => !t.undone && t.state === 'allowed');
  const undone = (records.data ?? []).filter(isRecord).map(toLevelUpRecord).filter((r) => r.undone);
  return {
    trainingFor: (level) => allowed.find((t) => t.level === level) ?? null,
    undoneFor: (level) => undone.find((r) => r.level === level) ?? null,
  };
}

/** The levels the GM gave in the campaign and did not take back, by character (first class; #2657). Null when they can't be read. */
export async function loadGivenLevels(db: Db, campaignId: string): Promise<Map<string, number[]> | null> {
  const { data, error } = await db.from('given_levels').select('actor_id, level').eq('campaign_id', campaignId).eq('class_index', 0).eq('undone', false);
  if (error) return null;
  const given = new Map<string, number[]>();
  for (const row of data ?? []) given.set(row.actor_id, [...(given.get(row.actor_id) ?? []), row.level]);
  return given;
}
