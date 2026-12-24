// What the player's "!" reads of the expedition under way, from the campaign store (no read of its own): its way of
// exploring, and what a rest asks of this player (scene-build SB11 and SB14, "Notifications"; #1689, #1684).
import { groupsOf } from '../../core/partyGroups.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { exploredAs } from '../../modules/expedition/encounterSequence.ts';
import { firstWay } from '../../modules/expedition/exploration.ts';
import { FALLBACK_MODES, isPointToPoint, modeById, pointToPoint, readExploration, type Mode } from '../../modules/expedition/modes.ts';
import type { SceneState } from '../../modules/expedition/play.ts';
import { restAsksOf, restFlowsNow, type RestAsk } from '../../modules/expedition/restFlow.ts';
import type { PlayersTime } from '../../modules/expedition/sceneForPlayers.ts';
import { wayOfExploring } from '../../modules/expedition/wayOfExploring.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { answeringCaller } from '../partyCircles.ts';

/** The method of the expedition under way, or null when none is under way or it can't be read. */
export function modeUnderWay(scene: SceneState | null, setting: CampaignSetting | null): Mode | null {
  const expedition = scene?.expedition;
  if (!expedition || expedition.endedAt !== null || !setting) return null;
  const modes = readExploration(setting.rulesSets).modes;
  return modeById(modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? null;
}

/**
 * What a rest asks of this player now (SB11): the caller's answer, or to elect one. Null: nothing, or the campaign's
 * settings, which name the caller, are not read yet.
 */
export function restAskOf(
  playerId: string,
  time: Pick<PlayersTime, 'scene' | 'marchers' | 'members' | 'rests' | 'travel' | 'camps' | 'exploring'> | null,
  setting: CampaignSetting | null,
  units: TimeUnits,
  settings: Record<string, unknown> | null | undefined,
): RestAsk | null {
  const method = modeUnderWay(time?.scene ?? null, setting);
  const expedition = time?.scene.expedition;
  if (!time || !method || !expedition || !setting || !settings) return null;
  // The rest of the way their group explores its place, as the Scene reads it (SB1, #1670).
  const modes = readExploration(setting.rulesSets).modes;
  const way = wayOfExploring({ chain: [], known: firstWay(time.exploring), method });
  const { marchers } = time;
  const flows = restFlowsNow({
    mode: isPointToPoint(method) ? pointToPoint(modes, undefined, way) : exploredAs(method, way, null, modes),
    way,
    units,
    startedAt: expedition.startedAt,
    now: time.scene.clock?.seconds ?? 0,
    groups: groupsOf(time.members, marchers.map((m) => m.id)),
    rests: time.rests,
    travel: time.travel.values(),
    camps: time.camps.map((c) => c.camp),
  });
  return restAsksOf(flows, answeringCaller(settings, marchers), marchers.filter((m) => m.ownerUserId === playerId).map((m) => m.id))[0] ?? null;
}
