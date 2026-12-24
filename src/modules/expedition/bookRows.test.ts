// PF1 of spec pack-format-for-the-scene (#1558; G-304; srp-1 to srp-4): the rows of a place's book text, read through
// the import (the test seam, pfs-1): the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json is
// read by the importer's own reader, and bookRowsOf reads the place entries it keeps. Every name is invented.
import { describe, expect, it } from 'vitest';
import type { PackEntry } from '../library/packFile.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { bookCardTable, bookRowName } from './bookCard.ts';
import { bookRowsOf } from './bookRows.ts';

function imported(): PackEntry[] {
  const read = readPackFile('pack-format-for-the-scene.pack.json', fixture);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries;
}
const placeOf = (entries: PackEntry[], id: string) => entries.find((e) => e.kind === 'location' && e.packEntryId === id)!.data;

describe('the import keeps the marks on the place entry', () => {
  // Purpose: the importer keeps a place's book text whole, marks and stat lines included, on the GM's place entry, and
  // says nothing about them (the new Scene reads them from there).
  it('keeps id, aloud, tap and the statLine block as written, with no import note', () => {
    const read = readPackFile('pack-format-for-the-scene.pack.json', fixture);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.pack.warnings.filter((w) => /statLine|aloud|tap/.test(w))).toEqual([]);
    const blocks = (placeOf(read.pack.entries, 'sl-arrival').gm as { text: { blocks: Record<string, unknown>[] } }).text.blocks;
    expect(blocks[0]).toEqual({ id: 'sl-arrive', aloud: true, p: 'Rain drums on a slate roof. A lantern swings over a bolted door.' });
    expect(blocks[3]!.tap).toEqual({ fight: ['sl-bog-lurker'] });
    expect((blocks[3]!.box as Record<string, unknown>[])[1]).toEqual({ statLine: "Bog lurker: armour 7, 2 hit dice, 1 bite, moves 30'", statBlockId: 'sl-bog-lurker' });
  });
});

describe("a table's title for players (#2092)", () => {
  // Purpose: the importer keeps both titles for players as written, says nothing of them, and the GM's card and a row's
  // name in its eye still read the printed title.
  it('is kept by the import, and the GM reads the printed title', () => {
    const table = { title: 'What the drowned warden stole', playerView: { title: 'In the cloakroom' }, columns: ['d4', 'Thing'], rows: [['1-4', 'A wet cloak']] };
    const pack = {
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'titles', name: 'Titles', version: '1.0.0', kind: 'adventure' },
      tables: [{ id: 'thefts', name: 'What the false ferryman stole', playerView: { name: 'Under the ferry bench' }, die: 'd4', rows: [{ min: 1, max: 4, result: 'A wet cloak' }] }],
      locations: [{ id: 'hut', name: 'The hut', type: 'location', gm: { text: { blocks: [{ id: 'pegs', table }, { id: 'bench', tableRef: 'thefts' }] } } }],
    };
    const read = readPackFile('titles.pack.json', JSON.stringify(pack));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings.filter((w) => /playerView|table/i.test(w))).toEqual([]);
    const { entries } = read.pack;
    expect((placeOf(entries, 'hut').gm as { text: { blocks: unknown[] } }).text.blocks[0]).toEqual({ id: 'pegs', table });
    const thefts = entries.find((e) => e.kind === 'table')!;
    expect([thefts.name, thefts.data.playerView]).toEqual(['What the false ferryman stole', { name: 'Under the ferry bench' }]);
    const rows = bookRowsOf(placeOf(entries, 'hut'), entries);
    expect(rows.map(({ block }) => bookCardTable(block, () => thefts)?.title)).toEqual(['What the drowned warden stole', 'What the false ferryman stole']);
    expect(bookRowName(rows[0]!)).toBe('What the drowned warden stole');
  });
});

describe('the rows of a place whose marks are right', () => {
  // Purpose: each block comes back in the book's order with its id, its read-aloud mark and its tap resolved to the
  // entry it names: the danger box's stat block with its count from the place's contents line, the person, the item,
  // the place's own rule and its hoard; the place's source line comes last.
  it('returns every block with its id, aloud and resolved tap, and the source last', () => {
    const entries = imported();
    const rows = bookRowsOf(placeOf(entries, 'sl-arrival'), entries);
    expect(rows.map((r) => r.id)).toEqual(['sl-arrive', 'sl-door', 'sl-straw', null, 'sl-wren', 'sl-whistle', null, 'sl-pegs', null]);
    expect(rows.map((r) => r.aloud)).toEqual([true, false, false, false, false, false, false, false, false]);
    expect(rows.map((r) => r.block.kind)).toEqual(['p', 'lead', 'lead', 'box', 'box', 'p', 'box', 'list', 'source']);
    expect(rows[8]!.block).toEqual({ kind: 'source', text: 'p. 4' });
    expect(rows[2]!.tap).toEqual({ kind: 'hoard', name: 'Under the straw', found: true });
    const fight = rows[3]!.tap;
    expect(fight?.kind === 'fight' && fight.foes.map((f) => [f.statBlockId, f.count, f.entry?.name])).toEqual([['sl-bog-lurker', '2', 'Bog lurker']]);
    expect(rows[4]!.tap?.kind === 'npc' && rows[4]!.tap.entry?.name).toBe('Wren');
    expect(rows[5]!.tap?.kind === 'item' && rows[5]!.tap.entry?.name).toBe('Tin whistle');
    expect(rows[6]!.tap?.kind === 'rule' && rows[6]!.tap.rule?.name).toBe('Slick slates');
  });

  // Purpose: the stat line inside the danger box is read as a block of its own, its words and its stat block's id kept.
  it('keeps the stat line inside the danger box', () => {
    const entries = imported();
    const box = bookRowsOf(placeOf(entries, 'sl-arrival'), entries)[3]!.block;
    expect(box.kind === 'box' && box.blocks[1]).toEqual({ kind: 'statLine', text: "Bog lurker: armour 7, 2 hit dice, 1 bite, moves 30'", statBlockId: 'sl-bog-lurker' });
  });
});

