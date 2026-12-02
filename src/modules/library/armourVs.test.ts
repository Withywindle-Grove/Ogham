// Armour worth more against one kind of attack, and barding (spec setting-format, A-D4, A-D8; ruling lb-23, C-F3,
// C-F8; 11 G-122): `armour.vs: [{ against, bonus }]` and `armour.for: "mount"` are read and kept on the item as data;
// no reader adds `vs` to a figure, and nothing applies `for` until mounts (M9). Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readPackJson } from './packFile.ts';
import { workOutAc, type WornGear } from '../characters/play.ts';

const pack = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-kit', name: 'Fen kit', kind: 'homebrew' },
  items: [
    { id: 'reed-mail', name: 'Reed mail', slot: 'armour', armour: { base: 13, vs: [{ against: 'missiles', bonus: 2 }] } },
    { id: 'reed-barding', name: 'Reed barding', armour: { base: 13, for: 'mount' } },
  ],
});

const itemData = (id: string) => {
  const read = readPackJson(pack);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries.find((e) => e.kind === 'item' && e.packEntryId === id)!.data as Record<string, unknown>;
};

describe('armour.vs and armour.for (A-D4, A-D8)', () => {
  // Purpose: the reader keeps an item's armour.vs and armour.for as the pack writes them.
  it('keeps both on the item', () => {
    expect(itemData('reed-mail').armour).toEqual({ base: 13, vs: [{ against: 'missiles', bonus: 2 }] });
    expect(itemData('reed-barding').armour).toEqual({ base: 13, for: 'mount' });
  });

  // Purpose: a character wearing armour with armour.vs has the same armour class as with the same armour without it:
  // the bonus holds only against one kind of attack, so the everyday figure leaves it out.
  it('never adds armour.vs to the armour class', () => {
    const rulesSets = [{ attack: { style: 'ascending', unarmouredAC: { ascending: 10 } } }];
    const wearing = (armour: unknown): WornGear[] => [{ name: 'Reed mail', slot: 'armour', armour }];
    const ac = (armour: unknown) => workOutAc({ rulesSets, chosenStyle: null, worn: wearing(armour), filled: {}, abilityName: (a) => a });
    const withVs = ac(itemData('reed-mail').armour);
    expect(withVs.value).toBe(13);
    expect(withVs).toEqual(ac({ base: 13 }));
  });
});
