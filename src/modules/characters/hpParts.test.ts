// Temporary hit points from more than one source (#2380). Pure: no database.
import { describe, expect, it } from 'vitest';
import type { CharacterRef } from './commands.ts';
import { bonusAfter, bonusHpNow, grantBonusHp, setHp, type BonusHp, type BonusHpEnd, type HpColumns } from './hp.ts';
import { partsOf, readSource } from './hpParts.ts';

const character: CharacterRef = { id: 'wren', campaignId: 'camp', ownerType: 'user', ownerUserId: 'pat', approval: 'approved', archived: false };
const bark = { id: 'bark-hide', name: 'Bark hide' };
const moss = { id: 'moss-hide', name: 'Moss hide' };

/** What a row holds, read as a screen reads it. */
const read = (columns: Partial<HpColumns> | Record<string, unknown>): BonusHp | null =>
  bonusHpNow({ bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null, ...columns } as Parameters<typeof bonusHpNow>[0], 0);
const grant = (held: BonusHp | null, source: { id?: string; name: string }, amount: number, ends: BonusHpEnd): BonusHp =>
  read((grantBonusHp.change!({ character, amount, source, ends, held })!.payload as { columns: Record<string, unknown> }).columns)!;
const left = (bonus: BonusHp | null) => (bonus ? partsOf(bonus.amount, bonus.source).map((part) => [part.name, part.amount]) : []);

describe('temporary hit points from more than one source', () => {
  // Purpose: 3 by hand and 4 from an ability give 7, and all of them end when the newest ability's do.
  it('an ability adds to points by hand, and its end is the end of all', () => {
    const both = grant(bonusAfter(null, 3), bark, 4, 'rest');
    expect(both).toMatchObject({ amount: 7, untilRest: true, endsAt: null, source: bark });
    expect(left(both)).toEqual([['Bark hide', 4], ['by hand', 3]]);
    const timed = grant(both, moss, 2, { atClock: 600 });
    expect(timed).toMatchObject({ amount: 9, untilRest: false, endsAt: 600, source: moss });
  });

  // Purpose: the same ability used again replaces only its own points; what others gave stays.
  it('the same ability again replaces only its own points', () => {
    const both = grant(bonusAfter(null, 3), bark, 4, 'rest');
    expect(left(grant(both, bark, 6, 'rest'))).toEqual([['Bark hide', 6], ['by hand', 3]]);
    expect(grant(grant(null, bark, 4, 'rest'), bark, 2, 'rest')).toEqual({ amount: 2, source: bark, untilRest: true, endsAt: null });
  });

  // Purpose: points added by hand to an ability's keep its source and its end on the row; only the amount and the parts are written.
  it('points by hand join an ability’s', () => {
    const held = grant(null, bark, 4, { atClock: 600 });
    const { columns } = setHp.change!({ character, hpCurrent: 5, bonusLeft: 6, held })!.payload as { columns: HpColumns };
    expect(columns).toEqual({ hp_current: 5, bonus_hp: 6, bonus_hp_source: { ...bark, parts: [{ name: 'by hand', amount: 2 }, { ...bark, amount: 4 }] } });
    expect(bonusAfter(held, 6)).toEqual({ amount: 6, source: columns.bonus_hp_source, untilRest: false, endsAt: 600 });
    // A second time by hand: one part by hand, not two.
    expect(left(bonusAfter(bonusAfter(held, 6), 7))).toEqual([['by hand', 3], ['Bark hide', 4]]);
  });

  // Purpose: damage lowers only the total on the row (the database's own does too): the newest source's points go first,
  // and a new use of the ability then replaces just what it has left.
  it('damage takes the newest source’s points first', () => {
    const both = grant(bonusAfter(null, 3), bark, 4, 'rest');
    const { columns } = setHp.change!({ character, hpCurrent: 5, bonusLeft: 5, held: both })!.payload as { columns: HpColumns };
    expect(columns).toEqual({ hp_current: 5, bonus_hp: 5 });
    const hit = read({ bonus_hp: 5, bonus_hp_source: both.source, bonus_hp_until_rest: true });
    expect(left(hit)).toEqual([['Bark hide', 2], ['by hand', 3]]);
    expect(left(grant(hit, bark, 6, 'rest'))).toEqual([['Bark hide', 6], ['by hand', 3]]);
    expect(left(read({ bonus_hp: 2, bonus_hp_source: both.source }))).toEqual([['by hand', 2]]);
  });

  // Purpose: a total kept before the parts were, and a list the app can't read, are one part: their source's.
  it('a total with no list of parts is one part', () => {
    const old = read({ bonus_hp: 4, bonus_hp_source: bark, bonus_hp_until_rest: true })!;
    expect(old).toEqual({ amount: 4, source: bark, untilRest: true, endsAt: null });
    expect(left(old)).toEqual([['Bark hide', 4]]);
    expect(left(grant(old, moss, 2, null))).toEqual([['Moss hide', 2], ['Bark hide', 4]]);
    for (const parts of [[], 'four', [null], [{ name: 'Bark hide', amount: 'four' }], [{ name: 'Bark hide', amount: 0 }]]) expect(readSource({ ...bark, parts })).toEqual(bark);
  });

  // Purpose: an ability is the same one by its name, whatever its id: a pack update can move its place in the list, which
  // its id holds.
  it('an ability whose id moved is still the same one', () => {
    for (const was of [{ id: 'kindred:1:Bark hide', name: 'Bark hide' }, { name: 'Bark hide' }]) expect(left(grant(grant(null, was, 4, null), bark, 2, null))).toEqual([['Bark hide', 2]]);
  });
});
