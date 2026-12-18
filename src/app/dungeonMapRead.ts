// What the GM's big map reads (DungeonMap.tsx; #957, #958): the dungeon's levels and their grids, the campaign's moves,
// the turn's familiar mark and the radius of each lit light the group carries, read again after each change.
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, loadGridMoves, type BigMapLevels, type GridMoveRow } from '../modules/expedition/bigMap.ts';
import { loadGroupViews, type GroupViewRow } from '../modules/expedition/playersMap.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { loadPartyLights } from '../modules/expedition/lightPlay.ts';
import { loadTurnFamiliar } from '../modules/expedition/turnFamiliar.ts';
import { loadCampaignSetting } from './campaignSetting.ts';

/** Everything the map reads, read again after each change and with the log. */
export interface MapRead {
  levels: BigMapLevels;
  moves: GridMoveRow[];
  familiar: boolean;
  /** The radius text of each lit light the group carries. */
  radii: (string | null)[];
  /** Each group's players' copy of each level (HO-2). */
  views: GroupViewRow[];
  /** The campaign's groups (1, the party, and each group a character is in), in number order. */
  groups: number[];
}

/** Reads the dungeon's levels, the moves, the turn's familiar mark and the group's lights; null when any failed. */
export async function loadMapRead(db: Db, userId: string, campaignId: string, place: { pack?: { packId: string; entryId: string } | null }, group: number): Promise<MapRead | 'none' | null> {
  const [levels, moves, familiar, lights, members, setting, views] = await Promise.all([
    loadBigMapLevels(db, campaignId, place),
    loadGridMoves(db, campaignId),
    loadTurnFamiliar(db, campaignId, group),
    loadPartyLights(db, campaignId),
    loadGroupMembers(db, campaignId),
    loadCampaignSetting(db, userId, campaignId),
    loadGroupViews(db, campaignId),
  ]);
  if (levels === 'none') return 'none';
  if (!levels || !moves || !views) return null;
  const types = new Map((setting?.all ?? []).filter((e) => e.kind === 'lightType').map((e) => [e.packEntryId, e.data]));
  const radii = (lights ?? [])
    .filter((l) => (members?.get(l.id) ?? 1) === group)
    .map((l) => {
      const radius = l.typeId ? types.get(l.typeId)?.radius : undefined;
      return typeof radius === 'string' || typeof radius === 'number' ? String(radius) : null;
    });
  const groups = [...new Set([1, ...(members?.values() ?? [])])].sort((a, b) => a - b);
  return { levels, moves, familiar: familiar === true, radii, views, groups };
}

