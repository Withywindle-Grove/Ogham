// What the weapon skills step offers a race (#2638): the class's weapons less those the race may not use, read by the
// equip check's own test. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { equipBlocks, weaponRulesIn } from '../modules/inventory/equipWarnings.ts';
import type { Value } from '../modules/library/expression.ts';
import { settingOfEntries } from '../testing/settingFixture.ts';
import { weaponSetup } from './weaponSetup.ts';

const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => ({ kind, packId: 'pack-fen', packEntryId: id, name, data: { id, name, ...data }, alsoIn: [], preferred: false });
const weapon = (id: string, name: string, tags: string[], category = 'weapon') => entry('item', id, name, { category, weapon: { damage: 'd8' }, weaponTags: tags });

const all = [
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    weaponProficiency: { option: 'drill', byCategory: { martial: { start: 2, gainEvery: 3, penalty: -2 } } },
    weaponRules: [{ category: 'Thunder', classCategories: ['martial'], bars: { races: ['bog-folk'] }, note: 'Too loud for the bog.' }],
  }),
  entry('option', 'drill', 'Drill', { default: 'on', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] }),
  entry('race', 'stone-kin', 'Stone kin', { weaponsAllowed: { mode: 'any', exclude: ['reed-cleaver', 'bog-sling', 'tar-pot'], note: 'Too short.' } }),
  entry('race', 'bog-folk', 'Bog folk', {}),
  entry('class', 'lantern-warden', 'Lantern Warden', { weaponProficiencyCategory: 'martial', weaponsAllowed: { mode: 'tags', allowTags: ['Melee', 'Thunder'] } }),
  // A kindred-class: it stands for the race, and its own limits replace the race's (cs-4).
  entry('class', 'stone-kin-calling', 'Stone kin calling', { weaponProficiencyCategory: 'martial', race: 'stone-kin', weaponsAllowed: { mode: 'any' } }),
  weapon('reed-spear', 'Reed spear', ['Melee']),
  weapon('reed-cleaver', 'Reed cleaver', ['Melee']),
  weapon('bog-sling', 'Bog sling', ['Missile']),
  weapon('thunder-tube', 'Thunder tube', ['Thunder']),
  weapon('tar-pot', 'Tar pot', ['Melee'], 'gear'),
];
const setting = settingOfEntries(all, {});
const setup = (klass: string, race: string | null) => weaponSetup(setting, klass, race, 1)!;
const ids = (list: readonly { packEntryId: string }[]) => list.map((w) => w.packEntryId).sort();
const offered = (s: ReturnType<typeof setup>) => ids(s.groups.flatMap((g) => g.items));

describe('the weapon skills step and the race (#2638)', () => {
  // Purpose: a race's own limit takes a weapon off the list, with the race's name and the pack's words; without a race
  // nothing goes. A weapon both refuse counts for both, so the sheet can still say the class's cost. The tar pot is gear,
  // no weapon (#2638, point 2): it is in no list, though the race refuses it.
  it('a race’s weapon limit takes the weapon off the list and names the race', () => {
    const plain = setup('lantern-warden', null);
    expect(offered(plain)).toEqual(['reed-cleaver', 'reed-spear', 'thunder-tube']);
    expect(plain.raceRefused).toBeNull();
    const stone = setup('lantern-warden', 'stone-kin');
    expect(offered(stone)).toEqual(['reed-spear', 'thunder-tube']);
    expect(ids(stone.restricted)).toEqual(['bog-sling']);
    expect([stone.raceRefused!.name, stone.raceRefused!.note, ids(stone.raceRefused!.weapons)]).toEqual(['Stone kin', 'Too short.', ['bog-sling', 'reed-cleaver']]);
  });

  // Purpose: a rules set's weapon rule may bar a race (pp-11); the step reads that bar as wielding does.
  it('a weapon rule that bars the race takes its weapons off the list', () => {
    const bog = setup('lantern-warden', 'bog-folk');
    expect(offered(bog)).toEqual(['reed-cleaver', 'reed-spear']);
    expect(ids(bog.raceRefused!.weapons)).toEqual(['thunder-tube']);
  });

  // Purpose: a kindred-class plays its race without the race's own limits (cs-4), so the step must not bring them back.
  it('a kindred-class is not held to its race’s own limit', () => {
    const kin = setup('stone-kin-calling', 'stone-kin');
    expect(offered(kin)).toContain('reed-cleaver');
    expect(kin.raceRefused).toBeNull();
  });

  // Purpose: a pick and a weapon in hand agree on what each race may use, the race's own limit and a rule's bar alike.
  it.each(['stone-kin', 'bog-folk'])('refuses %s exactly the weapons that the equip check refuses it', (race) => {
    const as = (id: string) => all.find((e) => e.packEntryId === id)!.data as Value;
    // A class with no limit of its own, so that every block is the race's.
    const character: Value = { class: { id: 'any', name: 'Any' }, race: as(race) };
    const refused = all.filter((e) => e.kind === 'item' && equipBlocks(character, e.data as Value, weaponRulesIn(setting)).length > 0);
    expect(refused.length).toBeGreaterThan(0);
    expect(ids(setup('lantern-warden', race).raceRefused!.weapons)).toEqual(ids(refused));
  });
});
