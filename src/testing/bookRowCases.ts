// The one case table of what the GM may show of a place's book text (M1 of the Scene build, #1657; cs-36): each case is
// one row of one invented place, as a pack writes it, and what the players then read, or the words of the refusal. The
// shared scenario src/testing/scenarios/bookRowShows.scenario.ts runs every case on the stand-in
// (src/testing/fakeDb/bookRowShows.ts) and on the real database (private.place_row_words), so the two can't part.
// Every name is invented (hard rule 2).
import type { RuleBlock } from '../modules/library/ruleText.ts';

type Block = Record<string, unknown>;

export interface BookRowCase {
  what: string;
  /** The blocks the case adds to the place's text, as the pack writes them. */
  blocks: Block[];
  /** The row shown. */
  rowId: string;
  /** A table's row, counted from 0. */
  tableRow?: number;
  /** What the players read. */
  reads?: RuleBlock;
  aloud?: boolean;
  /** Or why it can't be shown. */
  refused?: string;
  /** Words of the case no player's read may ever hold. */
  hidden?: string[];
}

const GONE = "That row isn't in the book's text any more.";
const DANGER = 'Players never see a Danger box.';
const table = (title: string, columns: string[], row: string[]): RuleBlock => ({ kind: 'table', title, die: null, columns, rows: [row] });

const STAT_LINE = 'Fen adder: armour 7, 1 hit die, bite 1d4';

/** The tables of the pack the cases' `tableRef` blocks name. */
export const BOOK_ROW_TABLES = [
  {
    id: 'reed-finds',
    name: 'Reed finds',
    die: 'd4',
    rows: [
      { min: 1, max: 2, result: 'A wet [[item:tin-whistle|tin whistle]]', truth: 'false' },
      { min: 3, max: 4, result: 'A drowned bell' },
    ],
  },
  { id: 'reed-names', name: 'Reed names', die: 'd4', columns: ['First', 'Last'], rows: [{ min: 1, max: 4, cells: ['Adder', 'Fenwright'] }] },
  { id: 'reed-tides', name: 'Reed tides', kind: 'matrix', columns: ['By day', 'By night'], rows: [{ level: 'Ebb', results: ['Mud', 'Lights on the mud'] }] },
];

