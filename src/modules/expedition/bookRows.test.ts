// PF1 of spec pack-format-for-the-scene (#1558; G-304; srp-1 to srp-4): the rows of a place's book text, read through
// the import (the test seam, pfs-1): the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json is
// read by the importer's own reader, and bookRowsOf reads the place entries it keeps. Every name is invented.
import { describe, expect, it } from 'vitest';
import type { PackEntry } from '../library/packFile.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { CREATURE, OWN_PACK, OWN_PACK_REF_CASES } from '../../testing/ownPackRefCases.ts';
import { bookCardTable, bookRowName } from './bookCard.ts';
import { bookRowsOf, sheetsOf } from './bookRows.ts';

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

  // Purpose (#2083): the sheets a text opens, as its card draws them: the creature of a stat line in a box, the person of
  // a tap, and not the person's own stat block, whose line in their box opens the person.
  it('names whose sheet the text opens', () => {
    const entries = imported();
    expect(sheetsOf(bookRowsOf(placeOf(entries, 'sl-arrival'), entries))).toEqual([{ kind: 'statBlock', id: 'sl-bog-lurker' }, { kind: 'npc', id: 'sl-npc-wren' }]);
    const odo = { kind: 'npc', packEntryId: 'odo', name: 'Odo', data: { statBlockId: 'mender' } };
    const lines = [{ statLine: 'Odo: armour 9.', statBlockId: 'mender' }, { statLine: 'His dog: bites.', statBlockId: 'reed-dog' }];
    const place = { gm: { text: { blocks: [{ box: lines, title: 'Odo', tap: { npc: 'odo' } }, { box: lines.slice(0, 1), title: 'A mender' }] } } };
    expect(sheetsOf(bookRowsOf(place, [odo]))).toEqual([{ kind: 'npc', id: 'odo' }, { kind: 'statBlock', id: 'reed-dog' }, { kind: 'statBlock', id: 'mender' }]);
  });
});

describe('the count of a danger box whose creature is of a pack the adventure requires', () => {
  const counts = (contents: unknown[]) => {
    const place = { contents, gm: { text: { blocks: [{ box: [{ p: 'Something shifts under the straw.' }], tap: { fight: ['bog-lurker'] } }] } } };
    const tap = bookRowsOf(place, [])[0]!.tap;
    return tap?.kind === 'fight' ? tap.foes.map((f) => f.count) : null;
  };

  // Purpose: a contents line that names the creature by `statBlockRef` ("<meta.id>:<id>", 07 ZS-T9) gives the danger box
  // its count, a whole number or dice, as a line with `statBlockId` does; another creature's line gives none, so 1.
  it('takes the count of the contents line that names it by statBlockRef', () => {
    expect(counts([{ statBlockRef: 'fen-rules:eel-mother', count: 7 }, { statBlockRef: 'fen-rules:bog-lurker', count: 4 }])).toEqual(['4']);
    expect(counts([{ statBlockRef: 'fen-rules:bog-lurker', count: '1d4' }])).toEqual(['1d4']);
    expect(counts([{ statBlockRef: 'fen-rules:eel-mother', count: 7 }])).toEqual(['1']);
  });

  // Purpose: where the adventure's own creature and a required pack's have the same id, the tap's plain id is the
  // adventure's own, so its line gives the count, whichever line comes first.
  it("reads the adventure's own line before a required pack's with the same id", () => {
    const own = { statBlockId: 'bog-lurker', count: 2 };
    const linked = { statBlockRef: 'fen-rules:bog-lurker', count: 4 };
    expect(counts([linked, own])).toEqual(['2']);
    expect(counts([own, linked])).toEqual(['2']);
  });

  // Purpose: a line that gives both names is read by its `statBlockRef`, as everywhere a contents line is read, so its
  // count is that creature's and not the other's.
  it('reads a line that gives both names by its statBlockRef', () => {
    expect(counts([{ statBlockId: 'bog-lurker', statBlockRef: 'fen-rules:eel-mother', count: 4 }])).toEqual(['1']);
    expect(counts([{ statBlockId: 'eel-mother', statBlockRef: 'fen-rules:bog-lurker', count: 4 }])).toEqual(['4']);
  });

  // Purpose: spaces around either half of a ref do not lose the count, and a count of 0 stays 0, not 1.
  it('reads a ref written with spaces, and a count of 0', () => {
    expect(counts([{ statBlockRef: ' fen-rules : bog-lurker ', count: 4 }])).toEqual(['4']);
    expect(counts([{ statBlockRef: 'fen-rules:bog-lurker', count: 0 }])).toEqual(['0']);
  });

  // Purpose (#2052): a ref with the place's own pack's prefix is the pack's own creature, so its line adds to the count; the
  // pack checker is held to the same cases.
  it.each(OWN_PACK_REF_CASES)('reads $says as the pack checker does', ({ line, own }) => {
    const place = { contents: [{ statBlockId: CREATURE, count: 2 }, { ...line, count: 3 }], gm: { text: { blocks: [{ box: [{ p: 'Reeds part.' }], tap: { fight: [CREATURE] } }] } } };
    const tap = bookRowsOf(place, [], OWN_PACK)[0]!.tap;
    expect(tap?.kind === 'fight' && tap.foes.map((f) => f.count)).toEqual([own ? '5' : '2']);
  });
});

