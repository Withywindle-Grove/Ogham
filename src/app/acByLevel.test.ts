// A class's armour class by level (pp-8, ticket #622; G-61; frame 64-A2 of december/64, approved 2026-12-05): with no
// armour worn, the class's progression `armourClass` for the character's level is the base in place of the setting's
// unarmoured figure, named "Unarmoured, <class> level <N>" in the Breakdown; every bonus still adds; armour worn
// replaces it. Read through the figures the sheet, the Player tab and creation share (fromSetting.ts). Every name and
// number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { characterAcBonuses, characterClassAc, characterFigures, creationAcLines, creationAcParts, withCreationAc } from './fromSetting.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { CLASS_AC_USED, type WornGear } from '../modules/characters/play.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';

const resolved = (kind: string, data: Record<string, unknown>): ResolvedEntry =>
  ({ kind, packEntryId: String(data.id), name: String(data.name ?? data.id), data, packId: 'pack-fen' }) as unknown as ResolvedEntry;

// An invented setting: unarmoured AC 10, a shield worth +1, a kindred whose stone skin always adds 1, and a class whose
// armour class rises with its level (11 from level 1, 12 from 3, 13 from 5; the level 4 row gives none).
const rules = (attack: Record<string, unknown>) => ({ id: 'fen-rules', attack: { shieldBonus: 1, ...attack } });
const stoneKin = { id: 'stone-kin', name: 'Stone kin', acBonus: 1 };
const lanternWarden = (extra: Record<string, unknown> = {}, ac: (n: number) => unknown = (n) => n) => ({
  id: 'lantern-warden',
  name: 'Lantern Warden',
  progression: [
    { level: 1, armourClass: ac(11) },
    { level: 2 },
    { level: 3, armourClass: ac(12) },
    { level: 4 },
    { level: 5, armourClass: ac(13) },
  ],
  ...extra,
});
const settingOf = (klass: Record<string, unknown>, attack: Record<string, unknown> = { unarmouredAC: 10, style: 'ascending' }) =>
  ({ packs: [], ruleGroups: [], rulesSets: [rules(attack)], all: [resolved('race', stoneKin), resolved('class', klass)] }) as unknown as CampaignSetting;
const acField: FieldDefinition = { id: 'field-ac', campaignId: 'c', key: 'ac', label: 'AC', type: 'number', choices: [], group: 'Combat', order: 0, showOnCard: false, hidden: false, fill: 'ac', required: false, from: null };
const warden = (level: number) => ({ level, fields: {}, creation: { scores: {} }, classRef: 'lantern-warden', raceRef: 'stone-kin' });
const shield: WornGear = { name: 'Reed shield', slot: 'shield', armour: {} };
const coat: WornGear = { name: 'Waxed coat', slot: 'armour', armour: { base: 12, type: 'light' } };

