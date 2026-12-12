// The GM's Scene on the campaign store (ST3a, #1200; docs/specs/speed-table.md, ST3): public.scene_for_gm read once,
// under the GM's own rights, with the campaign's tick. Its rows are turned by the same pure readers the Scene's own
// reads use (one copy of each), once per answer. The screen reads it through `useGmScene` (src/app/useCampaignStore.ts).
//
// This ticket moves the band and the clock: the scene (loadScene), the town switches (loadTownSwitches) and the
// clock-moved facts (clockHasMoved). The answer's other parts are kept as sent (`parts`), for #1202 and #1203 to turn.
// Outside the store, each on its own path (pa-9): the campaign's settings and the setting rules.
import type { Db } from '../../core/supabase.ts';
import type { TimeUnits } from './clock.ts';
import { readScene, type SceneState } from './play.ts';
import type { TownSwitches } from './townSwitches.ts';

/** clockHasMoved's two database facts: an expedition started and not undone; a move of the clock not undone. */
export interface ClockMoves {
  expedition: boolean;
  move: boolean;
}

/** The GM's Scene as the store holds it. */
export interface GmScene {
  /** loadScene: the clock, the running session, the expedition under way, the campaign's mode. */
  scene: SceneState;
  /** loadTownSwitches: the campaign's two town switches. */
  switches: TownSwitches;
  /** clockHasMoved's database facts. */
  clockMoves: ClockMoves;
  /** Every part as sent, for the effects that move later (#1202, #1203). */
  parts: Record<string, unknown>;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The answer of public.scene_for_gm turned into the GM's Scene. Pure. */
export function gmSceneOf(answer: { parts?: unknown; campaign?: unknown }): GmScene {
  const parts = isObject(answer.parts) ? answer.parts : {};
  const campaign = isObject(answer.campaign) ? answer.campaign : {};
  const time = isObject(parts.scene_time) ? parts.scene_time : {};
  const moves = isObject(parts.clock_moves) ? parts.clock_moves : {};
  return {
    scene: readScene({ clock: time.clock, session: time.session, expedition: time.expedition, campaign, latest: time.latest_session, lastTrip: time.last_expedition }),
    switches: { outDay: campaign.out_day === true, activeNight: campaign.active_night === true },
    clockMoves: { expedition: moves.expedition === true, move: moves.move === true },
    parts,
  };
}

/** clockHasMoved's answer from the slice's facts: past Day 1, an expedition started, or a move of the clock standing. Pure. */
export function clockMovedOf(seconds: number, units: TimeUnits, moves: ClockMoves): boolean {
  return seconds >= units.day! || moves.expedition || moves.move;
}

// public.scene_for_gm is not in src/core/database.types.ts until the main database push (`npm run db:types`): this one
// narrow cast goes then.
type GmSceneRpc = { rpc: (name: 'scene_for_gm', args: { campaign: string }) => PromiseLike<{ data: unknown; error: unknown }> };

/**
 * The store's read function for the GM's Scene (a StoreReader of src/core/campaignStore.ts, which a module may not
 * import, hard rule 6). Its refusal (anyone but the campaign's GM) is 'refused'; an error is no answer (null).
 */
export async function readSceneForGm(db: Db, campaignId: string): Promise<{ value: GmScene; tick: number } | 'refused' | null> {
  const { data, error } = await (db as unknown as GmSceneRpc).rpc('scene_for_gm', { campaign: campaignId });
  if (error || !isObject(data)) return null;
  if (data.refused === true) return 'refused';
  return { value: gmSceneOf(data), tick: Number(data.tick ?? 0) };
}
