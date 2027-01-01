// The Pack's equip check for magic armour (area 3 re-check, item 3; docs/plans/m5b-review-area-3.md): the line's
// chosen base, or before one is chosen the bases it offers, come from the setting's items. Invented setting.
import { describe, expect, it } from 'vitest';
import type { Value } from '../modules/library/expression.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { raceDataAsPlayed } from '../modules/characters/creation.ts';
import { workOutAc } from '../modules/characters/play.ts';
import { blankMake, checkMake, madeEdits, type MakeValues } from '../modules/inventory/makeItem.ts';
import { arrivingMarks, NO_OWN_EFFECTS, type OwnEffects } from '../modules/inventory/thingConditions.ts';
import { asItem, type EquipContext } from './equipAsItem.ts';
import { equipCheckWith } from './EquipWarning.tsx';
import { wornGearOf } from './wornGear.ts';

const items: Record<string, Value> = {
  'quilted-coat': { id: 'quilted-coat', name: 'Quilted coat', slot: 'armour', armourType: 'quilted' },
  'iron-scale': { id: 'iron-scale', name: 'Iron scale', slot: 'armour', armourType: 'iron-scale' },
};
const context = (types: string[]): EquipContext => ({
  hooks: [],
  character: { name: 'Moss', class: { name: 'Bog mage', armourAllowed: { types, shields: false } } },
  item: (id) => items[id] ?? null,
});
const mistMail = (baseArmourId: string | null) =>
  ({
    id: 'line-1',
    name: 'Mist mail',
    sourceEntryId: 'mist-mail',
    baseArmourId,
    equipped: false,
    details: { slot: 'armour', armourType: 'chosen', armour: { magicBonus: 1, baseArmour: { choose: ['quilted-coat', 'iron-scale'] } } },
  }) as unknown as InventoryLine;

describe('equip checks on magic armour with a base to choose', () => {
  // Purpose: a class allowed no armour is blocked from chosen-type magic armour, whether its base is chosen or not.
  it('blocks a class allowed no armour, base chosen or not', () => {
    expect(equipCheckWith(context([]), mistMail('quilted-coat'), []).blocked).toEqual(["Bog mage can't use Mist mail."]);
    expect(equipCheckWith(context([]), mistMail(null), []).blocked).toEqual(["Bog mage can't use Mist mail."]);
  });

  // Purpose: an item already on, in a slot named like something every object inherits, is still found in the way (#1599).
  it('finds the item on in a slot named "constructor"', () => {
    const on = { ...mistMail(null), id: 'line-2', equipped: true, details: { slot: 'constructor' } } as InventoryLine;
    expect(Object.keys(equipCheckWith(null, mistMail(null), [on]).equipped)).toEqual(['constructor']);
  });

  // Purpose: with a base chosen, the class's armour types are checked against that base.
  it('checks the chosen base against the class', () => {
    expect(equipCheckWith(context(['quilted']), mistMail('quilted-coat'), []).blocked).toEqual([]);
    expect(equipCheckWith(context(['quilted']), mistMail('iron-scale'), []).blocked).toEqual(["Bog mage can't use Mist mail."]);
  });

  // Purpose: without the setting's items (no context lookup), the line is read as before: "chosen" passes.
  it('asItem without a lookup leaves the line as it is', () => {
    expect(asItem(mistMail('iron-scale'))).not.toHaveProperty('chosenBase');
  });
});

