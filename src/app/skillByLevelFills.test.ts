// A skill's chance that rises by level reaches a real character's figures (spec setting-format, A-D3): settingFills,
// the one place the app works out a character's filled values, hands the character's level to the fill path. Every
// name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { settingFills } from './fromSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';

const reedSense = { byLevel: [{ level: 1, value: '1 in 6' }, { level: 4, value: '2 in 6' }, { level: 8, value: '3 in 6' }] };
const rules = { skills: [{ id: 'reed-sense', name: 'Reed-sense', die: 'd6', fill: { classes: { 'lantern-warden': reedSense } } }] };
const setting = {
  packs: [],
  all: [{ kind: 'class', packEntryId: 'lantern-warden', data: { id: 'lantern-warden', name: 'Lantern Warden' } }],
  rulesSets: [rules],
  items: [],
  patches: [],
  ruleGroups: [],
} as unknown as CampaignSetting;

describe("a skill's chance by level on a character (A-D3)", () => {
  // Purpose: a level 7 Lantern Warden's Reed-sense is 2 in 6 and a level 8 one's 3 in 6, as the app works them out.
  it('reads the character’s own level', () => {
    const at = (level: number) => settingFills(setting, { level, scores: {}, classRef: 'lantern-warden', raceRef: null }, []).filled['skills.reed-sense'];
    expect(at(7)).toBe(2);
    expect(at(8)).toBe(3);
  });
});
