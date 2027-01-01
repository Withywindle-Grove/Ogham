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
  /** The stored words say the title is an entry's name (`named`), for the look alone. */
  named?: true;
  /** Or why it can't be shown. */
  refused?: string;
  /** Words of the case no player's read may ever hold. */
  hidden?: string[];
}

const GONE = "That row isn't in the book's text any more.";
const DANGER = 'Players never see a Danger box.';
const NOBODY = "The pack doesn't have this person, or keeps their name from players.";
const table = (title: string, columns: string[], row: string[]): RuleBlock => ({ kind: 'table', title, die: null, columns, rows: [row] });

const STAT_LINE = 'Fen adder: armour 7, 1 hit die, bite 1d4';

const ONE_RESULT = [{ min: 1, max: 4, result: 'A wet cloak' }];

/** A table in the text with a title for players as the pack wrote it (#2092); `playerView`, the whole field when it is written another way. */
const titled = (id: string, title: string, playersTitle: unknown, playerView: unknown = { title: playersTitle }): Block => ({ id, table: { title, playerView, columns: ['d4', 'Thing'], rows: [['1-4', 'A wet cloak']] } });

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
  // With a name for players (#2092): one they can be given, and those they can't.
  { id: 'reed-thefts', name: 'What the false ferryman stole', playerView: { name: ' In the [[place:cloak-nook|cloakroom]] ' }, die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-blank', name: 'Reed lodgers', playerView: { name: ' ' }, die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-odd', name: 'Traps of the false ferryman', playerView: { name: 7 }, die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-kept', name: 'Lies of the false ferryman', playerView: { name: 'Under the ferry bench' }, gmOnly: ['playerView'], die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-nameless', name: 'Debts of the false ferryman', gmOnly: ['name'], die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-key', name: 'Keys of the false ferryman', playerView: { title: 'By the ferry rope' }, die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-words', name: 'Songs of the false ferryman', playerView: 'By the ferry post', die: 'd4', rows: ONE_RESULT },
  { id: 'reed-unnamed', die: 'd4', rows: ONE_RESULT },
  { id: 'reed-thefts-masked', name: 'Graves of the false ferryman', playerView: { name: 'By the ferry steps' }, gmOnly: ['name'], die: 'd4', rows: ONE_RESULT },
];

/** What the pack writes of Wren for the GM alone. */
const PERSON_SECRETS = ['Tollman in hiding', 'the ferry gold', 'knows the bell rope'];

/** The people of the pack the cases' `tap.npc` blocks name. */
export const BOOK_ROW_PEOPLE = [
  { id: 'npc-isolde', name: 'Isolde the drowned queen', playerView: { name: ' The [[item:reed-veil|veiled]] traveller ', description: 'She never lifts her veil.' } },
  { id: 'npc-isolde-masked', name: 'Isolde of the sluice', playerView: { name: 'A sluice keeper' }, gmOnly: ['name'] },
  { id: 'npc-isolde-blank', name: 'Pell Rushcutter', playerView: { name: ' ', description: 'Wet to the knees.' } },
  { id: 'npc-isolde-odd', name: 'Isolde by number', playerView: { name: 7, description: 'Counts under her breath.' } },
  { id: 'npc-isolde-kept', name: 'Isolde kept back', playerView: { name: 'A face at the window', description: 'Pale.' }, gmOnly: ['playerView'] },
  { id: 'npc-isolde-long', name: 'Isolde at length', playerView: { name: 'x'.repeat(201) } },
  {
    id: 'npc-wren-entry',
    name: 'Wren the [[place:lantern|lantern]] warden',
    role: PERSON_SECRETS[0],
    playerView: { description: 'A tall figure in a [[item:wet-coat|wet coat]].' },
    gm: { wants: PERSON_SECRETS[1], secrets: [PERSON_SECRETS[2]] },
  },
  { id: 'npc-tib', name: 'Tib Reedcutter', playerView: { description: '  ' } },
  { id: 'npc-odo', name: 'Odo Marsh', replaces: ['npc-odo-old'], playerView: { description: 'A sleepy ferryman.' } },
  { id: 'npc-sedge', name: 'Mother Sedge', gmOnly: ['playerView'], playerView: { description: 'A face of river clay.' } },
  { id: 'npc-hob', name: 'Hob of the Weir', gmOnly: ['name'], playerView: { description: 'A man in a hood.' } },
  { id: 'npc-nan', name: 'Nan Tallow', gmOnly: true, playerView: { description: 'A woman in black.' } },
];

