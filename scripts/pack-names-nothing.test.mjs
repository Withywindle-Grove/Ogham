// The pack checker's note on an id that names nothing (scripts/pack-names-nothing.mjs; #2094, point 1). Every pack is
// invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nothingNamedNotes, nothingNamedStackNotes } from './pack-names-nothing.mjs';

const pack = (parts, meta = {}) => ({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'fen', name: 'Fen', kind: 'adventure', ...meta }, ...parts });
const table = (id, extra = {}) => ({ id, name: id, description: 'd', die: 'd6', rows: [{ min: 1, max: 6, result: 'Reeds' }], ...extra });
const row = (extra) => [{ min: 1, max: 6, result: 'x', ...extra }];
const nothing = (at, id, kind) => `${at} names "${id}", which isn't ${kind} in this pack (fine if another attached pack has it).`;

describe('one file alone', () => {
  // Purpose: each field that names an entry by a plain id is said when the pack has no such entry, with the entry it
  // sits in, the id, and the kind it should be; two in one list are two notes.
  it('names the entry, the id and the kind for every field', () => {
    const file = pack({
      npcs: [{ id: 'oswy', name: 'Oswy', statBlockId: 'no-block' }],
      statBlocks: [{ id: 'lurker', name: 'Bog lurker', tables: [{ tableId: 'no-table' }], conjures: [{ statBlockIds: ['no-one', 'no-two'] }] }],
      tables: [table('finds', { rows: row({ tableRef: 'no-sub', treasure: [{ text: 'Hook', itemId: 'no-hook' }] }) })],
      locations: [{ id: 'quay', name: 'Quay', treasure: [{ text: 'Rope', itemId: 'no-rope' }], playerView: { people: [{ npcId: 'no-person', text: 'One' }] } }],
      patrons: [{ id: 'reed-king', name: 'Reed king', gifts: [{ spellId: 'no-spell' }] }],
    });
    expect(nothingNamedNotes(file).sort()).toEqual(
      [
        nothing('npcs: "oswy": statBlockId', 'no-block', 'a stat block'),
        nothing('statBlocks: "lurker": tables[0].tableId', 'no-table', 'a table'),
        nothing('statBlocks: "lurker": conjures[0].statBlockIds', 'no-one', 'a stat block'),
        nothing('statBlocks: "lurker": conjures[0].statBlockIds', 'no-two', 'a stat block'),
        nothing('tables: "finds": rows[0].tableRef', 'no-sub', 'a table'),
        nothing('tables: "finds": rows[0].treasure[0].itemId', 'no-hook', 'an item'),
        nothing('locations: "quay": treasure[0].itemId', 'no-rope', 'an item'),
        nothing('locations: "quay": playerView.people[0].npcId', 'no-person', 'a person'),
        nothing('patrons: "reed-king": gifts[0].spellId', 'no-spell', 'a spell'),
      ].sort(),
    );
  });

  // Purpose: an id that names an entry is quiet, also by an old id in `replaces`, as the app finds it; the same id with
  // other capitals is another id.
  it('is quiet for an id the app finds', () => {
    expect(nothingNamedNotes(pack({ statBlocks: [{ id: 'lurker', name: 'Bog lurker', tables: [{ tableId: 'Mire' }] }], tables: [table('mire')] }))).toEqual([nothing('statBlocks: "lurker": tables[0].tableId', 'Mire', 'a table')]);
    const file = pack({
      statBlocks: [{ id: 'lurker', name: 'Bog lurker', replaces: ['old-lurker'], tables: [{ tableId: 'mire' }, { tableId: 'old-mire' }] }],
      npcs: [{ id: 'oswy', name: 'Oswy', statBlockId: 'old-lurker' }, { id: 'edda', name: 'Edda', statBlockId: ' lurker ' }],
      tables: [table('mire', { replaces: ['old-mire'] })],
    });
    expect(nothingNamedNotes(file)).toEqual([]);
  });

  // Purpose: a table's row and a treasure line's item are read by the app as written, so an old id and another case find
  // nothing there and are said; the id itself, and this pack's own "<pack>:<id>", are quiet.
  it('says an old id and another case where the app reads the id as written', () => {
    const file = (itemId, tableRef) =>
      pack({
        items: [{ id: 'rope', name: 'Rope', replaces: ['old-rope'] }],
        locations: [{ id: 'quay', name: 'Quay', treasure: [{ text: 'Rope', itemId }] }],
        tables: [table('finds', { rows: row({ tableRef }) }), table('mire', { replaces: ['old-mire'] })],
      });
    for (const [itemId, tableRef] of [['rope', 'mire'], [' rope ', ' mire '], ['fen:rope', 'fen:mire']]) expect(nothingNamedNotes(file(itemId, tableRef))).toEqual([]);
    for (const [itemId, tableRef] of [['old-rope', 'old-mire'], ['Rope', 'Mire']]) {
      expect(nothingNamedNotes(file(itemId, tableRef)).sort()).toEqual([nothing('locations: "quay": treasure[0].itemId', itemId, 'an item'), nothing('tables: "finds": rows[0].tableRef', tableRef, 'a table')]);
    }
  });

  // Purpose: a reference panel's table and the table of a check's hit are read as written too, so an old id is said.
  it("says an old id in a panel's table and a hit's table", () => {
    const rules = (tableId) => pack({ tables: [table('mire', { replaces: ['old-mire'] })], rulesSets: [{ id: 'fen-set', name: 'Fen set', gmReference: [{ id: 'watch', title: 'Watch', entries: [{ heading: 'Tides', text: 'Words.', tableId }] }], exploration: { modes: [{ id: 'walk', name: 'Walk', checks: [{ id: 'c', onHit: { tableId } }] }] } }] });
    expect(nothingNamedNotes(rules('mire'))).toEqual([]);
    expect(nothingNamedNotes(rules('old-mire'))).toEqual([
      nothing('rulesSets: "fen-set": gmReference[0].entries[0].tableId', 'old-mire', 'a table'),
      nothing('rulesSets: "fen-set": exploration.modes[0].checks[0].onHit.tableId', 'old-mire', 'a table'),
    ]);
  });

  // Purpose: a spell's list is known as a spell list, as a class, or as a list a class reads; another is said. A spell
  // list's spell that isn't there is said too.
  it("reads a spell's lists and a list's spells", () => {
    const file = pack({
      classes: [{ id: 'warden', name: 'Warden', spellcasting: { listId: 'warden-list' } }, { id: 'reeve', name: 'Reeve', spellcasting: { known: { listId: 'reeve-list' } } }],
      spellLists: [{ id: 'fen-list', name: 'Fen list', levels: [{ level: 1, spells: ['glim', 'no-spell'] }] }],
      spells: [{ id: 'glim', name: 'Glim', lists: { 'fen-list': 1, warden: 1, 'warden-list': 1, 'reeve-list': 1, 'no-list': 1 } }],
    });
    expect(nothingNamedNotes(file)).toEqual([
      nothing('spells: "glim": lists', 'no-list', 'a spell list or a class'),
      nothing('spellLists: "fen-list": level 1', 'no-spell', 'a spell'),
    ]);
  });

  // Purpose: a pack that requires another says nothing alone, since the entry may be there; a table or a find of another
  // pack by "<pack>:<id>" says nothing alone either; and odd input never throws.
  it('is quiet where only a stack can tell', () => {
    const npcs = [{ id: 'oswy', name: 'Oswy', statBlockId: 'no-block' }];
    expect(nothingNamedNotes(pack({ npcs }, { requires: [{ packId: 'fen-rules' }] }))).toEqual([]);
    expect(nothingNamedNotes(pack({ tables: [table('finds', { rows: row({ tableRef: 'fen-rules:mire', treasure: [{ text: 'Rope', itemId: 'fen-rules:rope' }] }) })] }))).toEqual([]);
    for (const odd of [null, [], 'x', { npcs: 'x' }, { npcs: [null, 3] }]) expect(nothingNamedNotes(odd)).toEqual([]);
  });
});

