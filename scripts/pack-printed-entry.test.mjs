// The pack checker on an entry's whole printed text (PLT6 of spec player-tab, #1830; #554): a patron's and a trait-list
// entry's `spread`, what a spread must not hold, a spread beside the app's fields, and a class's `restrictions`. Every
// name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPackJson } from '../src/modules/library/packFile.ts';
import { printedEntryFindings } from './pack-printed-entry.mjs';
import { ruleTextErrors } from './pack-rule-text.mjs';

const CULT = 'Wayside shrines with a lamp that is never let go out. The keepers meet at the drowned mill on the longest night.';
const patron = (blocks, more = {}) => ({
  id: 'lamp-lord',
  name: 'The Lamp Lord',
  followers: { classes: ['warden'] },
  holySymbol: 'A lantern with an open shutter.',
  holyGarb: [{ atSpellLevel: 0, text: 'A grey cloak.' }],
  cult: CULT,
  statBlockId: 'lamp-lord-block',
  spread: { blocks },
  ...more,
});
const PATRON_BLOCKS = [{ lead: 'Holy symbol', text: 'A lantern with an open shutter.' }, { lead: 'Garb', text: 'A grey cloak.' }, { source: 'p. 40' }];
const texts = (file, level) => printedEntryFindings(file).filter((f) => f.level === level).map((f) => f.text);
const errors = (blocks, more) => texts({ patrons: [patron(blocks, more)] }, 'error');

const check = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-printed-entry-'));
  try {
    const path = join(dir, 'pack.json');
    writeFileSync(path, JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, meta: { id: 'fen', name: 'Fen', kind: 'setting' }, ...file }));
    const { stdout, status } = spawnSync(process.execPath, ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
    return { stdout, status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('a spread on a patron and a trait-list entry', () => {
  // Purpose: the importer keeps a background's or a trade's spread as written, with no note about it.
  it("is kept on a trait list's entry by the import", () => {
    const entries = [{ id: 'eeler', name: 'Eeler', spread: { blocks: [{ p: 'You know every weir.' }] } }];
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, meta: { id: 'fen', name: 'Fen', kind: 'setting' }, traitLists: [{ id: 'trades', name: 'Trades', entries }] }));
    expect(read.ok && read.pack.entries[0].data.entries).toEqual(entries);
    expect(read.ok && read.pack.warnings).toEqual([]);
  });

  // Purpose: a spread in blocks passes on both, and one the reader can't use is an error on both, as on a class.
  it('goes through the rule text checks', () => {
    const trades = (spread) => [{ id: 'trades', name: 'Trades', entries: [{ id: 'eeler', name: 'Eeler', spread }] }];
    const good = { patrons: [patron(PATRON_BLOCKS)], traitLists: trades({ blocks: [{ p: 'You know every weir.' }] }) };
    expect(ruleTextErrors(good)).toEqual([]);
    expect(printedEntryFindings(good)).toEqual([]);
    const bad = { patrons: [patron([{ lead: 'Garb' }])], traitLists: trades({ blocks: 'words' }) };
    expect(ruleTextErrors(bad)).toEqual([
      'patrons[0].spread: block 1 (lead "Garb") has no text; left out.',
      "traitLists[0].entries[0].spread: The text's blocks should be a list of blocks; left out.",
    ]);
  });
});