describe('made armour on its wearer (#2229)', () => {
  const ac = (details: Record<string, unknown>) => {
    const coat = { id: 'line-1', name: 'Reed coat', version: 1, equipped: true, details } as unknown as InventoryLine;
    return workOutAc({ rulesSets: [{ attack: { style: 'ascending', unarmouredAC: 10 } }], chosenStyle: null, worn: wornGearOf([coat], null), filled: {}, abilityName: (k) => k }).value;
  };
  const formOf = (over: Partial<MakeValues>) => {
    const made = checkMake({ ...blankMake('Reed coat'), type: 'armour', ...over }, { mode: 'coin', denominations: [], ascending: true, categories: new Map(), named: [] });
    if (!made.ok) throw new Error(made.problem);
    return made;
  };

  // Purpose: armour made on the form, with no modifier, gives its armour class to its wearer; made with no figure, it
  // changes nothing.
  it('gives the armour class typed on the form', () => {
    expect(ac(formOf({ armourClass: '13' }).item.details!)).toBe(13);
    expect(ac(formOf({}).item.details!)).toBe(10);
  });

  // Purpose: armour made before this keeps the figures it gave (none) until the GM's Edit saves it, and counts from then on.
  it('leaves armour made before as it was, until the GM edits it', () => {
    const before = { armour: { aac: 13 } };
    expect(ac(before)).toBe(10);
    expect(ac(madeEdits({ weightCoin: 1, slots: null, details: before }, formOf({ armourClass: '13' }), { mode: 'coin' }).details!)).toBe(13);
  });
});

describe('a person’s own modifier on worn gear (#2229)', () => {
  // Purpose: made armour counts for armour class once it is worn, and its modifier with it, by both names; a worn or held
  // thing that is no armour counts for its modifier alone; one with another effect does not. Fails if only stored.
  it('changes armour class, of made armour and of any worn thing', () => {
    const worn = (effects: Partial<OwnEffects>, over: Partial<MakeValues>) => {
      const modifiers = [{ kind: 'custom' as const, name: 'Keen', words: '', effects: { ...NO_OWN_EFFECTS, ...effects } }];
      const made = checkMake({ ...blankMake(), ...over, modifiers }, { mode: 'coin', denominations: [], ascending: over.armourClass !== '6', categories: new Map(), named: [] });
      if (!made.ok) throw new Error(made.problem);
      return { ...made.item, id: made.item.name, version: 1, equipped: true, conditions: arrivingMarks(made.item.details!) } as unknown as InventoryLine;
    };
    const ac = (lines: InventoryLine[], style = 'ascending') =>
      workOutAc({ rulesSets: [{ attack: { style, unarmouredAC: 10 } }], chosenStyle: null, worn: wornGearOf(lines, null), filled: {}, abilityName: (k) => k });
    const coat = worn({ ac: 2 }, { name: 'Reed coat', type: 'armour', armourClass: '13' });
    expect(ac([coat])).toMatchObject({ value: 15, lines: ['Reed coat: 13', 'Reed coat, Keen: +2'] });
    const withRing = ac([coat, worn({ ac: 1 }, { name: 'Bone ring' })]);
    expect(withRing.value).toBe(16);
    expect(withRing.lines).toContain('Bone ring, Keen: +1');
    expect(ac([coat, worn({ attack: 5 }, { name: 'Bone ring' })]).value).toBe(15);
    // Where a low armour class is the good one, a plus still helps its wearer.
    expect(ac([worn({ ac: 2 }, { name: 'Reed coat', type: 'armour', armourClass: '6' })], 'descending').value).toBe(4);
  });
});