describe('a stack', () => {
  const rules = pack({ items: [{ id: 'rope', name: 'Rope', replaces: ['old-rope'] }], tables: [table('mire')] }, { id: 'fen-rules', kind: 'setting' });
  const adventure = (itemId, tableRef = 'fen-rules:mire') =>
    pack({ locations: [{ id: 'quay', name: 'Quay', treasure: [{ text: 'Rope', itemId }] }], tables: [table('finds', { rows: row({ tableRef }) })] }, { requires: [{ packId: 'fen-rules' }] });

  // Purpose: an id is found in any pack of the stack, plain or as "<pack>:<id>", as the app finds a treasure line's item;
  // another pack's old id is the stack's check of renamed ids' to say.
  it('is quiet for an entry of a required pack, in either form', () => {
    for (const id of ['rope', 'fen-rules:rope', 'old-rope']) expect(nothingNamedStackNotes([rules, adventure(id)])).toEqual([]);
  });

  // Purpose: an id no pack has, one the named pack lacks, and a pack that isn't given are three different notes, each
  // with the pack it stands in.
  it('says which pack lacks it', () => {
    expect(nothingNamedStackNotes([rules, adventure('hook')])).toEqual(['fen: locations: "quay": treasure[0].itemId names "hook", which isn\'t an item in any pack of this stack.']);
    expect(nothingNamedStackNotes([rules, adventure('fen-rules:hook', 'gone:mire')]).sort()).toEqual([
      'fen: locations: "quay": treasure[0].itemId names "hook", which isn\'t an item in pack "fen-rules".',
      'fen: tables: "finds": rows[0].tableRef names pack "gone", which isn\'t in this stack.',
    ]);
  });

  // Purpose: other capitals name nothing in a stack either, plain or as "<pack>:<id>".
  it('says an id with other capitals', () => {
    for (const id of ['Mire', 'fen-rules:Mire']) expect(nothingNamedStackNotes([rules, adventure('rope', id)])).toHaveLength(1);
  });

  // Purpose: what a pack that requires nothing lacks is said for its own file, so the stack does not say it again.
  it('leaves a pack that requires nothing to its own notes', () => {
    const alone = pack({ npcs: [{ id: 'oswy', name: 'Oswy', statBlockId: 'no-block' }] });
    expect(nothingNamedNotes(alone)).toHaveLength(1);
    expect(nothingNamedStackNotes([rules, alone])).toEqual([]);
  });
});

