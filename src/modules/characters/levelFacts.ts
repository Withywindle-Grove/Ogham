// The gate reader's facts for one character (the level-up loop, LU9, #831): the levels it was given, its trainings, and
// the campaign's phase, time gate and clock. The commands that write them are levelUpData.ts's.
import type { Db } from '../../core/supabase.ts';
import { toGivenLevel, toTraining, type GivenLevel, type Training } from './levelUpData.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the gate reader needs beyond the sheet (LU9): the character's given levels and trainings, whether time
 * is downtime for it, the campaign's switch for the time gate (04 `levelUpWhen`) and its clock. */
export interface LevelFacts {
  given: GivenLevel[];
  trainings: Training[];
  phase: 'adventure' | 'downtime';
  levelUpWhen: 'downtime' | 'anyTime' | null;
  /** The campaign clock (seconds); null with none yet. */
  now: number | null;
}

/**
 * The gate reader's facts for one character (LU9, #831): five small reads, made only while the character has the XP
 * for a level or was given one (the Player tab's caller decides). Null when any can't be read.
 */
export async function loadLevelFacts(db: Db, campaignId: string, actorId: string): Promise<LevelFacts | null> {
  const [given, trainings, campaign, clock, phase] = await Promise.all([
    db.from('given_levels').select('*').eq('actor_id', actorId),
    db.from('trainings').select('*').eq('actor_id', actorId),
    db.from('campaigns').select('settings').eq('id', campaignId).maybeSingle(),
    db.from('campaign_clocks').select('seconds').eq('campaign_id', campaignId).maybeSingle(),
    // The database says it, as it holds a level to it (#2683): between expeditions counts as downtime, whatever mode the
    // campaign keeps (#1462; #2251); in a town downtime comes with the first dawn there (twn-83), also on an expedition.
    db.rpc('level_phase', { campaign: campaignId, actor: actorId }),
  ]);
  if (given.error || trainings.error || campaign.error || clock.error || phase.error || (phase.data !== 'adventure' && phase.data !== 'downtime')) return null;
  const row: Record<string, unknown> = isRecord(campaign.data) ? campaign.data : {};
  const settings = isRecord(row.settings) ? row.settings : {};
  const when = settings.levelUpWhen;
  return {
    given: (given.data ?? []).filter(isRecord).map(toGivenLevel).filter((g) => !g.undone),
    trainings: (trainings.data ?? []).filter(isRecord).map(toTraining).filter((t) => !t.undone),
    phase: phase.data,
    levelUpWhen: when === 'downtime' || when === 'anyTime' ? when : null,
    now: isRecord(clock.data) && typeof clock.data.seconds === 'number' ? clock.data.seconds : null,
  };
}