export const BOOK_ROW_CASES: BookRowCase[] = [
  {
    what: 'a read-aloud paragraph, its link marks as plain words',
    blocks: [{ id: 'arrive', aloud: true, p: 'Rain drums on [[place:slate-roof|a slate roof]].', note: 'unknown key words' }],
    rowId: 'arrive',
    reads: { kind: 'p', text: 'Rain drums on a slate roof.' },
    aloud: true,
    hidden: ['slate-roof', 'unknown key words'],
  },
  { what: 'a lead-in', blocks: [{ id: 'door', lead: 'Door', text: 'Barred from within.', tap: { rule: 'bar-the-door' } }], rowId: 'door', reads: { kind: 'lead', lead: 'Door', text: 'Barred from within.' }, hidden: ['bar-the-door'] },
  { what: 'a numbered list', blocks: [{ id: 'pegs', list: ['A cloak', 'A coil of rope'], numbered: true }], rowId: 'pegs', reads: { kind: 'list', items: ['A cloak', 'A coil of rope'], numbered: true } },
  { what: 'a heading', blocks: [{ id: 'loft', h: 'The loft' }], rowId: 'loft', reads: { kind: 'h', text: 'The loft' } },
  {
    what: "a person: the name, the words and the traits, never the stat line, its source or the entry's id",
    blocks: [
      {
        id: 'warden',
        title: 'Wren, Lantern Warden',
        tap: { npc: 'npc-wren-entry' },
        box: [{ p: 'Tall, soaked, tired.' }, { statLine: 'Wren: armour 8, 2 hit dice', statBlockId: 'sb-wren' }, { lead: 'Wants', text: 'A dry night.' }, { list: ['Hums', 'Lies badly'] }, { source: 'p. 9' }],
      },
    ],
    rowId: 'warden',
    reads: {
      kind: 'box',
      title: 'Wren, Lantern Warden',
      blocks: [{ kind: 'p', text: 'Tall, soaked, tired.' }, { kind: 'lead', lead: 'Wants', text: 'A dry night.' }, { kind: 'list', items: ['Hums', 'Lies badly'], numbered: false }],
    },
    hidden: ['armour 8', 'sb-wren', 'npc-wren-entry', 'p. 9'],
  },
  {
    what: 'a creature: the name and the words, never the stat line or what it does',
    blocks: [{ id: 'adder', title: 'Fen adder', box: [{ p: 'A coil of wet scales.' }, { statLine: STAT_LINE, statBlockId: 'sb-adder' }, { lead: 'Venom', text: 'Save or sleep.' }, { list: ['Strikes first'] }] }],
    rowId: 'adder',
    reads: { kind: 'box', title: 'Fen adder', blocks: [{ kind: 'p', text: 'A coil of wet scales.' }] },
    hidden: [STAT_LINE, 'sb-adder', 'Venom', 'Save or sleep', 'Strikes first'],
  },
  {
    what: 'a creature with only a stat line under its name: the name alone',
    blocks: [{ id: 'newt', title: 'Grey newt', box: [{ statLine: 'Grey newt: armour 9' }] }],
    rowId: 'newt',
    reads: { kind: 'h', text: 'Grey newt' },
    hidden: ['armour 9'],
  },
  { what: 'a box with neither name nor words players may read', blocks: [{ id: 'nameless', box: [{ statLine: 'Unnamed thing: armour 5' }] }], rowId: 'nameless', refused: 'That row has no words players may read.', hidden: ['armour 5'] },
  {
    what: 'a sidebar: its words, without a table inside it',
    blocks: [{ id: 'sidebar', title: 'On the tide', box: [{ p: 'It turns at dusk.' }, { table: { title: 'Tide', columns: ['Roll', 'Depth'], rows: [['1', 'Knee deep']] } }, { tableRef: 'reed-tides' }] }],
    rowId: 'sidebar',
    reads: { kind: 'box', title: 'On the tide', blocks: [{ kind: 'p', text: 'It turns at dusk.' }] },
    hidden: ['Knee deep', 'reed-tides'],
  },
  {
    what: "a table in the text: its name and the tapped row, without the die, the roll's column or the other rows",
    blocks: [{ id: 'hazards', table: { title: 'Mire hazards', die: 'd4', columns: ['d4', 'Hazard'], rows: [['1-2', 'Leeches'], ['3-4', 'Sinkhole']] } }],
    rowId: 'hazards',
    tableRow: 1,
    reads: table('Mire hazards', ['Hazard'], ['Sinkhole']),
    hidden: ['Leeches', '"3-4"', '"d4"'],
  },
  {
    what: 'a table headed "Roll" with no die: the roll is left out too',
    blocks: [{ id: 'glow', table: { title: 'Glow', columns: ['Roll', 'Colour'], rows: [['1', 'green'], [2, 'gold']] } }],
    rowId: 'glow',
    tableRow: 0,
    reads: table('Glow', ['Colour'], ['green']),
    hidden: ['gold'],
  },
  {
    what: 'a table that is not rolled on: every cell of the tapped row',
    blocks: [{ id: 'hauled', table: { title: 'Hauled out', columns: ['By', 'Turns'], rows: [['A rope', 1], ['A boat', 0]] } }],
    rowId: 'hauled',
    tableRow: 0,
    reads: table('Hauled out', ['By', 'Turns'], ['A rope', '1']),
    hidden: ['A boat'],
  },
  { what: "a table by id: its name and the row's result alone", blocks: [{ id: 'finds', tableRef: 'reed-finds' }], rowId: 'finds', tableRow: 0, reads: table('Reed finds', [], ['A wet tin whistle']), hidden: ['drowned bell', 'reed-finds', 'truth', 'tin-whistle'] },
  { what: 'a table by id with cells', blocks: [{ id: 'names', tableRef: 'reed-names' }], rowId: 'names', tableRow: 0, reads: table('Reed names', ['First', 'Last'], ['Adder', 'Fenwright']) },
  { what: 'a matrix by id', blocks: [{ id: 'tides', tableRef: 'reed-tides' }], rowId: 'tides', tableRow: 0, reads: table('Reed tides', ['By day', 'By night'], ['Mud', 'Lights on the mud']) },
  { what: 'a table with no row tapped', blocks: [], rowId: 'hazards', refused: 'Pick a row of the table first.' },
  { what: "a table's row past its end", blocks: [], rowId: 'hazards', tableRow: 2, refused: "That row isn't in the table any more." },
  { what: 'a table by id that no pack has', blocks: [{ id: 'lost-table', tableRef: 'no-such-table' }], rowId: 'lost-table', tableRow: 0, refused: "That row isn't in the table any more." },
  { what: 'a tapped row on what is not a table', blocks: [], rowId: 'loft', tableRow: 0, refused: "That row isn't a table." },
  { what: 'a Danger box', blocks: [{ id: 'danger', title: 'Danger', tap: { fight: ['sb-adder'] }, box: [{ p: 'It drops from the beam.' }] }], rowId: 'danger', refused: DANGER, hidden: ['drops from the beam'] },
  { what: 'a Danger box whose tap is badly written', blocks: [{ id: 'danger-two', title: 'Danger', tap: { fight: [], npc: 'npc-wren-entry' }, box: [{ p: 'It waits below.' }] }], rowId: 'danger-two', refused: DANGER, hidden: ['waits below'] },
  { what: 'a source line', blocks: [{ id: 'cited', source: 'p. 12' }], rowId: 'cited', refused: GONE },
  { what: 'a stat line of its own', blocks: [{ id: 'bare-stats', statLine: 'Bog heron: armour 6' }], rowId: 'bare-stats', refused: GONE, hidden: ['armour 6'] },
  { what: 'an id on a block inside a box', blocks: [{ title: 'Chest', box: [{ id: 'inside', p: 'A false bottom.' }] }], rowId: 'inside', refused: GONE, hidden: ['false bottom'] },
  { what: 'an id a second block carries too: the first one', blocks: [{ id: 'twice', p: 'The first.' }, { id: 'twice', p: 'The second.' }], rowId: 'twice', reads: { kind: 'p', text: 'The first.' }, hidden: ['The second.'] },
  { what: 'an id with a space around it', blocks: [{ id: ' padded ', p: 'A drip.' }], rowId: 'padded', reads: { kind: 'p', text: 'A drip.' } },
  { what: 'an id not in lower case', blocks: [{ id: 'Loud', p: 'A bell.' }], rowId: 'Loud', refused: GONE, hidden: ['A bell.'] },
  { what: 'a row the text never had', blocks: [], rowId: 'nowhere', refused: GONE },
];

/** The place's book text that holds every case, in the table's order. */
export const BOOK_ROW_BLOCKS: Block[] = BOOK_ROW_CASES.flatMap((c) => c.blocks);
