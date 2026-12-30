// The ways of exploring of a split party's groups, as the database gives them (scene-build SB1; #1663, #1670), on an
// invented dungeon method. What it checks, in plain words:
//   1. what is one for the whole party takes the first group's way; with none read, none;
//   2. what each group has for itself takes the group's own row; a group with no row takes the method's, never another
//      group's; and with no ways read at all, what the caller says;
//   3. the weather goes by whether the place is outdoors, by the answer of each group's own row.
import { describe, expect, it } from 'vitest';
import { firstWay, readGroupSkies, readGroupWays, wayOfGroup } from './exploration.ts';

const delving: Parameters<typeof wayOfGroup>[2] = { id: 'delving', pace: 'turn' };
const ways = readGroupWays([
  { group_number: 2, way: 'wilderness' },
  { group_number: 3, way: null },
]);

describe('the ways as the weather goes by them (#2438)', () => {
  // Purpose 3: each row's own answer is used; a row from before the column gives its way.
  it('turns each group’s way by whether it is outdoors', () => {
    const skies = readGroupSkies([
      { group_number: 1, way: 'dungeon', outdoors: true },
      { group_number: 2, way: 'wilderness', outdoors: false },
      { group_number: 3, way: null, outdoors: null },
      { group_number: 4, way: 'dungeon' },
    ]);
    expect([...skies]).toEqual([[1, 'wilderness'], [2, 'dungeon'], [3, null], [4, 'dungeon']]);
  });
});

describe('the ways of a split party', () => {
  // Purpose 1: one answer for the whole party.
  it('gives the first group’s way for the whole party', () => {
    expect(firstWay(ways)).toBe('wilderness');
    expect(firstWay(null)).toBeNull();
  });

  // Purpose 2: a group with no row is never read as the group beside it.
  it('gives each group its own way, else the method’s', () => {
    expect(wayOfGroup(ways, 2, delving, 'waterborne')).toBe('wilderness');
    expect(wayOfGroup(ways, 1, delving, 'waterborne')).toBe('dungeon');
    expect(wayOfGroup(ways, 3, delving, 'waterborne')).toBe('dungeon');
    expect(wayOfGroup(new Map(), 1, delving, 'waterborne')).toBe('waterborne');
    expect(wayOfGroup(undefined, 1, delving, 'waterborne')).toBe('waterborne');
  });
});
