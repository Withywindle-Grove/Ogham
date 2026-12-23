// What the GM's dungeon map reads (DungeonMap.tsx; #957, #958, #1792): the dungeon's levels, their grids and how their
// doors stand, the campaign's moves and plans, the lines players sent the GM, and each group's familiar mark and lights.
import type { Db } from '../core/supabase.ts';
import { loadBigMapLevels, loadGridMoves, type BigMapLevels, type GridMoveRow } from '../modules/expedition/bigMap.ts';
import { loadDoorsKept, type DoorsKept } from '../modules/expedition/doorsStanding.ts';
import { loadGroupPlans, type GroupPlan } from '../modules/expedition/groupPlans.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { loadPartyLights } from '../modules/expedition/lightPlay.ts';
import { loadGroupViews, type GroupViewRow } from '../modules/expedition/playersMap.ts';
import { loadSceneSuggestions, type SceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { loadTurnFamiliar } from '../modules/expedition/turnFamiliar.ts';
import { loadCampaignSetting } from './campaignSetting.ts';
import { lightRadii } from './travelView.ts';

/** Everything the map reads, read again after each change and with the log. */
export interface MapRead {
  levels: BigMapLevels;
  doors: DoorsKept;
  moves: GridMoveRow[];
  /** The plans that stand, by group. */
  plans: Map<number, GroupPlan>;
  /** The lines players drew that are with the GM, the newest first. */
  lines: SceneSuggestion[];
  /** The groups for which this turn is on familiar ground. */
  familiar: Set<number>;
  /** The radius text of each lit light, by the group that carries it. */
  radii: Map<number, (string | null)[]>;
  /** Each group's players' copy of each level (HO-2). */
  views: GroupViewRow[];
  /** The campaign's groups (1, the party, and each group a character is in), in number order. */
  groups: number[];
}

/** Reads the map; 'none' when the place is on no level, null when a read it can't do without failed. */
export async function loadMapRead(db: Db, userId: string, campaignId: string, place: { pack?: { packId: string; entryId: string } | null }): Promise<MapRead | 'none' | null> {
  if (!place.pack) return 'none';
  const membersRead = loadGroupMembers(db, campaignId);
  const groupsRead = membersRead.then((members) => [...new Set([1, ...(members?.values() ?? [])])].sort((a, b) => a - b));
  const [levels, doors, moves, plans, lines, groups, familiar, lights, members, setting, views] = await Promise.all([
    loadBigMapLevels(db, campaignId, place),
    loadDoorsKept(db, campaignId, place.pack.packId),
    loadGridMoves(db, campaignId),
    loadGroupPlans(db, campaignId),
    loadSceneSuggestions(db, campaignId),
    groupsRead,
    groupsRead.then((all) => Promise.all(all.map(async (g) => ((await loadTurnFamiliar(db, campaignId, g)) ? [g] : [])))),
    loadPartyLights(db, campaignId),
    membersRead,
    loadCampaignSetting(db, userId, campaignId),
    loadGroupViews(db, campaignId),
  ]);
  if (levels === 'none') return 'none';
  if (!levels || !doors || !moves || !plans || !views) return null;
  return { levels, doors, moves, plans, lines: (lines ?? []).filter((s) => s.to === 'gm' && s.path !== null), familiar: new Set(familiar.flat()), radii: lightRadii(setting, lights ?? [], members), views, groups };
}
