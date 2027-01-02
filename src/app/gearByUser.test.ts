// Gear rules that depend on the user: the hands a weapon takes for a kindred or class (#2651), and the option for gear
// the class does not allow (#2643). What the equip check makes of them: EquipWarning.test.ts. Invented content only.
import { describe, expect, it } from 'vitest';
import { characterFigures } from './fromSetting.ts';
import { handsFor, withHandsFor, type EquipContext } from './equipAsItem.ts';
import { wornGearOf } from './wornGear.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { disallowedGearOf } from '../modules/inventory/disallowedGear.ts';
import { handsRuleOf } from '../modules/inventory/handsByUser.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { equipPlan, handsOf } from '../modules/inventory/wieldHands.ts';
import { placeKit } from '../modules/characters/kitPlaces.ts';

const MAUL = { slot: 'hand', hands: 2, category: 'weapon', weaponTags: ['Melee', 'Maul'], weapon: { damage: '1d10' } };
const line = (id: string, details: Record<string, unknown>, more: object = {}) =>
  ({ id: `line-${id}`, name: id, category: String(details.category ?? ''), details, sourceEntryId: id, baseArmourId: null, equipped: false, approval: 'approved', ...more }) as unknown as InventoryLine;
const maul = line('great-maul', MAUL);
const shield = line('reed-shield', { slot: 'shield', category: 'armour' }, { equipped: true });
const context = (character: object, more: Partial<EquipContext> = {}): EquipContext => ({ hooks: [], character: character as never, ...more });
const giants = { id: 'hill-folk', name: 'Hill folk', handsAllowed: [{ items: ['great-maul'], hands: 1 }] };

describe('the hands a weapon takes for its user (#2651)', () => {
  // Purpose: the fault itself: a large kindred takes the two-handed weapon beside a shield, and nothing is put away.
  it('a large kindred holds a two-handed weapon beside a shield', () => {
    const put = (race: object) => {
      const [now, held] = withHandsFor(context({ class: { name: 'Lantern Warden' }, race }), [maul, shield]);
      return equipPlan(now!, [now!, held!]).putAway.map((l) => l.id);
    };
    expect(put({ id: 'bog-folk', name: 'Bog folk' })).toEqual(['line-reed-shield']);
    expect(put(giants)).toEqual([]);
  });

  // Purpose: the kindred's rule is read before the class's; a class's own rule holds where the kindred says nothing.
  it('reads the kindred first, then the class', () => {
    const klass = (hands: number) => ({ name: 'Lantern Warden', handsAllowed: [{ items: ['maul'], hands }] });
    expect(handsFor(context({ class: klass(2), race: giants }), maul)).toBe(1);
    expect(handsFor(context({ class: klass(1), race: { id: 'bog-folk' } }), maul)).toBe(1);
    expect(handsFor(context({ class: {}, race: {} }), maul)).toBeNull();
    expect(handsFor(null, maul)).toBeNull();
  });

  // Purpose: a magic weapon made on the named one goes by its base; a weapon the rule does not name keeps its own hands,
  // and the line keeps its details, so its page still says two-handed and its damage is its own.
  it('finds a weapon by its base, and changes only the hands', () => {
    const item = (id: string) => (id === 'great-maul' ? ({ ...MAUL, id, name: 'Great maul' } as never) : null);
    const at = context({ class: {}, race: giants }, { item });
    const keen = line('keen-maul', { slot: 'hand', baseId: 'great-maul', hands: 2, weapon: { damage: '1d10' } });
    expect(handsFor(at, keen)).toBe(1);
    const [other, held] = withHandsFor(at, [line('long-pole', { ...MAUL, weaponTags: ['Melee'] }), maul]);
    expect([handsOf(other!), other!.handsFor]).toEqual([2, undefined]);
    expect([handsOf(held!), held!.details]).toEqual([1, MAUL]);
  });

  // Purpose: creation's kit puts both in hand at once for such a character.
  it('places a starting kit by it', () => {
    const kit = (hands?: number) => placeKit([{ item: 1, name: 'Great maul', qty: 1, data: MAUL, ...(hands ? { handsFor: hands } : {}) }, { item: 2, name: 'Reed shield', qty: 1, data: { slot: 'shield' } }], () => null).map((p) => p.place);
    expect(kit()).toEqual(['hand', 'carried']);
    expect(kit(1)).toEqual(['hand', 'hand']);
  });

  // Purpose: a rule the app cannot count is passed over, never guessed.
  it('passes over a rule with no whole number of hands', () => {
    expect([{ items: ['maul'], hands: 0 }, { items: ['maul'], hands: 1.5 }, { items: [], hands: 1 }, { hands: 1 }, 'maul'].map(handsRuleOf)).toEqual([null, null, null, null, null]);
  });
});

