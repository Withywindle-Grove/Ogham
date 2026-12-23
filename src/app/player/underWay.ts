// What the player's "!" reads of the expedition under way, from the campaign store (no read of its own): its way of
// exploring, and what a rest asks of this player (scene-build SB11 and SB14, "Notifications"; #1689, #1684).
import { groupsOf } from '../../core/partyGroups.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { FALLBACK_MODES, modeById, readExploration, type Mode } from '../../modules/expedition/modes.ts';
import type { SceneState } from '../../modules/expedition/play.ts';
import { restAsksOf, restFlowsNow, type RestAsk } from '../../modules/expedition/restFlow.ts';
import type { PlayersTime } from '../../modules/expedition/sceneForPlayers.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { answeringCaller } from '../partyCircles.ts';

/** The way of exploring of the expedition under way, or null when none is under way or it can't be read. */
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
  time: Pick<PlayersTime, 'scene' | 'marchers' | 'members' | 'rests' | 'travel' | 'camps'> | null,
  setting: CampaignSetting | null,
  units: TimeUnits,
  settings: Record<string, unknown> | null | undefined,
): RestAsk | null {
  const expedition = time?.scene.expedition;
  if (!time || !expedition || !settings) return null;
  const { marchers } = time;
  const flows = restFlowsNow({
    mode: modeUnderWay(time.scene, setting),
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