describe('a danger box and every line of its creature (#2010)', () => {
  const foes = (contents: unknown[], fight = ['bog-lurker']) => {
    const place = { contents, gm: { text: { blocks: [{ box: [{ p: 'Something shifts under the straw.' }], tap: { fight } }] } } };
    const tap = bookRowsOf(place, [])[0]!.tap;
    return tap?.kind === 'fight' ? tap.foes : null;
  };
  const lurker = (more: Record<string, unknown>) => ({ statBlockId: 'bog-lurker', ...more });

  // Purpose (chp-1, chp-2, chp-5): the box meets every line of its creature as one: the counts summed, a line with no
  // count as one creature, and each line's own hit points once for each of its creatures, in the pack's order.
  it('sums the lines, and gives each creature its own hit points', () => {
    expect(foes([lurker({ count: 1, hp: 9 }), { statBlockId: 'mud-crab', count: 5 }, lurker({ count: '2', hp: 4 })])).toEqual([{ statBlockId: 'bog-lurker', count: '3', hp: [9, 4, 4], entry: null }]);
    expect(foes([lurker({ hp: 9 }), lurker({ count: 2, hp: 0 })])).toEqual([{ statBlockId: 'bog-lurker', count: '3', hp: [9, 0, 0], entry: null }]);
  });

  // Purpose (chp-3): a line with no number, beside one that has one, stands once for the stat block's own (null),
  // however many it counts. (chp-6) With no number on any line there is none to give, and the counts are still summed.
  it('marks a line with no number once, and gives none where no line has one', () => {
    expect(foes([lurker({ count: 1, hp: 9 }), lurker({ count: 2 })])).toEqual([{ statBlockId: 'bog-lurker', count: '3', hp: [9, null], entry: null }]);
    expect(foes([lurker({ count: 1 }), lurker({ count: 2 })])).toEqual([{ statBlockId: 'bog-lurker', count: '3', entry: null }]);
  });

  // Purpose (chp-4): a line whose count is dice, or no count the app can add, keeps a box of its own, its number once;
  // the lines that can be summed still are.
  it('keeps a line whose count is dice apart, its number once', () => {
    expect(foes([lurker({ count: 1, hp: 9 }), lurker({ count: '1d4', hp: 6 }), lurker({ count: 2, hp: 4 }), lurker({ count: 'a few' })])).toEqual([
      { statBlockId: 'bog-lurker', count: '3', hp: [9, 4, 4], entry: null },
      { statBlockId: 'bog-lurker', count: '1d4', hp: [6], entry: null },
      { statBlockId: 'bog-lurker', count: 'a few', entry: null },
    ]);
  });

  // Purpose: a sum over 999 is said as it is, and each line's number stands once: never a list of thousands from one
  // wrong count in a pack.
  it('gives each number once where the sum is over 999', () => {
    expect(foes([lurker({ count: 999, hp: 9 }), lurker({ count: 99999999, hp: 4 })])).toEqual([{ statBlockId: 'bog-lurker', count: '100000998', hp: [9, 4], entry: null }]);
  });

  // Purpose: a creature the box names twice is met once, with its lines.
  it('meets a creature named twice in one box once', () => {
    expect(foes([lurker({ count: 2 })], ['bog-lurker', 'bog-lurker'])).toEqual([{ statBlockId: 'bog-lurker', count: '2', entry: null }]);
  });
});

