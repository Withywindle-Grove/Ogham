// The pack's roll on an ability, handed on with the ability (plf-5, G-236; ticket #251): the readers of a class's, a
// kindred's and a trait-list entry's abilities keep a good `roll` and drop a bad one. Nothing on screen reads it yet
// (ticket #253 draws it). Every name is invented.
import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from './fields.ts';
import { traitsOf } from './bonuses.ts';
import { limitedAbilities, powersWithUses, traitsWithUsesOf } from './playState.ts';
import { traitGroups } from './traitChips.ts';
import { pickedTraitAbilities, traitListsOf, traitSteps } from './traitLists.ts';

const marshBorn = {
  name: 'Marsh-born',
  abilities: [
    { name: 'Water sense', note: 'Hears water behind a wall.', roll: { die: 'd6', target: 2 } },
    { name: 'Marsh sight', note: 'Sees in the reed-dark.' },
    { name: 'Bog footing', note: 'Keeps its feet.', roll: { die: 'd6', target: 5, rollMode: 'equal-or-over' } },
    { name: 'Odd ear', note: 'A roll the app cannot read.', roll: { die: 'd8', target: 3 } },
  ],
};
const warden = {
  name: 'Lantern Warden',
  abilities: [
    { name: 'Lantern oath', note: 'Holds the light.', uses: { count: 1, per: 'day' }, roll: { die: '%', target: 35 } },
    { name: 'Ward of light', fromLevel: 3, note: 'A ward.', roll: { die: 'd6', target: 3 } },
    { name: 'Long watch', uses: { count: 2, per: 'rest' }, roll: '2-in-6' },
  ],
};

const field = (key: string, extra: Partial<FieldDefinition> = {}): FieldDefinition => ({
  id: key,
  campaignId: 'c1',
  key,
  label: key,
  type: 'list',
  choices: [],
  group: '',
  order: 0,
  showOnCard: false,
  hidden: false,
  fill: null,
  required: false,
  from: null,
  ...extra,
});
const herons = {
  kind: 'traitList',
  packEntryId: 'herons',
  name: 'Heron signs',
  data: {
    name: 'Heron signs',
    entries: [
      {
        id: 'grey',
        name: 'Grey heron',
        abilities: [
          { name: 'Still water', note: 'Unseen.', uses: { count: 2, per: 'day' }, roll: { die: 'd6', target: 1 } },
          { name: 'Patience', note: 'Waits.', roll: { die: '%', target: 0 } },
        ],
      },
    ],
  },
};

describe("a class's and a kindred's abilities keep their roll (plf-5)", () => {
  // Purpose: the sheet's traits carry a good roll with the ability, on the kindred's and the class's alike; one
  // without a roll, and one whose roll can't be read, carry none (never a guess).
  it('the traits carry a good roll and drop a bad one', () => {
    const traits = traitsOf(marshBorn, warden, () => true);
    const rolls = Object.fromEntries(traits.map((t) => [t.name, t.roll ?? null]));
    expect(rolls).toEqual({
      'Water sense': { die: 'd6', target: 2 },
      'Marsh sight': null,
      'Bog footing': { die: 'd6', target: 5, rollMode: 'equal-or-over' },
      'Odd ear': null,
      'Lantern oath': { die: '%', target: 35 },
      'Ward of light': { die: 'd6', target: 3 },
      'Long watch': null,
    });
    expect(traits.find((t) => t.name === 'Marsh sight')).not.toHaveProperty('roll');
  });

  // Purpose: the traits' chips (the full sheet's rows) hand the roll on with the trait, the one not gained yet too.
  it("the chips hand the trait's roll on", () => {
    const chips = traitGroups(traitsOf(marshBorn, warden, () => true), { level: 1, race: marshBorn, klass: warden, raceTitle: 'Kindred', classTitle: 'Class' }).flatMap((g) => g.chips);
    const ward = chips.find((c) => c.name === 'Ward of light')!;
    expect(ward.laterLevel).toBe(3);
    expect(ward.trait.roll).toEqual({ die: 'd6', target: 3 });
  });

  // Purpose: an ability with uses (the Player tab's blocks and rows with Use) carries its roll too; a bad one none.
  it('the abilities with uses carry their roll', () => {
    expect(limitedAbilities(warden, marshBorn, 1)).toEqual([
      { name: 'Lantern oath', uses: 1, refill: 'day', note: 'Holds the light.', from: 'class', roll: { die: '%', target: 35 } },
      { name: 'Long watch', uses: 2, refill: 'rest', note: '', from: 'class' },
    ]);
  });
});

describe("a trait-list entry's powers keep their roll (plf-5)", () => {
  const lists = traitListsOf([herons]);
  const steps = traitSteps([field('sign', { from: 'herons' })], lists);

  // Purpose: an entry's power carries a good roll, from the list through the pick to the rows with uses; a target
  // of nought is passed over.
  it('the picked powers carry a good roll and drop a bad one', () => {
    expect(lists[0]!.entries[0]!.abilities).toEqual([
      { name: 'Still water', note: 'Unseen.', uses: { count: 2, per: 'day' }, roll: { die: 'd6', target: 1 } },
      { name: 'Patience', note: 'Waits.' },
    ]);
    const picked = pickedTraitAbilities(steps, { sign: 'grey' });
    expect(picked.map((p) => p.roll ?? null)).toEqual([{ die: 'd6', target: 1 }, null]);
    expect(traitsWithUsesOf(null, null, 1, powersWithUses(picked))).toEqual([
      { name: 'Still water', uses: 2, refill: 'day', note: 'Unseen.', from: 'trait', roll: { die: 'd6', target: 1 } },
    ]);
  });
});