describe('the rows of a place whose marks are wrong', () => {
  // Purpose: a mark where it is not read gives nothing: a repeated id, an id not in lower case, an id on a source or on
  // a danger box, aloud or tap on a heading, aloud on a lead, a tap with no key, two keys or an unknown one. A tap that
  // names nothing still comes back, marked as naming nothing, so the Scene can say so.
  it('reads no row, aloud or tap where the format does not allow one', () => {
    const entries = imported();
    const rows = bookRowsOf(placeOf(entries, 'sl-loft'), entries);
    expect(rows.map((r) => r.id)).toEqual(['sl-beam', null, null, 'sl-dark', null, null, null, null, null, null, null, null, null, null, null, null]);
    expect(rows.some((r) => r.aloud)).toBe(false);
    expect(rows.slice(3, 8).map((r) => r.tap)).toEqual([null, null, null, null, null]);
    expect(rows[9]!.tap).toEqual({ kind: 'npc', id: 'sl-npc-nobody', entry: null });
    expect(rows[10]!.tap).toEqual({ kind: 'item', id: 'sl-no-such-item', entry: null });
    expect(rows[11]!.tap).toEqual({ kind: 'rule', id: 'sl-no-rule', rule: null });
    expect(rows[12]!.tap).toEqual({ kind: 'hoard', name: 'No such hoard', found: false });
    const fight = rows[8]!.tap;
    expect(fight?.kind === 'fight' && fight.foes.map((f) => [f.statBlockId, f.count, f.entry?.name ?? null])).toEqual([
      ['sl-bog-lurker', '1', 'Bog lurker'],
      ['sl-ghost-lurker', '1', null],
    ]);
  });

  // Purpose: a danger box is decided by the tap as written, not by what it opens: a fight that lists no creature (the
  // loft's last box), a fight whose value is no list, a fight beside a second key, and a fight on a heading are never a
  // row the GM can show, though none of them starts a fight (hard rule 5).
  it('never makes a row of a block whose tap says fight, whatever the fight holds', () => {
    const entries = imported();
    const last = bookRowsOf(placeOf(entries, 'sl-loft'), entries)[15]!;
    expect(last.block.kind).toBe('box');
    expect([last.id, last.tap]).toEqual([null, null]);
    const box = [{ p: 'A lurker waits.' }];
    const blocks = [
      { id: 'a', box, tap: { fight: [] } },
      { id: 'b', box, tap: { fight: null } },
      { id: 'c', box, tap: { fight: [' ', 7] } },
      { id: 'd', box, tap: { fight: ['sl-bog-lurker'], npc: 'sl-npc-wren' } },
      { id: 'e', h: 'Danger', tap: { fight: ['sl-bog-lurker'] } },
      { id: 'f', box, tap: { npc: 'sl-npc-wren' } },
    ];
    expect(bookRowsOf({ gm: { text: { blocks } } }, entries).map((r) => r.id)).toEqual([null, null, null, null, null, 'f']);
  });

  // Purpose: a place whose book text has its own source block gets no second source line from its `source` field.
  it('adds no source line when the text has its own', () => {
    const entries = imported();
    const rows = bookRowsOf({ ...placeOf(entries, 'sl-loft'), source: 'p. 99' }, entries);
    expect(rows.filter((r) => r.block.kind === 'source').map((r) => r.block)).toEqual([{ kind: 'source', text: 'p. 5' }]);
  });
});

describe('book text with no marks', () => {
  // Purpose: a plain-string book text is one paragraph with no row, its place's source line after it; a place with no
  // book text has no rows, its source alone included.
  it('reads plain words as one paragraph and no text as no rows', () => {
    expect(bookRowsOf({ gm: { text: 'A damp hut.' }, source: 'p. 2' }, [])).toEqual([
      { block: { kind: 'p', text: 'A damp hut.' }, id: null, aloud: false, tap: null },
      { block: { kind: 'source', text: 'p. 2' }, id: null, aloud: false, tap: null },
    ]);
    expect(bookRowsOf({ source: 'p. 2' }, [])).toEqual([]);
  });
});