describe('a danger box and a group that stands apart (#2096)', () => {
  /** Each foe the box meets: its creature, its count and its hit points. */
  const met = (contents: unknown[], fight: string[]) => {
    const place = { contents, gm: { text: { blocks: [{ box: [{ p: 'Something shifts under the straw.' }], tap: { fight } }] } } };
    const tap = bookRowsOf(place, [])[0]!.tap;
    return tap?.kind === 'fight' ? tap.foes.map((f) => [f.statBlockId, f.count, ...(f.hp ? [f.hp] : [])]) : null;
  };
  const lurker = (more: Record<string, unknown>) => ({ statBlockId: 'bog-lurker', ...more });
  const DAY = lurker({ id: 'lurkers-by-day', count: '1d4', note: 'at the ford' });
  const NIGHT = lurker({ id: 'lurkers-by-night', count: '2d6', note: 'in the reeds' });

  // Purpose (Francis, 24 Dec 2026, "A"): a box that names a group by its line's `id` starts that group alone, with its
  // number, whichever line comes first.
  it('meets only the group it names', () => {
    expect(met([DAY, NIGHT], ['lurkers-by-night'])).toEqual([['bog-lurker', '2d6']]);
    expect(met([DAY, NIGHT], ['lurkers-by-day'])).toEqual([['bog-lurker', '1d4']]);
    expect(met([lurker({ id: 'ford', count: 2, hp: 9 }), lurker({ id: 'reeds', count: 3, hp: 4 })], ['reeds'])).toEqual([['bog-lurker', '3', [4, 4, 4]]]);
  });

  // Purpose: a box that names the stat block meets every line of it (chp-5). A marked line never joins another, whole
  // counts too; the lines with no mark still join.
  it('meets every group of a creature it names, each on its own', () => {
    expect(met([lurker({ id: 'ford', count: 2 }), lurker({ id: 'reeds', count: 3 })], ['bog-lurker'])).toEqual([
      ['bog-lurker', '2'],
      ['bog-lurker', '3'],
    ]);
    expect(met([lurker({ count: 1, hp: 9 }), lurker({ id: 'reeds', count: 5 }), lurker({ count: 2, hp: 4 })], ['bog-lurker'])).toEqual([
      ['bog-lurker', '3', [9, 4, 4]],
      ['bog-lurker', '5'],
    ]);
  });

  // Purpose (#2446): a creature met only by chance starts with its line's count and hit points, and a marked group by its
  // `id`. Two marked lines join as two others do, and a marked one never joins one that is there now: each has its number.
  it('meets a creature that comes only by chance with its own number', () => {
    expect(met([lurker({ count: '4d6', ifMet: true })], ['bog-lurker'])).toEqual([['bog-lurker', '4d6']]);
    expect(met([DAY, { ...NIGHT, ifMet: true }], ['lurkers-by-night'])).toEqual([['bog-lurker', '2d6']]);
    expect(met([lurker({ count: 1, hp: 9, ifMet: true }), lurker({ count: 5 }), lurker({ count: 2, hp: 4, ifMet: true })], ['bog-lurker'])).toEqual([
      ['bog-lurker', '3', [9, 4, 4]],
      ['bog-lurker', '5'],
    ]);
  });

  // Purpose: a group named, and met again through its stat block or its own name, comes once.
  it('meets a group once, however often the box names it', () => {
    expect(met([DAY, NIGHT], ['lurkers-by-night', 'bog-lurker', 'lurkers-by-night'])).toEqual([
      ['bog-lurker', '2d6'],
      ['bog-lurker', '1d4'],
    ]);
  });

  // Purpose: an `id` that an earlier line of the place has, or that is not lower-case letters, digits and dashes, marks
  // nothing: the line joins the others, and a box that names the `id` meets the first line that has it.
  it('reads a repeated id and a badly written one as no mark', () => {
    const twice = [lurker({ id: 'reeds', count: 1 }), lurker({ id: 'reeds', count: 2 }), lurker({ id: 'The Ford', count: 4 }), lurker({ id: 7, count: 8 })];
    expect(met(twice, ['bog-lurker'])).toEqual([
      ['bog-lurker', '1'],
      ['bog-lurker', '14'],
    ]);
    expect(met(twice, ['reeds'])).toEqual([['bog-lurker', '1']]);
  });

  // Purpose: an `id` that is also a stat block's names the group, not the creature, so the rules' order is the pack's to
  // rely on.
  it('takes a group’s id before a stat block’s', () => {
    expect(met([lurker({ count: 3 }), { id: 'bog-lurker', statBlockId: 'mud-crab', count: 2 }], ['bog-lurker'])).toEqual([['mud-crab', '2']]);
  });

  // Purpose: a group whose creature is a required pack's (`statBlockRef`) is named by its `id` too.
  it('meets a group whose creature is a required pack’s', () => {
    expect(met([lurker({ count: 3 }), { id: 'reeds', statBlockRef: 'fen-rules:bog-lurker', count: 2 }], ['reeds'])).toEqual([['bog-lurker', '2']]);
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

  // Purpose (#2382): a list opens its treasure or its item, so the point of a list that names the treasure is the row that
  // opens it. No other tap is read on one, and a fight there still makes it no row (hard rule 5). A list with no tap, and
  // each list's words and id, read as before.
  it('reads a tap on a list for a treasure and an item only', () => {
    const entries = imported();
    const list = ['Under the bed: 40 herons, a tin whistle.'];
    const tapped = (tap?: unknown) => bookRowsOf({ ...placeOf(entries, 'sl-arrival'), gm: { text: { blocks: [{ id: 'bed', list, ...(tap === undefined ? {} : { tap }) }] } } }, entries)[0]!;
    expect(tapped({ hoard: 'Under the straw' }).tap).toEqual({ kind: 'hoard', name: 'Under the straw', found: true });
    const whistle = tapped({ item: 'sl-tin-whistle' }).tap;
    expect(whistle?.kind === 'item' && whistle.entry?.name).toBe('Tin whistle');
    for (const tap of [undefined, { npc: 'sl-npc-wren' }, { rule: 'sl-slick' }, { hoard: 'Under the straw', item: 'sl-tin-whistle' }]) expect(tapped(tap)).toEqual({ block: { kind: 'list', items: list, numbered: false }, id: 'bed', aloud: false, tap: null });
    const fight = tapped({ fight: ['sl-bog-lurker'] });
    expect([fight.id, fight.tap]).toEqual([null, null]);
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