const RULE = { option: 'odd-gear', attack: -3, armourClass: -1 };
const WARDEN = { name: 'Lantern Warden', armourAllowed: { types: ['light'], shields: false }, weaponsAllowed: { mode: 'tags', allowTags: ['Spear'] } };
const ARMOUR = (type: string, ac: number) => ({ slot: 'armour', category: 'armour', armourType: type, armour: { ac, aac: 20 - ac } });
const coat = line('bog-iron-coat', ARMOUR('heavy', 5), { equipped: true });
const jack = line('reed-jack', ARMOUR('light', 7), { equipped: true });
const buckler = line('reed-shield', { slot: 'shield', category: 'armour', armour: { acBonus: 1 } }, { equipped: true });

describe('the option for gear the class does not allow (#2643)', () => {
  const setting = (choice: string, style = 'descending') =>
    ({
      all: [{ kind: 'class', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: { ...WARDEN, id: 'lantern-warden' } }],
      items: [],
      rulesSets: [{ attack: { style, unarmouredAC: 9, unarmouredAAC: 11 }, disallowedGear: RULE }],
      patches: [],
      options: [{ id: 'odd-gear', name: 'Odd gear', default: choice, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
      choices: { 'odd-gear': choice },
      ruleGroups: [],
      groups: [],
      charges: {},
    }) as unknown as CampaignSetting;
  const ac = (s: CampaignSetting, lines: InventoryLine[]) =>
    characterFigures(s, { level: 1, fields: {}, creation: null, classRef: 'lantern-warden', raceRef: null }, []).ac(wornGearOf(lines, null));

  // Purpose: forbidden armour makes armour class one worse, higher where low is good and lower where high is good, and the
  // pop-up's line names the reason; allowed armour does not.
  it.each([['descending', 1, '+1'], ['ascending', -1, '-1']] as const)('counts the armour class penalty, with its reason, %s', (style, change, said) => {
    const plain = ac(setting('off', style), [coat]);
    const worn = ac(setting('on', style), [coat]);
    expect(worn.value).toBe(plain.value! + change);
    expect(worn.lines.map((l) => l.replace('−', '-'))).toContain(`Not your class’s armour: ${said}`);
    expect(plain.lines.join()).not.toContain('Not your class');
    expect(ac(setting('on', style), [jack]).lines.join()).not.toContain('Not your class');
  });

  // Purpose: forbidden armour and a forbidden shield together count once; a shield alone is named as the reason.
  it('counts once, whatever is worn', () => {
    const both = ac(setting('on'), [coat, buckler]).lines.filter((l) => l.startsWith('Not your class'));
    expect(both).toEqual(['Not your class’s armour: +1']);
    expect(ac(setting('on'), [jack, buckler]).lines).toContain('Not your class’s shield: +1');
  });

  // Purpose: the rule is read only while its option is on, and a number that is no penalty counts as none.
  it('reads the rule only while its option is on', () => {
    expect(disallowedGearOf([{ disallowedGear: RULE }], { 'odd-gear': 'on' })).toEqual({ attack: -3, armourClass: -1 });
    expect(disallowedGearOf([{ disallowedGear: RULE }], { 'odd-gear': 'off' })).toBeNull();
    expect(disallowedGearOf([{ disallowedGear: { attack: -3 } }], {})).toBeNull();
    expect(disallowedGearOf([{ disallowedGear: { ...RULE, attack: 4, armourClass: 'two' } }], { 'odd-gear': 'on' })).toEqual({ attack: 0, armourClass: 0 });
  });

  // Purpose: of two rules sets with the rule the one on top decides, and one on top without it leaves it to the one below.
  it('takes the rule of the top rules set that has one', () => {
    const top = { disallowedGear: { ...RULE, attack: -5 } };
    expect(disallowedGearOf([{ disallowedGear: RULE }, top], { 'odd-gear': 'on' })!.attack).toBe(-5);
    expect(disallowedGearOf([{ disallowedGear: RULE }, {}], { 'odd-gear': 'on' })!.attack).toBe(-3);
  });
});