// A magic twin read through its base, and gear by its category (pp-5, pp-6; ticket #621). Invented setting.
describe('the line as the equip check reads it: its base and its category', () => {
  const knife: Value = { id: 'knife', name: 'Knife', category: 'weapon', slot: 'hand', weaponTags: ['Melee'] };
  const wardenContext: EquipContext = {
    hooks: [],
    character: { name: 'Moss', class: { name: 'Lantern Warden', weaponsAllowed: { mode: 'list', ids: ['knife'] } } },
    item: (id) => (id === 'knife' ? knife : null),
  };
  const weaponLine = (name: string, sourceEntryId: string, category: string, details: Record<string, unknown>) =>
    ({ id: `line-${sourceEntryId}`, name, sourceEntryId, category, baseArmourId: null, equipped: false, details }) as unknown as InventoryLine;

  // Purpose: a line whose item names a base the setting has carries that base, so the class's list naming the base
  // passes it; a base the setting lacks adds nothing, and the line is read on its own.
  it('carries the base the setting has, and nothing for a base it lacks', () => {
    const moonKnife = weaponLine('Moon knife', 'moon-knife', 'magic-weapon', { slot: 'hand', baseId: 'knife', weapon: { damage: '1d4' }, weaponTags: ['Silver'] });
    expect(asItem(moonKnife, wardenContext)).toMatchObject({ id: 'moon-knife', base: knife });
    expect(equipCheckWith(wardenContext, moonKnife, []).blocked).toEqual([]);
    const lostBlade = weaponLine('Lost blade', 'lost-blade', 'magic-weapon', { slot: 'hand', baseId: 'gone', weapon: { damage: '1d6' }, weaponTags: ['Melee'] });
    expect(asItem(lostBlade, wardenContext)).not.toHaveProperty('base');
    expect(equipCheckWith(wardenContext, lostBlade, []).blocked).toEqual(["Lantern Warden can't use Lost blade."]);
  });

  // Purpose: the category comes from the item, or from the line's copy when the item carries none, so a torch on a
  // line filed as gear is never refused by the class's list.
  it("reads the line's category when the item carries none", () => {
    const torch = weaponLine('Pitch torch', 'pitch-torch', 'gear', { slot: 'hand', weapon: { damage: '1d4' }, weaponTags: ['Melee'] });
    expect(asItem(torch)).toMatchObject({ category: 'gear' });
    expect(equipCheckWith(wardenContext, torch, []).blocked).toEqual([]);
  });
});