describe('npm run pack:check says each wrong id once', () => {
  let dir;
  const run = (args) => spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), ...args], { encoding: 'utf8' });
  const write = (name, file) => {
    const path = join(dir, name);
    writeFileSync(path, JSON.stringify(file));
    return path;
  };
  const saying = (stdout, id) => stdout.split('\n').filter((line) => line.includes(`"${id}"`) || line.includes(`:${id}"`));
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'pack-names-nothing-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** One wrong id for each field another check reads (SAID, SAID_ALONE, `until`), and some that only this one reads. */
  const wrong = (meta) =>
    pack(
      {
        rulesSets: [
          {
            id: 'fen-set',
            name: 'Fen set',
            gmReference: [{ id: 'watch', title: 'Watch', entries: [{ heading: 'Tides', text: 'Words.', tableId: 'bad-panel' }] }],
            encounterSequence: [{ id: 'act', name: 'Act', kind: 'actions', tableId: 'bad-sequence' }],
            pursuit: { parts: [{ heading: 'Chase', text: 'Run.', tableId: 'bad-pursuit' }] },
            startingEquipment: [{ itemId: 'bad-gear' }, { pick: { tableId: 'bad-pick', upTo: 2 } }],
          },
        ],
        items: [{ id: 'sling', name: 'Sling', category: 'weapon', weapon: { damage: '1d4', modes: { button: 'pouch', list: [{ id: 'cast', name: 'Cast', draws: { itemId: 'bad-draw' } }] } } }],
        spells: [{ id: 'glim', name: 'Glim', conjures: [{ statBlockId: 'bad-conjured' }] }],
        spellLists: [{ id: 'fen-list', name: 'Fen list', levels: [{ level: 1, spells: ['glim', 'bad-listed'] }] }],
        tables: [table('finds', { rows: row({ tableId: 'bad-row' }) })],
        npcs: [{ id: 'oswy', name: 'Oswy', statBlockId: 'bad-block', holds: [{ itemId: 'bad-held' }] }],
        startingKits: [{ id: 'kit', name: 'Kit', items: [{ itemId: 'bad-kit', qty: 1 }] }],
        traitLists: [{ id: 'cults', name: 'Cults', entries: [{ id: 'reed', name: 'Reed', items: [{ itemId: 'bad-trait', qty: 1 }], abilities: [{ name: 'Glow', spellId: 'bad-ability' }], spells: { replace: [{ spellId: 'bad-swap', with: 'glim' }] } }] }],
        locations: [
          { id: 'quay', name: 'Quay', type: 'location', encounterCheck: { every: 1, tableId: 'bad-check' } },
          { id: 'mole', name: 'Mole', type: 'location', encounterCheck: { every: 1, tableRef: 'fen:bad-own' } },
        ],
        shops: [{ id: 'chandler', name: 'Chandler', locationId: 'quay', stock: [{ itemId: 'bad-stock' }] }],
      },
      { kind: 'setting', ...meta },
    );
  const IDS = [...new Set(JSON.stringify(wrong()).match(/bad-[a-z]+/g))];
  const rules = () => write('rules.pack.json', pack({ items: [{ id: 'rope', name: 'Rope' }] }, { id: 'fen-rules', kind: 'setting' }));

  // Purpose: for one file, each wrong id stands on one line, whichever check says it, so a line of SAID that is dropped
  // (said twice) or too wide (never said) fails here.
  it('for one file', () => {
    const { stdout } = run([write('one.pack.json', wrong())]);
    expect(IDS).toHaveLength(18);
    for (const id of IDS) expect(saying(stdout, id), id).toHaveLength(1);
  }, 30000);

  // Purpose: with several files, and with --stack, a check of the files together says some of the same ids, and this one
  // then leaves them: each is still printed once.
  it('for several files, and for a stack', () => {
    const file = write('one.pack.json', wrong());
    for (const args of [[rules(), file], ['--stack', rules(), file]]) {
      const { stdout } = run(args);
      for (const id of ['bad-conjured', 'bad-own', 'bad-panel', 'bad-gear', 'bad-swap', 'bad-block']) expect(saying(stdout, id), `${args[0]} ${id}`).toHaveLength(1);
      if (args[0] === '--stack') expect(saying(stdout, 'bad-listed')).toHaveLength(1);
    }
  }, 30000);

  // Purpose: a pack that requires another is checked in the stack, under its own heading; the fields that the one-file
  // checks then pass over are said there.
  it('for a stack with a pack that requires another', () => {
    const { stdout } = run(['--stack', rules(), write('one.pack.json', wrong({ requires: [{ packId: 'fen-rules', minVersion: '0' }] }))]);
    expect(stdout).toMatch(/Ids that name nothing across the stack \(\d+\):[\s\S]*- fen: npcs: "oswy": statBlockId names "bad-block"/);
    for (const id of ['bad-block', 'bad-gear', 'bad-pick', 'bad-swap', 'bad-panel', 'bad-conjured', 'bad-listed']) expect(saying(stdout, id), id).toHaveLength(1);
  }, 30000);

  // Purpose: these are notes, so a pack whose only fault is a wrong id still exits 0.
  it('with exit code 0', () => {
    const { stdout, status } = run([write('zero.pack.json', pack({ npcs: [{ id: 'oswy', name: 'Oswy', statBlockId: 'bad-block' }] }))]);
    expect(saying(stdout, 'bad-block')).toHaveLength(1);
    expect(status).toBe(0);
  }, 30000);
});
