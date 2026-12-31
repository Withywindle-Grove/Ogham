// The familiar mark of a group's turn (DT1 of docs/specs/dungeon-turn.md): the GM's Familiar ground switch
// (`turn.setFamiliar`, dungeonTurn.ts) keeps it in `turn_states` (DT-A, #944); the clock moving on closes it. The GM's
// dungeon map reads it to pick the pack's familiar formula (turnDistance.ts). No screen here.
import type { Db } from '../../core/supabase.ts';

/** Whether the group's current turn is marked familiar ground: its live row (not closed, not undone). Null when it can't be read. */
export async function loadTurnFamiliar(db: Db, campaignId: string, group: number): Promise<boolean | null> {
  const { data, error } = await db.from('turn_states').select('familiar').eq('campaign_id', campaignId).eq('group_number', group).eq('closed', false).eq('undone', false);
  if (error) return null;
  return (data ?? []).some((row) => row.familiar === true);
}