// A kindred's own armour in place of another (`armourSubstitutes`; ticket #2676). Invented setting.
describe('armour a kindred wears in place of another (#2676)', () => {
  const setting: Record<string, Value> = {
    'iron-scale': { id: 'iron-scale', name: 'Iron scale', slot: 'armour', armourType: 'medium' },
    'reed-mail': { id: 'reed-mail', name: 'Reed mail', slot: 'armour', armourType: 'light' },
    'quilted-coat': { id: 'quilted-coat', name: 'Quilted coat', slot: 'armour', armourType: 'light' },
    'bog-iron-coat': { id: 'bog-iron-coat', name: 'Bog-iron coat', slot: 'armour', armourType: 'heavy' },
    'slab-coat': { id: 'slab-coat', name: 'Slab coat', slot: 'armour', armourType: 'slab' },
  };
  // An id the setting gave up for a new one ("old-reed-mail" is now "reed-mail"), as the setting's look-up reads it.
  const renamed: Record<string, string> = { 'old-reed-mail': 'reed-mail' };
  const mireKin = { id: 'mire-kin', name: 'Mire-kin', armourSubstitutes: { 'iron-scale': 'reed-mail', 'bog-iron-coat': 'slab-coat' } };
  const knight = { name: 'Reed Knight', armourAllowed: { types: ['medium'], shields: true } };
  const contextOf = (race: Value, klass: Value = knight, formId: Value = null): EquipContext => ({
    hooks: [],
    character: { name: 'Wren', class: klass, race, formId },
    item: (id) => setting[renamed[id] ?? id] ?? null,
  });
  const worn = (sourceEntryId: string | null, name: string, details: Record<string, unknown>, baseArmourId: string | null = null) =>
    ({ id: 'line-1', name, sourceEntryId, category: 'armour', baseArmourId, equipped: false, details }) as unknown as InventoryLine;
  const plain = (id: string) => worn(id, String((setting[id] as Record<string, Value>).name), setting[id] as Record<string, unknown>);
  const blocked = (context: EquipContext, line: InventoryLine) => equipCheckWith(context, line, []).blocked;

  // Purpose: a class that may wear the armour replaced may wear what this kindred gets for it; other light armour stays refused.
  it('lets a class wear the substitute of an armour it may wear, and no other armour of that type', () => {
    expect(blocked(contextOf(mireKin), plain('reed-mail'))).toEqual([]);
    expect(blocked(contextOf(mireKin), plain('quilted-coat'))).toEqual(["Reed Knight can't use Quilted coat."]);
  });

  // Purpose: the same class of another kindred, or of none, is refused the same armour.
  it('refuses the same armour to another kindred', () => {
    expect(blocked(contextOf({ id: 'stone-kin', name: 'Stone kin' }), plain('reed-mail'))).toEqual(["Reed Knight can't use Reed mail."]);
    expect(blocked(contextOf(null), plain('reed-mail'))).toEqual(["Reed Knight can't use Reed mail."]);
  });

  // Purpose: each substitute stands for its own armour only: a class refused the armour replaced is refused its substitute.
  it('refuses the substitute of an armour the class may not wear', () => {
    expect(blocked(contextOf(mireKin), plain('slab-coat'))).toEqual(["Reed Knight can't use Slab coat."]);
    expect(blocked(contextOf(mireKin, { name: 'Bog mage', armourAllowed: { types: [], shields: false } }), plain('reed-mail'))).toEqual(["Bog mage can't use Reed mail."]);
  });

  // Purpose: the substitute only adds: a class that may wear the substitute's own type keeps it, whatever it stands for.
  it('takes nothing from a class that may wear the substitute itself', () => {
    expect(blocked(contextOf(mireKin, { name: 'Reed Scout', armourAllowed: { types: ['light'], shields: false } }), plain('reed-mail'))).toEqual([]);
  });

  // Purpose: magic armour made on the substitute counts as it, by its `baseId` and by the base chosen when it is found;
  // on another base it does not; before a base is chosen, one base that fits is enough.
  it('reads magic armour through its base', () => {
    const chosen = { slot: 'armour', armourType: 'chosen', armour: { magicBonus: 1, baseArmour: { choose: ['quilted-coat', 'reed-mail'] } } };
    const moonMail = worn('moon-mail', 'Moon mail', { slot: 'armour', armourType: 'light', baseId: 'reed-mail' });
    expect(blocked(contextOf(mireKin), moonMail)).toEqual([]);
    expect(blocked(contextOf({ name: 'Stone kin' }), moonMail)).toHaveLength(1);
    expect(blocked(contextOf(mireKin), worn('mist-mail', 'Mist mail', chosen, 'reed-mail'))).toEqual([]);
    expect(blocked(contextOf(mireKin), worn('mist-mail', 'Mist mail', chosen, 'quilted-coat'))).toHaveLength(1);
    expect(blocked(contextOf(mireKin), worn('mist-mail', 'Mist mail', chosen))).toEqual([]);
    expect(blocked(contextOf({ name: 'Stone kin' }), worn('mist-mail', 'Mist mail', chosen))).toHaveLength(1);
  });

  // Purpose: a line stored under an item's old id, and a kindred's list that still names the old id, both still count.
  it('follows an item the setting has renamed', () => {
    expect(blocked(contextOf(mireKin), worn('old-reed-mail', 'Reed mail', setting['reed-mail'] as Record<string, unknown>))).toEqual([]);
    expect(blocked(contextOf({ name: 'Mire-kin', armourSubstitutes: { 'iron-scale': 'old-reed-mail' } }), plain('reed-mail'))).toEqual([]);
  });

  // Purpose: a kindred-class that replaces its kindred's rules (cs-4) drops the kindred's list, so nothing is let through.
  it('gives nothing to a class that replaces its kindred’s rules', () => {
    const kindredClass = { ...knight, race: 'mire-kin', replacesRaceTraits: true };
    const played = raceDataAsPlayed(mireKin, 'mire-kin', kindredClass) as Value;
    expect(blocked(contextOf(played, kindredClass), plain('reed-mail'))).toEqual(["Reed Knight can't use Reed mail."]);
  });

  // Purpose: a class's form with its own armour limits decides by those, for the substitute as for any armour.
  it("reads the current form's own limits", () => {
    const phaseKin: Value = { ...knight, forms: [{ id: 'dawn', name: 'Dawn' }, { id: 'dusk', name: 'Dusk', armourAllowed: { types: [], shields: false } }] };
    expect(blocked(contextOf(mireKin, phaseKin, 'dawn'), plain('reed-mail'))).toEqual([]);
    expect(blocked(contextOf(mireKin, phaseKin, 'dusk'), plain('reed-mail'))).toEqual(["Reed Knight can't use Reed mail in Dusk."]);
  });

  // Purpose: only the setting's lists say what an armour stands for: a `standsFor` written on the thing itself opens nothing.
  it('takes no word from the thing itself', () => {
    const boastful = worn('boast-coat', 'Boast coat', { slot: 'armour', armourType: 'light', standsFor: [setting['iron-scale']] });
    expect(blocked(contextOf(mireKin), boastful)).toEqual(["Reed Knight can't use Boast coat."]);
  });

  // Purpose: a setting's own hook that repeats the class's armour rule asks nothing about the substitute, so it goes on unasked.
  it("is not asked about by a setting's hook that repeats the class's rule", () => {
    const hook = { id: 'warn-armour', kind: 'warn', when: 'equip', test: 'item.slot == "armour" and not allows(character.class.armourAllowed, item)', message: 'Not your armour.' };
    expect(equipCheckWith({ ...contextOf(mireKin), hooks: [hook] }, plain('reed-mail'), [])).toMatchObject({ blocked: [], warnings: [], skipped: [] });
  });

  // Purpose: the substitute may be worn, and still stops casting where the class's rule names its own type.
  it('leaves a stop on casting as it is', () => {
    const kindler = { ...knight, spellcasting: { castingType: 'divine', blockedBy: { armour: ['light'] } } };
    const check = equipCheckWith(contextOf(mireKin, kindler), plain('reed-mail'), []);
    expect(check.blocked).toEqual([]);
    expect(check.stopsCasting).not.toBeNull();
  });
});

