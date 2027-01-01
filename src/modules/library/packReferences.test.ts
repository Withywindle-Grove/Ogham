// The one walk of a pack's references to other entries (spec setting-format A-D10, ticket #363) and the checker's note
// on a core entry naming a toolkit entry (A-D17, lb-14). Every pack here is invented.
import { describe, expect, it } from 'vitest';
import { coreNamesToolkitNotes, packReferences } from './packReferences.ts';

const short = (file: unknown) => packReferences(file).map((r) => `${r.kind}${r.groupOf ? `:${r.groupOf}` : ''} ${r.pack ? `${r.pack}:` : ''}${r.id} @ ${r.at}`);

describe('the one reference walk', () => {
  // Purpose: the walk finds today's references (a kit line with its oneOf and ifSize swaps, a kit roll's line, a trait
  // list's item and spell, a kindred's startingItems, a pick-many member's group), each with where it sits.
  it("finds today's references", () => {
    const file = {
      startingKits: [
        {
          id: 'warden-kit',
          items: [{ itemId: 'reed-lamp', oneOf: ['peat-brick'], ifSize: { small: { itemId: 'small-lamp' } } }],
          rolls: [{ rows: [{ items: [{ itemId: 'eel-hook' }] }] }],
        },
      ],
      traitLists: [{ id: 'oaths', entries: [{ id: 'heron-oath', items: [{ itemId: 'heron-quill' }], abilities: [{ name: 'Heron call', spellId: 'heron-call' }] }] }],
      races: [{ id: 'mire-kin', startingItems: ['peat-brick'], group: 'kin-races' }],
      classes: [{ id: 'reed-stalker', group: 'kin-classes' }],
    };
    expect(short(file)).toEqual([
      'item reed-lamp @ startingKits: "warden-kit", line 1',
      'item peat-brick @ startingKits: "warden-kit", line 1, oneOf',
      'item small-lamp @ startingKits: "warden-kit", line 1, ifSize',
      'item eel-hook @ startingKits: "warden-kit", roll 1, row 1, line 1',
      'item heron-quill @ traitLists: "oaths", "heron-oath", item 1',
      'spell heron-call @ traitLists: "oaths", "heron-oath", ability "Heron call"',
      'item peat-brick @ races: "mire-kin": startingItems',
      'group:classes kin-classes @ classes: "reed-stalker": group',
      'group:races kin-races @ races: "mire-kin": group',
    ]);
  });

  // Purpose (#2674): the walk finds what a class gives, a choice's things and an option's too, with the path to each.
  it("finds a class's startingItems, inside byOption too", () => {
    const file = { classes: [{ id: 'reed-singer', startingItems: ['peat-brick'], byOption: { 'market=on': { startingItems: ['heron-quill', { itemId: 'fiddle', oneOf: ['pipe'] }] } } }] };
    expect(short(file)).toEqual([
      'item peat-brick @ classes: "reed-singer": startingItems',
      'item heron-quill @ classes: "reed-singer": byOption "market=on", startingItems',
      'item fiddle @ classes: "reed-singer": byOption "market=on", startingItems, line 2',
      'item pipe @ classes: "reed-singer": byOption "market=on", startingItems, line 2, oneOf',
    ]);
    for (const { path, id } of packReferences(file)) expect(path.reduce<unknown>((at, key) => (at as Record<string | number, unknown>)[key], file)).toBe(id);
  });

  // Purpose: the walk, widened, also finds a patch's match.ids (of the kind the patch matches), a holds line's itemId and
  // itemRef (with its pack), and a spell list's spells.
  it('finds a patch, a held thing and a spell list', () => {
    const file = {
      patches: [{ id: 'heavier-lamps', byOption: 'lamps=heavy', match: { kind: 'item', ids: ['reed-lamp', 'eel-lamp'] }, change: { weightCoin: { delta: 1 } } }],
      npcs: [{ id: 'old-wenna', holds: [{ itemId: 'eel-hook' }, { itemRef: 'fen-setting:reed-lamp', qty: 2 }] }],
      spellLists: [{ id: 'list-warden', levels: [{ level: 1, spells: ['mire-grip', 'heron-call'] }] }],
    };
    expect(short(file)).toEqual([
      'item reed-lamp @ patches: "heavier-lamps": match.ids',
      'item eel-lamp @ patches: "heavier-lamps": match.ids',
      'item eel-hook @ npcs: "old-wenna": holds line 1',
      'item fen-setting:reed-lamp @ npcs: "old-wenna": holds line 2',
      'spell mire-grip @ spellLists: "list-warden": level 1',
      'spell heron-call @ spellLists: "list-warden": level 1',
    ]);
  });

  // Purpose: the walk finds the item each of a shop's stock lines names (#2063), by `itemId` or by `itemRef` with its pack,
  // with the path to the words the app reads; a line that names none, or is no line, gives nothing.
  it("finds the items of a shop's stock", () => {
    const file = { shops: [{ id: 'eel-stall', stock: ['reeds', { itemId: 'eel-pie' }, { itemRef: 'fen-setting:reed-lamp', itemId: 'eel-pie' }, { price: { cp: 1 } }] }] };
    expect(short(file)).toEqual(['item eel-pie @ shops: "eel-stall": stock line 2', 'item fen-setting:reed-lamp @ shops: "eel-stall": stock line 3']);
    expect(packReferences(file).map((r) => r.path)).toEqual([['shops', 0, 'stock', 1, 'itemId'], ['shops', 0, 'stock', 2, 'itemRef']]);
    expect(packReferences(file)[0]!.owner).toEqual({ part: 'shops', id: 'eel-stall' });
  });

  // Purpose: each reference carries its path from the file's root and the entry it sits in, so the checker can pass over
  // it when it scans the pack's words, and say which entry holds it.
  it('gives each reference its path and its entry', () => {
    const [ref] = packReferences({ npcs: [{ id: 'old-wenna', holds: [{ itemRef: 'fen-setting:reed-lamp' }] }] });
    expect(ref!.path).toEqual(['npcs', 0, 'holds', 0, 'itemRef']);
    expect(ref!.owner).toEqual({ part: 'npcs', id: 'old-wenna' });
  });

  // Purpose: a patch with no match kind, and anything that isn't a reference's shape, gives nothing; a file that isn't
  // a pack gives nothing.
  it('passes over what is not a reference', () => {
    expect(packReferences({ patches: [{ id: 'p', match: { ids: ['reed-lamp'] } }], npcs: [{ id: 'n', holds: ['reed-lamp', { qty: 1 }] }] })).toEqual([]);
    expect(packReferences(null)).toEqual([]);
    expect(packReferences([])).toEqual([]);
  });
});