describe("what is the GM's stays out of a patron's spread", () => {
  // Purpose: the checker refuses the pack (exit 1) and says that the two fields stay apart; without the words it passes.
  it('refuses a pack whose spread holds the cult', () => {
    const pack = (blocks) => ({ patrons: [patron(blocks)], statBlocks: [{ id: 'lamp-lord-block', name: 'Lamp lord', hp: '9d8' }] });
    const refused = check(pack([...PATRON_BLOCKS, { h: 'Cult' }, { p: CULT }]));
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('Error: patrons[0].spread holds words of its cult ("wayside shrines with a lamp that is never"). Players read it; cult and statBlockId stay apart, each in its own field.');
    expect(check(pack(PATRON_BLOCKS)).status).toBe(0);
  });

  // Purpose: the words are found wherever a player could read them (a table's cell, a box, a list, a lead), in other
  // capitals and punctuation, and when only one sentence or a long part of one was copied.
  it.each([
    ['one sentence, in capitals', { p: 'WAYSIDE SHRINES, with a lamp: that is never let go out!' }],
    ['a long part of a sentence', { p: 'It is said the keepers meet at the drowned mill on Fridays.' }],
    ["a table's cell", { table: { title: 'Rites', columns: ['Rite', 'Where'], rows: [['Lamps', CULT]] } }],
    ['a list in a box', { box: [{ list: [CULT] }] }],
    ['a lead', { lead: 'Cult', text: CULT }],
  ])('finds the cult in %s', (_, block) => {
    expect(errors([block])).toHaveLength(1);
  });

  // Purpose: a cult of a few words is found whole, and only as whole words; a few common words shared by chance, or a
  // cult that is absent, are no error.
  it('does not refuse words that only look like the cult', () => {
    expect(errors([{ p: 'The mill keepers.' }], { cult: 'Mill keepers.' })).toHaveLength(1);
    expect(errors([{ p: 'The windmill keepers.' }], { cult: 'Mill keepers.' })).toEqual([]);
    expect(errors([{ p: 'A lamp that is never sold.' }])).toEqual([]);
    expect(errors([{ p: 'Any words.' }], { cult: undefined })).toEqual([]);
  });

  // Purpose: what an honest pack shares with its cult is no error: a cult of one word, the patron's own name as a
  // heading of the cult, and the same page reference.
  it('does not refuse one common word, the name or the pages', () => {
    expect(errors([{ p: 'Armour: none.' }], { cult: 'None.' })).toEqual([]);
    const cult = { blocks: [{ h: 'The Lamp Lord' }, { p: 'Its keepers wear no shoes.' }, { source: 'pp. 40 to 41' }] };
    expect(errors([{ h: 'The Lamp Lord' }, { p: 'A god of light.' }, { source: 'pp. 40 to 41' }], { cult })).toEqual([]);
  });

  // Purpose: the database hides a cult whatever its shape, so its words are found in every shape, one the app's reader
  // can't use included, and with a link in it.
  it.each([
    ['blocks with a link', { blocks: [{ p: 'They hide under the [[place:old-mill|old mill]] by day.' }] }],
    ["a table's cell", { blocks: [{ table: { columns: ['Where'], rows: [['They hide under the old mill by day.']] } }] }],
    ['a list of lines', ['They wear grey.', 'They hide under the old mill by day.']],
    ['an unknown shape', { text: 'They hide under the old mill by day.' }],
  ])('finds a cult written as %s', (_, cult) => {
    expect(errors([{ p: 'They hide under the old mill by day.' }], { cult })).toHaveLength(1);
  });

  // Purpose: the id of the GM's stat block is refused as a mark's id or in a link the app would follow, spaces and a
  // pack's id included; the same letters in words, or in a link to another kind of thing, are not.
  it('refuses a mark or a link to its stat block', () => {
    const link = (target) => ({ p: `See [[${target}|the lord]].` });
    for (const block of [link('statBlock:lamp-lord-block'), link('statBlock: lamp-lord-block '), link('statBlock:fen: lamp-lord-block'), { p: 'He waits.', tap: { fight: 'lamp-lord-block' } }, { p: 'He waits.', tap: { fight: ['eel', ' lamp-lord-block '] } }]) {
      expect(errors([block])).toEqual([expect.stringContaining('patrons[0].spread names its statBlockId.')]);
    }
    expect(errors([{ h: 'lord' }, { p: 'A lord of lamps.' }, link('npc:lord')], { statBlockId: 'lord' })).toEqual([]);
  });

  // Purpose: the stat block itself is the GM's: a stat line in the spread is refused, and so are the words of the block.
  it("refuses a stat line and the stat block's words", () => {
    expect(errors([{ statLine: 'HD 9, AC 2.' }])).toEqual([expect.stringContaining('patrons[0].spread has a statLine.')]);
    const statBlocks = [{ id: 'lamp-lord-block', name: 'The Lamp Lord', description: 'Burns all who touch it.' }];
    const found = (p) => texts({ patrons: [patron([{ p }])], statBlocks }, 'error');
    expect(found('It burns all who touch it.')).toEqual([expect.stringContaining('holds words of its stat block')]);
    expect(found('The Lamp Lord is kind.')).toEqual([]);
  });

  // Purpose: a field an entry of any kind lists in gmOnly is as secret as a cult, and the note on differing fields never
  // asks for its words in the spread; a spread kept for the GM itself may hold them.
  it("keeps every gmOnly field's words out of a spread", () => {
    const warden = (p, gmOnly) => ({ classes: [{ id: 'warden', gmOnly, notes: 'Wardens are drowned at sixty.', spread: { blocks: [{ p }] } }] });
    expect(texts(warden('Wardens are drowned at sixty.', ['notes']), 'error')).toEqual([expect.stringContaining('classes[0].spread holds words of its notes')]);
    expect(printedEntryFindings(warden('Wardens tend lamps.', ['notes']))).toEqual([]);
    expect(printedEntryFindings(warden('Wardens are drowned at sixty.', ['notes', 'spread']))).toEqual([]);
  });

  // Purpose: the database reads gmOnly only as a list, so `gmOnly: true` on a patron keeps nothing from players and the
  // spread is still searched.
  it('still refuses the cult on a patron marked gmOnly: true', () => {
    expect(errors([{ p: CULT }], { gmOnly: true })).toEqual([expect.stringContaining('holds words of its cult')]);
  });

  // Purpose: the hidden fields are those the database hides: a trait list's own, never one of its entries', and one
  // labelled field.
  it("reads a trait list's own gmOnly, and a labelled field", () => {
    const secret = 'The guild pays the smugglers.';
    const lists = (list, more = {}) => ({ traitLists: [{ id: 'trades', ...list, entries: [{ id: 'eeler', spread: { blocks: [{ p: secret }] }, ...more }] }] });
    expect(texts(lists({ gmOnly: ['notes'], notes: secret }), 'error')).toEqual([expect.stringContaining('traitLists[0].entries[0].spread holds words of its notes')]);
    expect(texts(lists({ gmOnly: ['entries'], notes: secret }), 'error')).toEqual([]);
    expect(printedEntryFindings(lists({}, { gmOnly: ['notes'], notes: secret }))).toEqual([{ level: 'note', text: "traitLists[0].entries[0].gmOnly hides nothing: only the trait list's own gmOnly does." }]);
    const labelled = { classes: [{ id: 'warden', gmOnly: ['fields.Secret'], fields: { Secret: secret }, spread: { blocks: [{ p: secret }] } }] };
    expect(texts(labelled, 'error')).toEqual([expect.stringContaining('classes[0].spread holds words of its fields.Secret')]);
  });

  // Purpose: with the block in the file, its id, its name and its short labels in the patron's own printed words are no
  // error, nor is a line the pack gives players in the patron's own field.
  it("does not refuse the block's id, name or labels, nor the patron's own words", () => {
    const statBlocks = [{ id: 'lord-of-lamps', name: 'Olm the Lamp Lord', alignment: 'Lawful or neutral', description: 'A tall man of glass and flame.' }];
    const olm = patron([{ p: 'Olm the Lamp Lord is a lord of lamps.' }, { lead: 'Alignment', text: 'Lawful or neutral' }, { p: 'A tall man of glass and flame.' }], { statBlockId: 'lord-of-lamps', depiction: 'A tall man of glass and flame.' });
    expect(texts({ patrons: [olm], statBlocks }, 'error')).toEqual([]);
    expect(texts({ patrons: [{ ...olm, depiction: undefined }], statBlocks }, 'error')).toHaveLength(1);
    expect(texts({ patrons: [{ ...olm, depiction: undefined, title: 'A tall man of glass and flame' }], statBlocks }, 'error')).toEqual([]);
  });

  // Purpose: after-level text a class keeps for the GM is as secret as any other hidden field.
  it("keeps a hidden after-level text's words out of the spread", () => {
    const text = 'The wardens drown their eldest.';
    const file = { classes: [{ id: 'warden', gmOnly: ['afterLevel'], afterLevel: [{ level: 5, text }], spread: { blocks: [{ p: text }] } }] };
    expect(texts(file, 'error')).toEqual([expect.stringContaining('classes[0].spread holds words of its afterLevel')]);
  });

  // Purpose: the importer hides who wrote an entry, so its provenance's words in the printed text or in a patron's other
  // field are a warning, a trait list's in its entries too; an older pack that cites its publication still passes, and a
  // source block may name the same one.
  it('warns of the provenance in what players read', () => {
    const provenance = 'Written by Old Tam of the Weir.';
    const found = (file) => printedEntryFindings(file).map((f) => `${f.level} ${f.text}`);
    const spread = { blocks: [{ p: provenance }] };
    const warning = (path) => `warning ${path} holds words of its provenance ("written by old tam of the weir"). Players read it; look whether it tells what only the GM may know.`;
    expect(found({ patrons: [patron(spread.blocks, { provenance, description: provenance, holySymbol: undefined, holyGarb: undefined })] })).toEqual([warning('patrons[0].spread'), warning('patrons[0].description')]);
    expect(found({ classes: [{ id: 'warden', gmOnly: ['provenance'], provenance, spread }] })).toEqual([warning('classes[0].spread')]);
    expect(found({ traitLists: [{ id: 'trades', provenance, entries: [{ id: 'eeler', spread }] }] })).toEqual([warning('traitLists[0].entries[0].spread')]);
    const cited = { id: 'warden', provenance: 'The Fen Zine, issue 3', spread: { blocks: [{ p: 'Tends lamps.' }, { source: 'The Fen Zine, issue 3, p. 12' }] } };
    expect(found({ classes: [cited] })).toEqual([]);
    expect(found({ patrons: [patron(PATRON_BLOCKS, { provenance: cited.provenance, source: 'The Fen Zine, issue 3, p. 12' })] })).toEqual([]);
  });

  // Purpose: a name with an initial is found, the entry's own name is no secret, and the provenance itself is no field
  // players read.
  it('finds an initial in the provenance, and never warns of the provenance itself', () => {
    const warden = (provenance, p) => texts({ classes: [{ id: 'warden', name: 'Lamp Warden', provenance, spread: { blocks: [{ p }] } }] }, 'warning');
    expect(warden('Written by A. Marsh', 'Written by A. Marsh for the zine.')).toHaveLength(1);
    expect(warden('Lamp Warden', 'A lamp warden tends lamps.')).toEqual([]);
    expect(texts({ patrons: [patron(PATRON_BLOCKS, { provenance: CULT })] }, 'warning')).toEqual([]);
  });

  // Purpose: only a trait list's own provenance is hidden, so one on an entry is a warning.
  it("warns of a provenance on a trait list's entry", () => {
    const entries = [{ id: 'eeler', provenance: 'A letter.' }];
    expect(printedEntryFindings({ traitLists: [{ id: 'trades', provenance: 'A letter.', entries }] })).toEqual([
      { level: 'warning', text: "traitLists[0].entries[0].provenance reaches players: only the trait list's own provenance is hidden. Put it there." },
    ]);
  });

  // Purpose: two or three words of a hidden field may be shared by chance or be a secret name, so they are a warning and
  // never an error, where the same words of a cult are an error.
  it('warns of a short hidden field that is no cult', () => {
    const race = { id: 'reed-folk', gmOnly: ['trueName'], trueName: 'Varn the Drowned', spread: { blocks: [{ p: 'They serve Varn the Drowned.' }] } };
    expect(printedEntryFindings({ races: [race] })).toEqual([{ level: 'warning', text: 'races[0].spread holds words of its trueName ("varn the drowned"). Players read it; look whether it tells what only the GM may know.' }]);
    expect(errors([{ p: 'They serve Varn the Drowned.' }], { cult: 'Varn the Drowned' })).toHaveLength(1);
  });

  // Purpose: after-level text players read is refused when it quotes a spread kept for the GM.
  it("keeps a hidden spread's words out of the after-level text", () => {
    const text = 'The wardens answer to the drowned king alone.';
    const file = { classes: [{ id: 'warden', gmOnly: ['spread'], spread: { blocks: [{ p: text }] }, afterLevel: [{ level: 3, text }] }] };
    expect(texts(file, 'error')).toEqual([expect.stringContaining('classes[0].afterLevel holds words of its spread')]);
  });

  // Purpose: a hidden label inside `fields`, and a hidden spread that prints the patron's open fields, are no warning on
  // those fields; a cult also listed in gmOnly is named once.
  it('reads the hidden keys once, and only where they are hidden', () => {
    const secret = 'The guild pays the smugglers.';
    const hiddenLabel = (fields) => texts({ patrons: [patron(PATRON_BLOCKS, { gmOnly: ['fields.Secret'], fields })] }, 'warning');
    expect(hiddenLabel({ Secret: secret, Home: 'The weir.' })).toEqual([]);
    for (const Home of [secret, { Secret: secret }]) expect(hiddenLabel({ Secret: secret, Home })).toEqual([expect.stringContaining('patrons[0].fields holds words of its fields.Secret')]);
    expect(printedEntryFindings({ patrons: [patron(PATRON_BLOCKS, { gmOnly: ['spread'] })] })).toEqual([]);
    const listed = errors([{ p: CULT }], { gmOnly: ['cult', 'statBlockId'] });
    expect(listed).toHaveLength(1);
    expect(listed[0].match(/its cult \(/g)).toHaveLength(1);
  });

  // Purpose: a source line may cite the publication a provenance names, and no other secret: players read source lines.
  it('looks for a short hidden field in a source line', () => {
    const hidden = { gmOnly: ['trueName'], trueName: 'Varn the Drowned' };
    const source = 'Varn the Drowned, p. 3';
    const words = expect.stringContaining('holds words of its trueName ("varn the drowned")');
    expect(texts({ races: [{ id: 'reed-folk', ...hidden, spread: { blocks: [{ p: 'They serve.' }, { source }] } }] }, 'warning')).toEqual([words]);
    expect(texts({ patrons: [patron(PATRON_BLOCKS, { ...hidden, source })] }, 'warning')).toEqual([words]);
  });

  // Purpose: a full stop after one letter may end a sentence or an initial, so a provenance is looked for both ways, and
  // joined initials are found as spaced ones are.
  it('reads a single letter in a provenance both ways', () => {
    const found = (provenance, p) => texts({ classes: [{ id: 'warden', provenance, spread: { blocks: [{ p }] } }] }, 'warning');
    expect(found('Taken from appendix B. The author betrayed the guild.', 'The author betrayed the guild.')).toHaveLength(1);
    for (const name of ['J.R. Marsh', 'J. R. Marsh']) expect(found(name, `By ${name}.`)).toHaveLength(1);
  });

  // Purpose: words of a spread kept for the GM are still a warning in a patron's field, unless the book gives players the
  // same words in the patron's own fields.
  it("looks for a hidden spread's words in a patron's other fields", () => {
    const text = 'The wardens answer to the drowned king alone.';
    const found = printedEntryFindings({ patrons: [patron([...PATRON_BLOCKS, { p: text }], { gmOnly: ['spread'], notes: text })] });
    expect(found).toEqual([{ level: 'warning', text: expect.stringContaining('patrons[0].notes holds words of its spread') }]);
  });

  // Purpose: an entry's provenance that says nothing, or stands in a list whose entries are all hidden, reaches nobody.
  it('says nothing of a provenance that reaches no player', () => {
    const lists = (provenance, more) => printedEntryFindings({ traitLists: [{ id: 'trades', ...more, entries: [{ id: 'eeler', provenance }] }] });
    for (const empty of [null, '', ' ']) expect(lists(empty)).toEqual([]);
    expect(lists('A letter.', { gmOnly: ['entries'] })).toEqual([]);
    expect(lists('A letter.')).toHaveLength(1);
  });

  // Purpose: the softer findings never fail a pack that was valid before: the checker prints them and exits 0.
  it('passes a pack with only warnings', () => {
    const warden = { id: 'warden', name: 'Warden', gmOnly: ['trueName'], trueName: 'Varn the Drowned', provenance: 'The Fen Zine, issue 3', spread: { blocks: [{ p: 'Varn the Drowned came from The Fen Zine, issue 3.' }] } };
    const run = check({ classes: [warden] });
    expect(run.stdout).toContain('classes[0].spread holds words of its provenance');
    expect(run.stdout).toContain('holds words of its trueName');
    expect(run.status).toBe(0);
  });

  // Purpose: a page reference inside the cult's words, and a phrase of three words, are no error.
  it('does not refuse a page reference or a short phrase', () => {
    expect(errors([{ p: 'A god of light.' }, { source: 'pp. 40 to 41' }], { cult: 'Its keepers wear no shoes. (See pp. 40 to 41.)' })).toEqual([]);
    expect(errors([{ p: 'Among the fen folk they are feared and loved.' }], { cult: 'They are feared. Its keepers wear no shoes.' })).toEqual([]);
  });

  // Purpose: a player's device gets a patron's other fields too: after-level text is refused as the spread is, and noted
  // as not read; the cult's words in any other field are a warning, so an older pack still passes.
  it("looks in a patron's other fields", () => {
    const more = { afterLevel: [{ level: 5, text: CULT }], description: CULT };
    const found = printedEntryFindings({ patrons: [patron([...PATRON_BLOCKS, { p: 'x' }], more)] }).map((f) => `${f.level} ${f.text}`);
    expect(found).toEqual([
      expect.stringMatching(/^error patrons\[0\]\.afterLevel holds words of its cult/),
      expect.stringMatching(/^warning patrons\[0\]\.description holds words of its cult/),
      expect.stringMatching(/^note patrons\[0\]\.spread doesn't hold the words of description/),
      expect.stringMatching(/^note patrons\[0\]\.afterLevel is read only on a class and a kindred/),
    ]);
  });
});

describe('a spread beside the fields the app reads', () => {
  // Purpose: a field whose words the spread lacks is named, on each kind of entry; the same words set out otherwise
  // (a lead-in, a table's cell, capitals) are no difference, and neither is the pack's own blurb.
  it('names each field that differs', () => {
    const file = {
      classes: [{ id: 'warden', blurb: 'Tends lamps.', restrictions: ['No shields.', 'No oaths.'], abilities: [{ name: 'Lamp word', note: 'Lights a lamp at will.' }], spread: { blocks: [{ table: { columns: ['Rule'], rows: [['No shields']] } }] }, afterLevel: [{ level: 5, text: 'Lights a lamp at will.' }] }],
      races: [{ id: 'reed-folk', description: 'Tall and thin.', spread: { blocks: [{ p: 'Tall and quiet.' }] } }],
      patrons: [patron(PATRON_BLOCKS, { marks: [{ atSpellLevel: 1, text: 'Eyes that shine.' }], spells: { note: 'Pray at dusk.' } })],
      traitLists: [{ id: 'trades', entries: [{ id: 'eeler', notes: 'Knows every weir.', spread: { blocks: [{ p: 'Knows every eel.' }] } }] }],
    };
    expect(texts(file, 'note')).toEqual([
      "classes[0].spread doesn't hold the words of restrictions[1]; compare both with the book.",
      "races[0].spread doesn't hold the words of description; compare both with the book.",
      "patrons[0].spread doesn't hold the words of marks[0].text, spells.note; compare both with the book.",
      "traitLists[0].entries[0].spread doesn't hold the words of notes; compare both with the book.",
    ]);
  });

  // Purpose: the same words are no difference when a list is numbered or a lead-in's keys stand in another order.
  it('sees no difference in a numbered list or a lead written the other way round', () => {
    const numbered = { blocks: [{ tableRef: 'reed-folk-ages' }, { list: ['Bow.', 'Light the lamp.'], numbered: true }] };
    const blocks = [numbered.blocks[1], { text: 'Never at noon.', lead: 'When' }];
    expect(printedEntryFindings({ races: [{ id: 'reed-folk', notes: numbered, description: 'When. Never at noon.', spread: { blocks } }] })).toEqual([]);
  });

  // Purpose: an entry with no spread, as every older pack's, earns nothing, and odd input never stops the checker.
  it('says nothing without a spread', () => {
    expect(printedEntryFindings({ classes: [{ id: 'warden', notes: 'Words.' }], patrons: [patron([], { spread: undefined })], races: [null], traitLists: [{ entries: 'x' }] })).toEqual([]);
    for (const odd of [null, [], { classes: 'x', patrons: [{ spread: 3, cult: 4, marks: 'x', spells: [] }] }]) expect(printedEntryFindings(odd)).toEqual([]);
  });
});

describe("a class's restrictions (#554)", () => {
  // Purpose: a list of the book's lines passes; one string, or a line that isn't words, is a warning, and exit 0.
  it('are a list of lines', () => {
    const warnings = (restrictions) => texts({ classes: [{ id: 'warden', restrictions }] }, 'warning');
    expect(warnings(['Shields: none.', 'Oaths: none.'])).toEqual([]);
    for (const absent of [undefined, null]) expect(warnings(absent)).toEqual([]);
    for (const wrong of ['No shields.', [''], [{ text: 'No shields.' }], {}]) expect(warnings(wrong)).toHaveLength(1);
    const run = check({ classes: [{ id: 'warden', name: 'Warden', restrictions: 'No shields.' }] });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("classes[0].restrictions should be a list of the book's lines");
  });
});
