// What a rest asks of a player, by the way their group explores its place (scene-build SB1, SB11, SB14; #1670, #1684,
// #1689), on invented ways of exploring: creeping (a rest every 6 turns) and trudging (a rest every 6 days). What it
// checks, in plain words:
//   1. on point to point, a place explored as a dungeon asks for its rest after an hour, and the same hour in the wild
//      asks for none;
//   2. in the wild the rest is due after six days;
//   3. the caller's player alone answers; with no caller, each player of the party is told to elect one, and a person
//      with nobody in the party is asked nothing;
//   4. before the caller is read, nobody is asked: electing one is never asked by mistake.
import { describe, expect, it } from 'vitest';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { POINT_TO_POINT_ID } from '../../modules/expedition/modes.ts';
import type { WayOfExploring } from '../../modules/expedition/wayOfExploring.ts';
import { restAskOf } from './underWay.ts';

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
const at = (seconds: number, way: WayOfExploring) =>
  ({
    scene: { clock: { seconds }, expedition: { mode: POINT_TO_POINT_ID, startedAt: 0, endedAt: null } },
    marchers: [
      { id: 'wren', kind: 'pc', ownerUserId: 'p-wren' },
      { id: 'ash', kind: 'pc', ownerUserId: 'p-ash' },
    ],
    members: new Map(),
    rests: [],
    travel: new Map(),
    camps: [],
    exploring: new Map([[1, way]]),
  }) as unknown as Parameters<typeof restAskOf>[1];
const WREN_CALLS = { caller: 'wren' };

describe('what a rest asks of a player', () => {
  // Purpose 1: the place's way of exploring says which rest rule is read.
  it('is the dungeon’s after an hour, and not yet in the wild', () => {
    expect(restAskOf('p-wren', at(units.hour, 'dungeon'), setting, units, WREN_CALLS)).toBe('due');
    expect(restAskOf('p-wren', at(units.hour, 'wilderness'), setting, units, WREN_CALLS)).toBeNull();
  });

  // Purpose 2: the wild's own rest is due after its six days.
  it('is the wild’s after six days', () => {
    expect(restAskOf('p-wren', at(5 * units.day, 'wilderness'), setting, units, WREN_CALLS)).toBeNull();
    expect(restAskOf('p-wren', at(6 * units.day, 'wilderness'), setting, units, WREN_CALLS)).toBe('due');
  });

  // Purpose 3: one answer for the party, the caller's; with no caller, everyone is told to elect one.
  it('asks the caller’s player alone, and with no caller asks each player to elect one', () => {
    expect(restAskOf('p-ash', at(units.hour, 'dungeon'), setting, units, WREN_CALLS)).toBeNull();
    expect(restAskOf('p-wren', at(units.hour, 'dungeon'), setting, units, {})).toBe('elect');
    expect(restAskOf('p-ash', at(units.hour, 'dungeon'), setting, units, {})).toBe('elect');
    expect(restAskOf('p-stranger', at(units.hour, 'dungeon'), setting, units, {})).toBeNull();
  });

  // Purpose 4: unread settings are not "no caller".
  it('asks nobody before the caller is read', () => {
    expect(restAskOf('p-wren', at(units.hour, 'dungeon'), setting, units, null)).toBeNull();
  });
});