describe('a core entry naming a toolkit entry (lb-14)', () => {
  const pack = (kitItems: string[]) => ({
    meta: { id: 'fen-setting', name: 'Fen setting', kind: 'setting' },
    parts: [
      { id: 'fen-core', name: 'Fen core', kind: 'rules', group: 'fen' },
      { id: 'fen-lore', name: 'Fen lore', kind: 'toolkit', group: 'fen' },
    ],
    items: [
      { id: 'reed-lamp', name: 'Reed lamp', part: 'fen-core' },
      { id: 'drowned-charm', name: 'Drowned charm', part: 'fen-lore' },
    ],
    startingKits: [{ id: 'warden-kit', name: "Warden's kit", part: 'fen-core', items: kitItems.map((itemId) => ({ itemId })) }],
  });

  // Purpose: a core entry's kit naming an item in the toolkit part "Fen lore" is noted, since switching the toolkit off
  // would leave the kit naming something offered nowhere; the same kit naming a core item is not.
  it('notes a core kit naming a toolkit item, and not a core one', () => {
    expect(coreNamesToolkitNotes(pack(['reed-lamp', 'drowned-charm']))).toEqual([
      'startingKits: "warden-kit", line 2 names item "drowned-charm" of the toolkit part "Fen lore"; with the toolkit switched off it would name nothing. Move the item to a rules part, or the entry into the toolkit (lb-14).',
    ]);
    expect(coreNamesToolkitNotes(pack(['reed-lamp']))).toEqual([]);
  });

  // Purpose: an entry in the toolkit itself may name a toolkit item (they switch together), and a pack without parts is
  // never noted.
  it('passes over a toolkit entry and a pack without parts', () => {
    const inToolkit = pack(['drowned-charm']);
    inToolkit.startingKits[0]!.part = 'fen-lore';
    expect(coreNamesToolkitNotes(inToolkit)).toEqual([]);
    const noParts: Record<string, unknown> = pack(['drowned-charm']);
    delete noParts.parts;
    expect(coreNamesToolkitNotes(noParts)).toEqual([]);
  });
});