describe('the armour class with no armour worn, by the class’s level (pp-8)', () => {
  // Purpose (seam 2): an unarmoured Lantern Warden at level 5 reads the class's 13, the Breakdown names it
  // "Unarmoured, Lantern Warden level 5", and the shield and the kindred's bonus are added to it.
  it('reads the class’s figure at level 5, named in the Breakdown, with the shield and the kindred added', () => {
    const worked = characterFigures(settingOf(lanternWarden()), warden(5), [acField]).ac([shield]);
    expect(worked.value).toBe(15);
    expect(worked.lines).toEqual(['Unarmoured, Lantern Warden level 5: 13', 'Reed shield: +1', 'Stone kin: +1', CLASS_AC_USED]);
  });

  // Purpose (seam 2): with armour worn the armour's figure is the base and the class's armour class is not read.
  it('uses the armour’s figure when armour is worn', () => {
    const worked = characterFigures(settingOf(lanternWarden()), warden(5), [acField]).ac([coat, shield]);
    expect(worked.value).toBe(14);
    expect(worked.lines).toEqual(['Waxed coat: 12', 'Reed shield: +1', 'Stone kin: +1']);
  });

  // Purpose: the class's own `acBonus` is counted as today, with or without armour, beside its armour class (story 35).
  it('still counts the class’s acBonus, armoured or not', () => {
    const figures = characterFigures(settingOf(lanternWarden({ acBonus: 1 })), warden(5), [acField]);
    expect(figures.ac([]).value).toBe(15);
    expect(figures.ac([]).lines).toContain('Lantern Warden: +1');
    expect(figures.ac([coat]).value).toBe(14);
  });

  // Purpose: a class with no armour class by level reads the setting's unarmoured figure, as today (story 36).
  it('reads the setting’s figure for a class without one', () => {
    const plain = { id: 'lantern-warden', name: 'Lantern Warden', progression: [{ level: 1 }] };
    const worked = characterFigures(settingOf(plain), warden(5), [acField]).ac([]);
    expect(worked.value).toBe(11);
    expect(worked.lines).toEqual(['Unarmoured: 10', 'Stone kin: +1']);
  });

  // Purpose: a level whose row gives none keeps the figure of the latest row below it that does (level 4 reads level 3's).
  it('keeps the last figure given at or below the level', () => {
    const figures = characterFigures(settingOf(lanternWarden()), warden(4), [acField]);
    expect(figures.ac([]).lines[0]).toBe('Unarmoured, Lantern Warden level 4: 12');
    expect(characterFigures(settingOf(lanternWarden()), warden(2), [acField]).ac([]).lines[0]).toBe('Unarmoured, Lantern Warden level 2: 11');
  });

  // Purpose: a figure written for each direction (`{ ac, aac }`) is read in the campaign's: ascending reads `aac`;
  // descending reads `ac`, takes the bonuses off and says lower is better.
  it('reads a figure for each direction in the campaign’s direction', () => {
    const both = lanternWarden({}, (n) => ({ ac: 20 - n, aac: n }));
    expect(characterFigures(settingOf(both), warden(5), [acField]).ac([]).lines[0]).toBe('Unarmoured, Lantern Warden level 5: 13');
    const down = characterFigures(settingOf(both, { unarmouredAC: 9, style: 'descending' }), warden(5), [acField]).ac([shield]);
    expect(down.value).toBe(5);
    expect(down.lines).toEqual(['Unarmoured, Lantern Warden level 5: 7', 'Reed shield: −1', 'Stone kin: −1', 'Lower is better.', CLASS_AC_USED]);
  });

  // Purpose: a figure the campaign's direction can't read as a whole number is never guessed at: the setting's figure
  // stands, with its plain row.
  it('falls back to the setting’s figure when the class’s has no whole number for this direction', () => {
    for (const odd of [{ ac: 7 }, 12.5, '13']) {
      const worked = characterFigures(settingOf(lanternWarden({}, () => odd)), warden(5), [acField]).ac([]);
      expect(worked.value).toBe(11);
      expect(worked.lines).toEqual(['Unarmoured: 10', 'Stone kin: +1']);
    }
  });

  // Purpose: at creation, nothing worn, the AC filled in and its breakdown read the class's figure as the sheet does,
  // even where the setting gives no unarmoured figure of its own.
  it('fills creation’s AC from the class’s figure', () => {
    const setting = settingOf(lanternWarden(), { style: 'ascending' });
    const draft = { level: 1, classRef: 'lantern-warden', raceRef: 'stone-kin' };
    const bonuses = characterAcBonuses(setting, draft);
    const classAc = characterClassAc(setting, draft);
    expect(withCreationAc(setting, {}, [acField], bonuses, classAc).ac).toBe(12);
    expect(creationAcLines(setting, {}, [acField], bonuses, classAc)).toEqual(['Unarmoured, Lantern Warden level 1: 11', 'Stone kin: +1', CLASS_AC_USED, 'Your GM checks it at the table.']);
    expect(creationAcParts(setting, {}, (k) => k, bonuses, classAc)).toBe('unarmoured, Stone kin +1');
    expect(withCreationAc(setting, {}, [acField], bonuses, null).ac).toBeUndefined();
  });
});
