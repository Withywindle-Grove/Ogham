// The Player tab's one read (perf P4, #728; docs/specs/performance-store.md, The read functions): public.
// player_tab_for_players, as the reader, nobody named. The rows are turned into the tab's parts in
// src/app/playerTabForPlayers.ts, which reads the sheet's and the companies' core files (a module may not, hard rule 6).
import type { Db } from '../../core/supabase.ts';

/** The answer's role and parts, and the tick it was read at; 'refused' (⚑ 6); null for no answer (an error). */
export async function readPlayerTabRows(db: Db, campaignId: string): Promise<{ value: { role?: unknown; parts?: unknown }; tick: number } | 'refused' | null> {
  const { data, error } = await db.rpc('player_tab_for_players', { campaign: campaignId });
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) return null;
  const answer = data as Record<string, unknown>;
  if (answer.refused === true) return 'refused';
  return { value: answer, tick: Number(answer.tick ?? 0) };
}