// Gear rules that depend on the user (#2651, #2643); the rest of them: gearByUser.test.ts. Invented setting.
describe('the equip check and the character’s own rules', () => {
  const held = (id: string, details: Record<string, unknown>, equipped = false) =>
    ({ id: `line-${id}`, name: id, category: String(details.category), details, sourceEntryId: id, baseArmourId: null, equipped }) as unknown as InventoryLine;

  // Purpose: a warning of the setting that counts hands reads the character's own number, so it does not warn for nothing.
  it('gives a setting’s warning the hands the kindred needs', () => {
    const maul = held('great-maul', { slot: 'hand', hands: 2, category: 'weapon', weapon: { damage: '1d10' } });
    const shield = held('reed-shield', { slot: 'shield', category: 'armour' }, true);
    const hooks = [{ id: 'shield-hand', kind: 'warn', when: 'equip', test: 'item.hands == 2 and equipped.shield != null', message: 'No hand left.' }];
    const warned = (race: Value) => equipCheckWith({ hooks, character: { class: {}, race } }, maul, [shield]).warnings.length;
    expect([warned({}), warned({ id: 'hill-folk', handsAllowed: [{ items: ['great-maul'], hands: 1 }] })]).toEqual([1, 0]);
  });

  // Purpose: with the option on the equip check lets the armour on; off, or against a form's own limit, it still refuses.
  it('opens armour the class does not allow, never a form’s own limit', () => {
    const warden = { name: 'Lantern Warden', armourAllowed: { types: ['light'], shields: false } };
    const coat = held('bog-iron-coat', { slot: 'armour', category: 'armour', armourType: 'heavy', armour: { ac: 5 } });
    const blocked = (character: Record<string, Value>) => equipCheckWith({ hooks: [], character: { class: warden, race: null, ...character } }, coat, []).blocked.length;
    expect(blocked({})).toBe(1);
    expect(blocked({ armourOpen: true })).toBe(0);
    const heron = { ...warden, forms: [{ id: 'heron', name: 'Heron', armourAllowed: { types: [], shields: false } }] };
    expect(blocked({ class: heron, formId: 'heron', armourOpen: true })).toBe(1);
  });
});
