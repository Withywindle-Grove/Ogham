// The score that moves the limit (`encumbrance.scoreLimit`, #1872), read only where the setting has such a rule: without
// one nothing is asked of the database.
import type { Db } from '../../core/supabase.ts';
import type { ScoreRecord } from '../characters/scores.ts';
import type { EncumbranceRules } from './encumbrance.ts';

export type LimitScores = ReadonlyMap<string, ScoreRecord>;

const NONE: LimitScores = new Map();

/** What holds each character's scores (actor id → the record), of one character or the campaign; empty with no such rule, null when it couldn't be read. */
export async function loadLimitScores(db: Db, campaignId: string, rules: Pick<EncumbranceRules, 'scoreLimit'>, actorId?: string): Promise<LimitScores | null> {
  if (!rules.scoreLimit) return NONE;
  const asked = db.from('actors').select('id, fields, creation').eq('campaign_id', campaignId);
  const { data, error } = await (actorId === undefined ? asked : asked.eq('id', actorId));
  if (error || !data) return null;
  return new Map(data.map((a) => [a.id, { fields: a.fields, creation: a.creation }]));
}
