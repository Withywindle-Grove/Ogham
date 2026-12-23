// Whether a rest waits for a player's answer, by the way their group explores its place (scene-build SB1, SB14; #1670,
// #1689), on invented ways of exploring: creeping (a rest every 6 turns) and trudging (a rest every 6 days). What it
// checks, in plain words:
//   1. on point to point, a place explored as a dungeon asks for its rest after an hour, and the same hour in the wild
//      asks for none;
//   2. in the wild the rest is due after six days;
//   3. once each of the player's characters has answered, nothing waits; another player's character never counts.
import { describe, expect, it } from 'vitest';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { POINT_TO_POINT_ID } from '../../modules/expedition/modes.ts';
import type { WayOfExploring } from '../../modules/expedition/wayOfExploring.ts';
import { restWaitsFor } from './underWay.ts';

const units = { round: 10, minute: 60, turn: 600, hour: 3600, day: 86400 };
const setting = {
  rulesSets: [
    {
      exploration: {
        modes: [
          { id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, rest: { every: { value: 6, unit: 'turn' } } },
          { id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, rest: { every: { value: 6, unit: 'day' } } },
        ],
      },
    },
  ],
} as unknown as CampaignSetting;

/** Point to point, `seconds` in, for Wren's player and Ash's, the group exploring its place in `way`. */
const at = (seconds: number, way: WayOfExploring, answered: string[] = []) =>
  ({
    scene: { clock: { seconds }, expedition: { mode: POINT_TO_POINT_ID, startedAt: 0, endedAt: null } },
    marchers: [
      { id: 'wren', ownerUserId: 'p-wren' },
      { id: 'ash', ownerUserId: 'p-ash' },
    ],
    members: new Map(),
    rests: answered.map((actorId) => ({ actorId, chosenAt: seconds, pushingAt: null, periodFrom: null, calledAt: null, calledBy: null })),
    travel: new Map(),
    camps: [],
    exploring: new Map([[1, way]]),
  }) as unknown as Parameters<typeof restWaitsFor>[1];

describe("a rest that waits for a player's answer", () => {
  // Purpose 1: the place's way of exploring says which rest rule is read.
  it('is the dungeon’s after an hour, and not yet in the wild', () => {
    expect(restWaitsFor('p-wren', at(units.hour, 'dungeon'), setting, units)).toBe(true);
    expect(restWaitsFor('p-wren', at(units.hour, 'wilderness'), setting, units)).toBe(false);
  });

  // Purpose 2: the wild's own rest is due after its six days.
  it('is the wild’s after six days', () => {
    expect(restWaitsFor('p-wren', at(5 * units.day, 'wilderness'), setting, units)).toBe(false);
    expect(restWaitsFor('p-wren', at(6 * units.day, 'wilderness'), setting, units)).toBe(true);
  });

  // Purpose 3: only the player's own characters, and only until they have answered.
  it('ends with the player’s own answer, not another’s', () => {
    expect(restWaitsFor('p-wren', at(units.hour, 'dungeon', ['ash']), setting, units)).toBe(true);
    expect(restWaitsFor('p-wren', at(units.hour, 'dungeon', ['wren']), setting, units)).toBe(false);
    expect(restWaitsFor('p-stranger', at(units.hour, 'dungeon'), setting, units)).toBe(false);
  });
});
