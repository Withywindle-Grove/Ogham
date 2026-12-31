// Where a link in a place's book text leads (#2355), asked of the look-up alone. Invented names only.
import { describe, expect, it } from 'vitest';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { linksIn } from '../modules/library/linkMarks.ts';
import { linkTargetsOf } from './bookLinkTaps.ts';
import type { AtHandRead } from './placeLinesAtHand.ts';

const entry = (packId: string, kind: string, packEntryId: string, name: string, data: Record<string, unknown> = {}) => ({ packId, kind, packEntryId, name, data: { id: packEntryId, name, ...data } });
const READ: AtHandRead = {
  packs: [
    { packId: 'row-fen', refId: 'the-fen' },
    { packId: 'row-coast', refId: 'the-coast' },
  ],
  entries: [
    entry('row-fen', 'statBlock', 'bog-lurker', 'Bog lurker'),
    entry('row-coast', 'npc', 'old-hamo', 'Old Hamo'),
    entry('row-coast', 'item', 'reed-whistle', 'Reed whistle'),
    entry('row-coast', 'table', 'drift', 'What drifts by', { die: 'd4', rows: [{ min: 1, max: 4, result: 'Rope' }] }),
    entry('row-fen', 'table', 'torn', 'A torn page'),
  ],
};
const place = (packId: string, entryId: string, more: Partial<PackPlace> = {}): PackPlace => ({ packId, packName: 'The Fen', packKind: 'adventure', entryId, name: entryId, type: 'location', parentId: null, key: null, hex: null, settlement: false, terrain: null, ...more });
const JETTY = place('row-fen', 'jetty');
const PLACES = [JETTY, place('row-fen', 'weir', { replaces: ['old-weir'] }), place('row-coast', 'harbour'), place('row-fen', 'sunk-mill', { off: true })];

const ask = (read: AtHandRead | null = READ, places: readonly PackPlace[] | null = PLACES) => {
  const targetOf = linkTargetsOf(read, places, 'row-fen', JETTY);
  return (target: string) => targetOf(linksIn(`[[${target}|words]]`)[0]!);
};

describe('where a link leads', () => {
  // Purpose: a link with no pack in it finds the card's own pack's entry, else another attached pack's.
  it('finds an entry in any attached pack', () => {
    const to = ask();
    expect(to('statBlock:bog-lurker')).toEqual({ kind: 'statBlock', id: 'bog-lurker', home: 'row-fen' });
    expect(to('item:reed-whistle')).toEqual({ kind: 'item', id: 'reed-whistle', home: 'row-fen' });
    expect(to('table:drift')).toEqual({ kind: 'table', id: 'drift', home: 'row-fen' });
  });

  // Purpose: a link that names a pack leads to that pack's entry or place alone; one the pack lacks, or of a pack not
  // attached, leads nowhere, though another pack has the id.
  it('keeps to the pack a link names', () => {
    const to = ask();
    expect(to('npc:the-coast:old-hamo')).toEqual({ kind: 'npc', id: 'old-hamo', home: 'row-coast' });
    expect(to('place:the-coast:harbour')).toMatchObject({ kind: 'place', place: { entryId: 'harbour' } });
    expect([to('statBlock:the-coast:bog-lurker'), to('table:the-fen:drift'), to('npc:the-moor:old-hamo'), to('place:the-moor:weir')]).toEqual([null, null, null, null]);
  });

  // Purpose: a renamed place is found by its old id; a place not in play, the card's own, and one of another pack that the
  // link does not name lead nowhere.
  it('leads to a place in play, never the card’s own', () => {
    const to = ask();
    expect(to('place:old-weir')).toMatchObject({ kind: 'place', place: { entryId: 'weir' } });
    expect([to('place:sunk-mill'), to('place:jetty'), to('place:harbour')]).toEqual([null, null, null]);
  });

  // Purpose (#2417): a call to adventure is looked for in the pack that the link names, else in the text's own pack, and in
  // no other; one the campaign doesn't have leads nowhere.
  it('finds a call to adventure in its own pack alone', () => {
    const targetOf = linkTargetsOf(READ, PLACES, 'row-fen', JETTY, (packId, id) => ['row-fen/bell', 'row-coast/toll'].includes(`${packId}/${id}`));
    const to = (target: string) => targetOf(linksIn(`[[${target}|words]]`)[0]!);
    expect(to('adventureHook:bell')).toEqual({ kind: 'adventureHook', id: 'bell', packId: 'row-fen' });
    expect(to('adventureHook:the-coast:toll')).toEqual({ kind: 'adventureHook', id: 'toll', packId: 'row-coast' });
    expect([to('adventureHook:toll'), to('adventureHook:the-coast:bell'), to('adventureHook:the-moor:bell')]).toEqual([null, null, null]);
  });

  // Purpose: a table with no rows to read, a rule that no pack here holds a panel of, a spell (a kind the app opens
  // nothing for), a call to adventure that nobody has, and any link while the packs are still being read lead nowhere.
  it('leads nowhere where there is nothing to open', () => {
    const to = ask();
    expect([to('table:torn'), to('rule:cold-water'), to('spell:mist'), to('adventureHook:bell')]).toEqual([null, null, null, null]);
    expect([ask(null)('statBlock:bog-lurker'), ask(READ, null)('place:weir')]).toEqual([null, null]);
  });
});