/** The creatures of the pack the cases' stat lines name. */
export const BOOK_ROW_CREATURES = [
  { id: 'sb-king', name: 'The drowned king', replaces: ['sb-king-old'], playerView: { name: 'A pale rider' }, hp: '9d8', fields: { Armour: '3' } },
  { id: 'sb-prince', name: 'The drowned prince', playerView: { name: ['A rider'] }, hp: '3d8', fields: { Armour: '5' } },
  { id: 'sb-hound', name: 'Weir hound', hp: '2d8', fields: { Armour: '7' } },
];

/** The traps of the place, each tied to the row that tells of it (07 §2, a hazard's `row`). */
export const BOOK_ROW_HAZARDS = [{ name: 'Slate trap', appearance: 'Slates sit loose above the door.', row: 'snare' }, { name: 'False beggar', appearance: 'A beggar sits by the wheel.', row: 'beggar' }, { name: 'False heron', appearance: 'A heron in the reeds.', row: 'mimic' }, { name: 'Chest needle', appearance: 'A chest.', row: 'chest' }];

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
  {
    what: 'a small-arrow lead with a tap, its arrow kept and its tap never sent (#2415)',
    blocks: [{ id: 'under-stair', sub: true, lead: 'Under the stair:', text: 'Loose bricks.', tap: { hoard: 'brick-hoard' } }],
    rowId: 'under-stair',
    reads: { kind: 'lead', lead: 'Under the stair:', text: 'Loose bricks.', sub: true },
    hidden: ['brick-hoard'],
  },
  { what: 'a small-arrow paragraph', blocks: [{ id: 'drip', sub: true, p: 'Water drips from the lintel.' }], rowId: 'drip', reads: { kind: 'p', text: 'Water drips from the lintel.', sub: true } },
  { what: 'a lead that the book ends in no mark', blocks: [{ id: 'low-hall', lead: 'Low hall', text: '(knee-deep)', asPrinted: true }], rowId: 'low-hall', reads: { kind: 'lead', lead: 'Low hall', text: '(knee-deep)', asPrinted: true } },
  {
    what: 'a small arrow and an ending written as words: the row without them, and none of those words',
    blocks: [{ id: 'odd-arrow', sub: 'the false ferry', lead: 'Post', text: 'Notched.', asPrinted: 'the ferry spy' }],
    rowId: 'odd-arrow',
    reads: { kind: 'lead', lead: 'Post', text: 'Notched.' },
    hidden: ['the false ferry', 'the ferry spy'],
  },
  {
    what: 'the same marks on a lead in a box, and an unknown key beside them left out',
    blocks: [{ id: 'notice', title: 'Notice', box: [{ lead: 'By order', text: 'of the wardens.', sub: true, asPrinted: true, note: 'a forged seal' }] }],
    rowId: 'notice',
    reads: { kind: 'box', title: 'Notice', blocks: [{ kind: 'lead', lead: 'By order', text: 'of the wardens.', sub: true, asPrinted: true }] },
    hidden: ['a forged seal'],
  },
  { what: 'a numbered list', blocks: [{ id: 'pegs', list: ['A cloak', 'A coil of rope'], numbered: true }], rowId: 'pegs', reads: { kind: 'list', items: ['A cloak', 'A coil of rope'], numbered: true } },
  { what: 'a heading', blocks: [{ id: 'loft', h: 'The loft' }], rowId: 'loft', reads: { kind: 'h', text: 'The loft' } },
  {
    what: "a person: the name and the pack's words for players (their link marks plain), and no word of the box: not its title, its first words, its traits, its table or its stat line",
    blocks: [
      {
        id: 'warden',
        title: 'Wren, spy of the third rank',
        tap: { npc: 'npc-wren-entry' },
        box: [
          { h: 'Behind the coat' },
          { p: 'Tall, soaked, and paid by the tollmen.' },
          { statLine: 'Wren: armour 8, 2 hit dice', statBlockId: 'sb-wren' },
          { lead: 'Wants', text: 'A dry night.' },
          { list: ['Hums', 'Lies badly'] },
          { table: { title: 'What Wren sells', columns: ['Secret'], rows: [['The lower door']] } },
          { source: 'p. 9' },
        ],
      },
    ],
    rowId: 'warden',
    named: true, reads: { kind: 'box', title: 'Wren the lantern warden', blocks: [{ kind: 'p', text: 'A tall figure in a wet coat.' }] },
    hidden: ['third rank', 'Behind the coat', 'paid by the tollmen', 'armour 8', 'sb-wren', 'Wants', 'dry night', 'Lies badly', 'lower door', 'npc-wren-entry', 'p. 9', ...PERSON_SECRETS],
  },
  { what: "a person's box marked as read-aloud text: the same, and not as read-aloud text", blocks: [{ id: 'warden-aloud', aloud: true, tap: { npc: 'npc-wren-entry' }, box: [{ p: 'A voice says the password.' }] }], rowId: 'warden-aloud', named: true, reads: { kind: 'box', title: 'Wren the lantern warden', blocks: [{ kind: 'p', text: 'A tall figure in a wet coat.' }] }, hidden: ['password'] },
  { what: 'a person whose tap is badly written, with a second key', blocks: [{ id: 'warden-two', title: 'Wren in disguise', tap: { npc: ' npc-wren-entry ', rule: 'bar-the-door' }, box: [{ lead: 'Fears', text: 'The harbour watch.' }] }], rowId: 'warden-two', named: true, reads: { kind: 'box', title: 'Wren the lantern warden', blocks: [{ kind: 'p', text: 'A tall figure in a wet coat.' }] }, hidden: ['disguise', 'harbour watch'] },
  { what: 'a person with no words for players: the name alone', blocks: [{ id: 'eeler', title: 'Tib, the false eeler', tap: { npc: 'npc-tib' }, box: [{ p: 'Tib is not an eeler.' }] }], rowId: 'eeler', named: true, reads: { kind: 'h', text: 'Tib Reedcutter' }, hidden: ['false eeler', 'not an eeler'] },
  { what: "a person the pack gave a new id: found by the old one", blocks: [{ id: 'renamed', title: 'Odo, once a thief', tap: { npc: 'npc-odo-old' }, box: [{ p: 'He stole the bell.' }] }], rowId: 'renamed', named: true, reads: { kind: 'box', title: 'Odo Marsh', blocks: [{ kind: 'p', text: 'A sleepy ferryman.' }] }, hidden: ['once a thief', 'stole the bell'] },
  { what: "a person whose words for players the pack keeps for the GM: the name alone", blocks: [{ id: 'masked', tap: { npc: 'npc-sedge' }, box: [{ p: 'She waits.' }] }], rowId: 'masked', named: true, reads: { kind: 'h', text: 'Mother Sedge' }, hidden: ['She waits', 'A face of river clay'] },
  { what: "a person with a name for players (its link mark plain): that name, never the printed one", blocks: [{ id: 'veiled', title: 'Isolde the drowned queen', tap: { npc: 'npc-isolde' }, box: [{ p: 'Isolde waits.' }] }], rowId: 'veiled', named: true, reads: { kind: 'box', title: 'The veiled traveller', blocks: [{ kind: 'p', text: 'She never lifts her veil.' }] }, hidden: ['Isolde', 'reed-veil'] },
  { what: "a person whose printed name the pack keeps for the GM, with a name for players: that name", blocks: [{ id: 'veiled-masked', tap: { npc: 'npc-isolde-masked' }, box: [{ p: 'Isolde waits.' }] }], rowId: 'veiled-masked', named: true, reads: { kind: 'h', text: 'A sluice keeper' }, hidden: ['Isolde'] },
  { what: 'a person with a blank name for players: the plain name', blocks: [{ id: 'veiled-blank', tap: { npc: 'npc-isolde-blank' }, box: [{ p: 'Pell waits.' }] }], rowId: 'veiled-blank', named: true, reads: { kind: 'box', title: 'Pell Rushcutter', blocks: [{ kind: 'p', text: 'Wet to the knees.' }] }, hidden: ['Pell waits'] },
  { what: "a person whose name for players isn't words: refused, never the printed name", blocks: [{ id: 'veiled-odd', tap: { npc: 'npc-isolde-odd' }, box: [{ p: 'Isolde waits.' }] }], rowId: 'veiled-odd', refused: NOBODY, hidden: ['Isolde'] },
  { what: "a person whose name for players the pack keeps for the GM: refused, never the printed name", blocks: [{ id: 'veiled-kept', tap: { npc: 'npc-isolde-kept' }, box: [{ p: 'Isolde waits.' }] }], rowId: 'veiled-kept', refused: NOBODY, hidden: ['Isolde', 'A face at the window'] },
  { what: 'a person whose name for players is too long: refused, never the printed name', blocks: [{ id: 'veiled-long', tap: { npc: 'npc-isolde-long' }, box: [{ p: 'Isolde waits.' }] }], rowId: 'veiled-long', refused: NOBODY, hidden: ['Isolde'] },
  { what: 'a person whose name the pack keeps for the GM', blocks: [{ id: 'nameless-person', title: 'Hob of the Weir', tap: { npc: 'npc-hob' }, box: [{ p: 'Hob waits.' }] }], rowId: 'nameless-person', refused: NOBODY, hidden: ['Hob'] },
  { what: 'a person the pack keeps whole for the GM', blocks: [{ id: 'secret-person', title: 'Nan Tallow', tap: { npc: 'npc-nan' }, box: [{ p: 'Nan waits.' }] }], rowId: 'secret-person', refused: NOBODY, hidden: ['Nan'] },
  { what: "a person the pack doesn't have", blocks: [{ id: 'nobody', title: 'A stranger', tap: { npc: 'npc-nobody' }, box: [{ p: 'He sleeps here.' }] }], rowId: 'nobody', refused: NOBODY, hidden: ['A stranger', 'sleeps here'] },
  { what: 'a person whose tap holds no id', blocks: [{ id: 'no-id', title: 'A lodger', tap: { npc: null }, box: [{ p: 'She owes rent.' }] }], rowId: 'no-id', refused: NOBODY, hidden: ['A lodger', 'owes rent'] },
  {
    what: 'a creature: the name and the words, never the stat line or what it does',
    blocks: [{ id: 'adder', title: 'Fen adder', box: [{ p: 'A coil of wet scales.' }, { statLine: STAT_LINE, statBlockId: 'sb-adder' }, { lead: 'Venom', text: 'Save or sleep.' }, { list: ['Strikes first'] }] }],
    rowId: 'adder',
    named: true,
    reads: { kind: 'box', title: 'Fen adder', blocks: [{ kind: 'p', text: 'A coil of wet scales.' }] },
    hidden: [STAT_LINE, 'sb-adder', 'Venom', 'Save or sleep', 'Strikes first'],
  },
  {
    what: 'a creature with only a stat line under its name: the name alone',
    blocks: [{ id: 'newt', title: 'Grey newt', box: [{ statLine: 'Grey newt: armour 9', statBlockId: 'sb-newt' }] }],
    rowId: 'newt',
    named: true,
    reads: { kind: 'h', text: 'Grey newt' },
    hidden: ['armour 9'],
  },
  { what: "a creature with a name for players: that one for its title, by an old id too", blocks: [{ id: 'rider', title: 'The drowned king', box: [{ p: 'Reeds hang from his spurs.' }, { statLine: 'King: armour 3', statBlockId: 'sb-king-old' }] }], rowId: 'rider', named: true, reads: { kind: 'box', title: 'A pale rider', blocks: [{ kind: 'p', text: 'Reeds hang from his spurs.' }] }, hidden: ['drowned king', 'King'] },
  { what: "a creature whose name for players can't be read: no title", blocks: [{ id: 'rider-odd', title: 'The drowned prince', box: [{ p: 'He drips.' }, { statLine: 'Prince: armour 5', statBlockId: 'sb-prince' }] }], rowId: 'rider-odd', reads: { kind: 'box', title: null, blocks: [{ kind: 'p', text: 'He drips.' }] }, hidden: ['drowned prince', 'Prince'] },
  { what: "two creatures, one with a name for players: no title", blocks: [{ id: 'riders', title: 'The drowned king and his hound', box: [{ p: 'Hooves, and a bark.' }, { statLine: 'King: armour 3', statBlockId: 'sb-king' }, { statLine: 'Hound: armour 7', statBlockId: 'sb-hound' }] }], rowId: 'riders', reads: { kind: 'box', title: null, blocks: [{ kind: 'p', text: 'Hooves, and a bark.' }] }, hidden: ['drowned king', 'King', 'Hound:'] },
  { what: "a creature with no name for players: the box's title", blocks: [{ id: 'hound', title: 'Weir hound', box: [{ p: 'It shakes itself.' }, { statLine: 'Hound: armour 7', statBlockId: 'sb-hound' }] }], rowId: 'hound', named: true, reads: { kind: 'box', title: 'Weir hound', blocks: [{ kind: 'p', text: 'It shakes itself.' }] }, hidden: ['Hound:'] },
  { what: "an item's box: its words, its title marked as a name", blocks: [{ id: 'whistle', title: 'Tin whistle', tap: { item: 'tin-whistle' }, box: [{ p: 'Dented, and damp.' }] }], rowId: 'whistle', named: true, reads: { kind: 'box', title: 'Tin whistle', blocks: [{ kind: 'p', text: 'Dented, and damp.' }] }, hidden: ['tin-whistle'] },
  { what: "a trap's box whose stat line names no creature: no mark, as a rule's box", blocks: [{ id: 'snare', title: 'Loose slates', box: [{ p: 'The slates shift.' }, { statLine: 'Falling slates: 1d6' }] }], rowId: 'snare', reads: { kind: 'box', title: 'Loose slates', blocks: [{ kind: 'p', text: 'The slates shift.' }] }, hidden: ['Falling slates', 'Slate trap'] },
  { what: "a trap's box that names a creature: marked as any creature's, so its look tells nothing", blocks: [{ id: 'mimic', title: 'Reed heron', box: [{ p: 'It stands very still.' }, { statLine: 'Heron: armour 6', statBlockId: 'sb-heron' }] }], rowId: 'mimic', named: true, reads: { kind: 'box', title: 'Reed heron', blocks: [{ kind: 'p', text: 'It stands very still.' }] }, hidden: ['Heron: armour', 'False heron'] },
  { what: "an item's box that is a trap's row: marked as any item's, so its look tells nothing", blocks: [{ id: 'chest', title: 'Tarred chest', tap: { item: 'tarred-chest' }, box: [{ p: 'It smells of fish.' }] }], rowId: 'chest', named: true, reads: { kind: 'box', title: 'Tarred chest', blocks: [{ kind: 'p', text: 'It smells of fish.' }] }, hidden: ['Chest needle'] },
  { what: "a person's box that is a trap's row: the person, marked as any other, so their look tells nothing", blocks: [{ id: 'beggar', title: 'Pell, bait', tap: { npc: 'npc-isolde-blank' }, box: [{ p: 'Pell springs the net.' }] }], rowId: 'beggar', named: true, reads: { kind: 'box', title: 'Pell Rushcutter', blocks: [{ kind: 'p', text: 'Wet to the knees.' }] }, hidden: ['bait', 'springs the net', 'False beggar'] },
  { what: "a rule's box with a stat line", blocks: [{ id: 'tide-rule', title: 'High water', tap: { rule: 'bar-the-door' }, box: [{ p: 'The mill floods.' }, { statLine: 'Flood: 1d4' }] }], rowId: 'tide-rule', reads: { kind: 'box', title: 'High water', blocks: [{ kind: 'p', text: 'The mill floods.' }] }, hidden: ['Flood: 1d4'] },
  { what: "an item's box read aloud", blocks: [{ id: 'bell-aloud', aloud: true, title: 'A frayed bell rope', tap: { item: 'tin-whistle' }, box: [{ p: 'It is wet.' }] }], rowId: 'bell-aloud', aloud: true, reads: { kind: 'box', title: 'A frayed bell rope', blocks: [{ kind: 'p', text: 'It is wet.' }] } },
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
  { what: 'a table with a title for players (its link mark plain): that title, never the printed one', blocks: [titled('thefts', 'What the drowned warden stole', ' In the [[place:peg-nook|peg room]] ')], rowId: 'thefts', tableRow: 0, reads: table('In the peg room', ['Thing'], ['A wet cloak']), hidden: ['drowned warden', 'peg-nook', 'playerView'] },
  { what: 'a table whose title for players is blank: the printed title', blocks: [titled('thefts-blank', 'On the pegs', ' ')], rowId: 'thefts-blank', tableRow: 0, reads: table('On the pegs', ['Thing'], ['A wet cloak']) },
  { what: 'a table whose title for players is null: the printed title', blocks: [titled('thefts-null', 'On the hooks', null)], rowId: 'thefts-null', tableRow: 0, reads: table('On the hooks', ['Thing'], ['A wet cloak']) },
  { what: 'a table whose title for players is a number: no title, never the printed one', blocks: [titled('thefts-number', 'Traps of the drowned warden', 7)], rowId: 'thefts-number', tableRow: 0, reads: table('', ['Thing'], ['A wet cloak']), hidden: ['drowned warden'] },
  { what: 'a table whose title for players is a list: no title', blocks: [titled('thefts-list', 'Lies of the drowned warden', ['In the loft'])], rowId: 'thefts-list', tableRow: 0, reads: table('', ['Thing'], ['A wet cloak']), hidden: ['drowned warden', 'In the loft'] },
  { what: 'a table whose title for players has 201 characters: no title', blocks: [titled('thefts-long', 'Debts of the drowned warden', 'y'.repeat(201))], rowId: 'thefts-long', tableRow: 0, reads: table('', ['Thing'], ['A wet cloak']), hidden: ['drowned warden', 'y'.repeat(20)] },
  { what: 'a table whose title for players has 200 characters: that title', blocks: [titled('thefts-full', 'Graves of the drowned warden', 'z'.repeat(200))], rowId: 'thefts-full', tableRow: 0, reads: table('z'.repeat(200), ['Thing'], ['A wet cloak']), hidden: ['drowned warden'] },
  { what: 'a table by id with a name for players (its link mark plain): that name, never the printed one', blocks: [{ id: 'by-id', tableRef: 'reed-thefts' }], rowId: 'by-id', tableRow: 0, reads: table('In the cloakroom', [], ['A wet cloak']), hidden: ['false ferryman', 'cloak-nook', 'reed-thefts'] },
  { what: 'a table by id with a blank name for players: the printed name', blocks: [{ id: 'by-id-blank', tableRef: 'reed-thefts-blank' }], rowId: 'by-id-blank', tableRow: 0, reads: table('Reed lodgers', [], ['A wet cloak']) },
  { what: "a table by id whose name for players isn't words: no title", blocks: [{ id: 'by-id-odd', tableRef: 'reed-thefts-odd' }], rowId: 'by-id-odd', tableRow: 0, reads: table('', [], ['A wet cloak']), hidden: ['false ferryman'] },
  { what: 'a table by id whose name for players the pack keeps for the GM: no title', blocks: [{ id: 'by-id-kept', tableRef: 'reed-thefts-kept' }], rowId: 'by-id-kept', tableRow: 0, reads: table('', [], ['A wet cloak']), hidden: ['false ferryman', 'Under the ferry bench'] },
  { what: 'a table by id whose printed name the pack keeps for the GM, with none for players: no title', blocks: [{ id: 'by-id-nameless', tableRef: 'reed-thefts-nameless' }], rowId: 'by-id-nameless', tableRow: 0, reads: table('', [], ['A wet cloak']), hidden: ['false ferryman'] },
  { what: 'a table by id whose printed name the pack keeps for the GM, with one for players: that name', blocks: [{ id: 'by-id-masked', tableRef: 'reed-thefts-masked' }], rowId: 'by-id-masked', tableRow: 0, reads: table('By the ferry steps', [], ['A wet cloak']), hidden: ['false ferryman'] },
  { what: "a table whose playerView is words, not an object: no title, never the printed one", blocks: [titled('thefts-words', 'Songs of the drowned warden', null, 'In the hayloft')], rowId: 'thefts-words', tableRow: 0, reads: table('', ['Thing'], ['A wet cloak']), hidden: ['drowned warden', 'In the hayloft'] },
  { what: "a table whose title for players stands under a pack table's key: no title", blocks: [titled('thefts-key', 'Keys of the drowned warden', null, { name: 'By the stove' })], rowId: 'thefts-key', tableRow: 0, reads: table('', ['Thing'], ['A wet cloak']), hidden: ['drowned warden', 'By the stove'] },
  { what: 'a table whose playerView is empty: the printed title', blocks: [titled('thefts-empty', 'On the shelf', null, {})], rowId: 'thefts-empty', tableRow: 0, reads: table('On the shelf', ['Thing'], ['A wet cloak']) },
  { what: "a table by id whose name for players stands under the key of a table in the text: no title", blocks: [{ id: 'by-id-key', tableRef: 'reed-thefts-key' }], rowId: 'by-id-key', tableRow: 0, reads: table('', [], ['A wet cloak']), hidden: ['false ferryman', 'By the ferry rope'] },
  { what: 'a table by id whose playerView is words, not an object: no title', blocks: [{ id: 'by-id-words', tableRef: 'reed-thefts-words' }], rowId: 'by-id-words', tableRow: 0, reads: table('', [], ['A wet cloak']), hidden: ['false ferryman', 'By the ferry post'] },
  { what: 'a table by id with no name of its own: no title, never its id', blocks: [{ id: 'by-id-unnamed', tableRef: 'reed-unnamed' }], rowId: 'by-id-unnamed', tableRow: 0, reads: table('', [], ['A wet cloak']), hidden: ['reed-unnamed'] },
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
