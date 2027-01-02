// The highest level of a character and its line (#2635; page 124, 124-2a to 2c). Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { highestLevelOf, tableToHighest } from './highestLevel.ts';

const warden = { klass: { maxLevel: 12 } as Record<string, unknown>, classIds: ['lantern-warden'], className: 'Lantern Warden', raceName: 'Bog folk' };
const bog = (limit: unknown) => ({ classMaxLevels: { 'lantern-warden': limit } });

describe('highestLevelOf', () => {
  // Purpose (124-2a): the kindred's limit, lower than the class's last level, names both.
  it("says the kindred's limit where it is lower", () => {
    expect(highestLevelOf({ ...warden, race: bog(8) })).toEqual({ level: 8, by: 'kindred', words: 'Level 8 is the highest for a Bog folk Lantern Warden.' });
  });

  // Purpose (124-2b; clw-4): with no limit of the kindred, or one at or over it, the class's last level stands, and is the class's.
  it.each([[null], [12], [15]])("says the class's last level with a kindred's limit of %s", (limit) => {
    expect(highestLevelOf({ ...warden, race: bog(limit) })).toEqual({ level: 12, by: 'class', words: 'Level 12 is the highest for a Lantern Warden.' });
  });

  // Purpose (clw-3, clw-4): a character the GM took over the kindred's limit still can't go over the class's last level.
  it("gives the class's last level once a character over the kindred's limit is there", () => {
    expect(highestLevelOf({ ...warden, race: bog(8) }, 11)?.by).toBe('kindred');
    expect(highestLevelOf({ ...warden, race: bog(8) }, 12)).toMatchObject({ level: 12, by: 'class' });
  });

  // Purpose: a kindred's table that names the class by its id from before a rename still sets its limit.
  it("finds the kindred's limit under an old id of the class", () => {
    expect(highestLevelOf({ ...warden, classIds: ['lamp-warden', 'lantern-warden'], race: bog(8) })).toMatchObject({ level: 8, by: 'kindred' });
  });

  // Purpose: a pack that says neither sets no highest level; a name that begins with a vowel takes "an".
  it('is null when nothing sets one, and says "an" before a vowel', () => {
    expect(highestLevelOf({ ...warden, klass: {}, race: null })).toBeNull();
    expect(highestLevelOf({ ...warden, className: 'Eel Cantor', race: null })?.words).toBe('Level 12 is the highest for an Eel Cantor.');
  });
});

describe('tableToHighest', () => {
  // Purpose (124-2c): nothing shows a next level that cannot come; with no highest level the table stays whole.
  it('leaves out the rows over the highest level', () => {
    const table = { levels: [{ level: 7, xp: 1 }, { level: 8, xp: 2 }, { level: 9, xp: 3 }] };
    expect(tableToHighest(table, highestLevelOf({ ...warden, race: bog(8) }))).toEqual({ levels: [{ level: 7, xp: 1 }, { level: 8, xp: 2 }] });
    expect(tableToHighest(table, null)).toBe(table);
  });
});
