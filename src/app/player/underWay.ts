// What the player's "!" reads of the expedition under way, from the campaign store (no read of its own): its way of
// exploring, and whether a rest waits for this player's answer (scene-build SB14, "Notifications"; #1689).
import { groupsOf } from '../../core/partyGroups.ts';
import type { TimeUnits } from '../../modules/expedition/clock.ts';
import { FALLBACK_MODES, modeById, readExploration, type Mode } from '../../modules/expedition/modes.ts';
import type { SceneState } from '../../modules/expedition/play.ts';
import { stepSeconds } from '../../modules/expedition/procedure.ts';
import { answeredSince, forcedRestGroups, restFlows } from '../../modules/expedition/restFlow.ts';
import type { PlayersTime } from '../../modules/expedition/sceneForPlayers.ts';
import { restNow } from '../../modules/expedition/statusPlay.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';

/** The way of exploring of the expedition under way, or null when none is under way or it can't be read. */
export function modeUnderWay(scene: SceneState | null, setting: CampaignSetting | null): Mode | null {
  const expedition = scene?.expedition;
  if (!expedition || expedition.endedAt !== null || !setting) return null;
  const modes = readExploration(setting.rulesSets).modes;
  return modeById(modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? null;
}

/** Whether a rest is due (or called) for a group of theirs, and one of their characters has not answered it. */
export function restWaitsFor(
  playerId: string,
  time: Pick<PlayersTime, 'scene' | 'marchers' | 'members' | 'rests' | 'travel' | 'camps'> | null,
  setting: CampaignSetting | null,
  units: TimeUnits,
): boolean {
  const mode = modeUnderWay(time?.scene ?? null, setting);
  const expedition = time?.scene.expedition;
  if (!time || !mode || !expedition) return false;
  const now = time.scene.clock?.seconds ?? 0;
  const step = stepSeconds(mode, units);
  const rest = restNow(mode, units, expedition.startedAt, now, step);
  if (!rest) return false;
  const flows = restFlows({
    groups: groupsOf(time.members, time.marchers.map((m) => m.id)).map((g) => ({ number: g.number, members: g.ids })),
    rests: time.rests,
    startedAt: expedition.startedAt,
    now,
    every: rest.every,
    step: step ?? rest.every,
    forcedGroups: forcedRestGroups(time.travel.values(), time.camps.map((c) => c.camp)),
  });
  const mine = new Set(time.marchers.filter((m) => m.ownerUserId === playerId).map((m) => m.id));
  return flows.some((flow) => flow.open && flow.members.some((id) => mine.has(id) && !answeredSince(time.rests.find((r) => r.actorId === id), flow.from)));
}
