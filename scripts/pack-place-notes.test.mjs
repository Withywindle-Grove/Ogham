// An arrival place not written "0. Arrival" and one being written twice, in the pack checker (spec fixes-loop, FX6, #660;
// rulings fxl-4 and fxl-8; SB-9). Every pack, place, person and creature is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { arrivalPlaceNotes, beingTwiceNotes, placeActionNotes } from './pack-place-notes.mjs';
import { beingTwiceStackNotes } from './pack-place-notes.mjs';
import { CREATURE, OWN_PACK, OWN_PACK_REF_CASES } from '../src/testing/ownPackRefCases.ts';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const MILL = { id: 'sm', name: 'The Sunken Mill', type: 'area', mode: 'dungeon', arrivalId: 'sm-sluice' };
const SLUICE = { id: 'sm-sluice', name: 'Arrival', key: '0', type: 'location', parentId: 'sm' };
const pack = (locations, extra = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' },
  locations,
  ...extra,
});

describe('an arrival place not written "0. Arrival"', () => {
  // Purpose: an arrival place with key "0" and name "Arrival" (a number 0 is the same), with or without a
  // playerView.name of "Arrival", earns no note.
  it('says nothing of an arrival place written as 07 says', () => {
    expect(arrivalPlaceNotes(pack([MILL, SLUICE]))).toEqual([]);
    expect(arrivalPlaceNotes(pack([MILL, { ...SLUICE, key: 0, playerView: { name: 'Arrival' } }]))).toEqual([]);
    expect(arrivalPlaceNotes(pack([MILL, { ...SLUICE, key: ' 0 ', name: ' Arrival ' }]))).toEqual([]);
  });

  // Purpose: a key that is not 0, written as text or as a number, or missing, is noted, naming the Area, the place and
  // what to write.
  it('notes a key that is not 0, as text, a number or nothing', () => {
    const note = (key) => arrivalPlaceNotes(pack([MILL, { ...SLUICE, key }]));
    expect(note('3')).toEqual(['locations: "sm" (The Sunken Mill): the arrival place "sm-sluice" isn\'t written "0. Arrival": its key is "3"; write "key": "0" (07, An Area).']);
    expect(note(3)).toEqual([expect.stringContaining('its key is 3; write "key": "0"')]);
    expect(note('0.')).toEqual([expect.stringContaining('its key is "0."')]);
    const { key, ...keyless } = SLUICE;
    expect(key).toBe('0');
    expect(arrivalPlaceNotes(pack([MILL, keyless]))).toEqual([expect.stringContaining('its key is nothing; write "key": "0"')]);
  });

  // Purpose: a name that is not "Arrival" is noted.
  it('notes a name that is not "Arrival"', () => {
    expect(arrivalPlaceNotes(pack([MILL, { ...SLUICE, name: 'The Sluice Gate' }]))).toEqual([
      'locations: "sm" (The Sunken Mill): the arrival place "sm-sluice" isn\'t written "0. Arrival": its name is "The Sluice Gate"; write "name": "Arrival" (07, An Area).',
    ]);
  });

  // Purpose: a written playerView.name that is not "Arrival" is noted; one that is not written at all is not.
  it('notes a written playerView.name that is not "Arrival", and none that is not written', () => {
    expect(arrivalPlaceNotes(pack([MILL, { ...SLUICE, playerView: { name: 'The wet gate' } }]))).toEqual([
      expect.stringContaining('its playerView.name is "The wet gate"; write "Arrival" there too, or leave it out'),
    ]);
    expect(arrivalPlaceNotes(pack([MILL, { ...SLUICE, playerView: { text: 'Cold water, a rusted gate.' } }]))).toEqual([]);
  });

  // Purpose: a playerView.name written empty, or as spaces only, counts as not written, as null does: no note.
  it('says nothing of an empty playerView.name', () => {
    for (const name of ['', '   ', null]) expect(arrivalPlaceNotes(pack([MILL, { ...SLUICE, playerView: { name } }]))).toEqual([]);
  });

  // Purpose: three faults on one place are one note, each fault in it.
  it('gives one note for a place with all three faults', () => {
    const notes = arrivalPlaceNotes(pack([MILL, { ...SLUICE, key: '3', name: 'The Sluice Gate', playerView: { name: 'The wet gate' } }]));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/its key is "3".*its name is "The Sluice Gate".*its playerView\.name is "The wet gate"/);
  });

  // Purpose: an Area with no arrivalId, and one whose arrivalId the built Area notes already fault (no such place, not a
  // Location, a Location of another Area, or the Area itself faulted otherwise), earn none of these.
  it('says nothing of an Area with no arrival, or one the built notes already fault', () => {
    const bad = { ...SLUICE, key: '3', name: 'The Sluice Gate' };
    const { arrivalId, ...noArrival } = MILL;
    expect(arrivalId).toBe('sm-sluice');
    expect(arrivalPlaceNotes(pack([noArrival, bad]))).toEqual([]);
    expect(arrivalPlaceNotes(pack([{ ...MILL, arrivalId: 'sm-gone' }, bad]))).toEqual([]);
    const lower = { id: 'sm-lower', name: 'Lower works', type: 'floor', parentId: 'sm' };
    expect(arrivalPlaceNotes(pack([{ ...MILL, arrivalId: 'sm-lower' }, lower, bad]))).toEqual([]);
    const reedwick = { id: 'rw', name: 'Reedwick', type: 'area', mode: 'pointToPoint' };
    expect(arrivalPlaceNotes(pack([{ ...MILL, arrivalId: 'rw-green' }, reedwick, { ...bad, id: 'rw-green', parentId: 'rw' }]))).toEqual([]);
    expect(arrivalPlaceNotes(pack([{ ...MILL, mode: 'dungeun' }, bad]))).toEqual([]);
  });

  // Purpose: a version 3 pack (an Area is a `site`) and a Location deep inside its Area are read as the Area rules read them.
  it('reads a version 3 pack and an arrival place deeper in its Area', () => {
    const v3 = { ...pack([{ id: 'sm', name: 'The Sunken Mill', type: 'site', arrivalId: 'sm-sluice' }, { ...SLUICE, type: 'area', name: 'The Gate' }]), formatVersion: 3 };
    expect(arrivalPlaceNotes(v3)).toEqual([expect.stringContaining('its name is "The Gate"')]);
    const lower = { id: 'sm-lower', name: 'Lower works', type: 'floor', parentId: 'sm' };
    expect(arrivalPlaceNotes(pack([MILL, lower, { ...SLUICE, parentId: 'sm-lower', name: 'The Ledge' }]))).toEqual([expect.stringContaining('its name is "The Ledge"')]);
  });

  // Purpose: input that is not a pack's shape gives no note and no error.
  it('gives nothing for a file with no places', () => {
    expect(arrivalPlaceNotes(null)).toEqual([]);
    expect(arrivalPlaceNotes({})).toEqual([]);
    expect(arrivalPlaceNotes(pack([null, 5, { id: 7 }]))).toEqual([]);
  });
});

const OSWY = { id: 'mf-npc-oswy', name: 'Oswy the reed-cutter', statBlockId: 'reed-cutter', playerView: { description: 'Hunched, reed cloak, smells of peat' } };
const HALL = { id: 'mf-hall', name: 'The flooded hall', type: 'room', playerView: { people: [{ npcId: 'mf-npc-oswy', description: 'A hunched figure in a reed cloak' }] } };
const withContents = (...contents) => pack([{ ...HALL, contents }], { npcs: [OSWY] });

describe('one being written twice', () => {
  // Purpose: a person and a contents entry with one stat block and the same words (capitals, spaces and a closing full
  // stop do not count) are noted, naming the place, the person and the entry.
  it('notes a person and a contents entry with one stat block and the same words', () => {
    const entry = { statBlockId: 'reed-cutter', count: '1', appearance: 'A hunched figure in a reed cloak' };
    expect(beingTwiceNotes(withContents(entry))).toEqual([
      'locations: "mf-hall": Oswy the reed-cutter (mf-npc-oswy) is written as a person and as contents[0] ("reed-cutter"): one stat block, the same words; write the being once and keep one (07, contents).',
    ]);
    expect(beingTwiceNotes(withContents({ ...entry, appearance: '  a HUNCHED figure in a reed cloak.  ' }))).toHaveLength(1);
  });

  // Purpose: the note counts a place's contents from 0, as every other checker note does: the first entry is
  // contents[0], the second contents[1].
  it('names the contents entry by its place counted from 0', () => {
    const entry = { statBlockId: 'reed-cutter', count: '1', appearance: 'A hunched figure in a reed cloak' };
    expect(beingTwiceNotes(withContents(entry))).toEqual([expect.stringContaining('as contents[0] ("reed-cutter")')]);
    expect(beingTwiceNotes(withContents({ statBlockId: 'bog-lurker', count: '2' }, entry))).toEqual([expect.stringContaining('as contents[1] ("reed-cutter")')]);
  });

  // Purpose: the person's own words stand in when the place gives none for them, and the pair is noted when they match.
  it("reads the person's own words when the place gives none", () => {
    const person = { npcId: 'mf-npc-oswy' };
    const hall = { ...HALL, playerView: { people: [person] }, contents: [{ statBlockId: 'reed-cutter', appearance: 'Hunched, reed cloak, smells of peat.' }] };
    expect(beingTwiceNotes(pack([hall], { npcs: [OSWY] }))).toHaveLength(1);
  });

  // Purpose: a contents entry of one being with no look counts as the same words (SB-9): a count of 1 as a number, as
  // text, or no count.
  it('counts a contents entry of one being with no look as the same words', () => {
    for (const count of [undefined, 1, '1', ' 1 ', null, '']) {
      expect(beingTwiceNotes(withContents({ statBlockId: 'reed-cutter', count }))).toHaveLength(1);
    }
  });

  // Purpose: a contents entry of several with no look (a person and six of her kind are seven beings) earns no note.
  it('says nothing of a contents entry of several with no look', () => {
    for (const count of [6, '6', '1d4', '2']) {
      expect(beingTwiceNotes(withContents({ statBlockId: 'reed-cutter', count }))).toEqual([]);
    }
  });

  // Purpose: two beings of one stat block with different looks earn no note.
  it('says nothing of two beings of one stat block with different looks', () => {
    expect(beingTwiceNotes(withContents({ statBlockId: 'reed-cutter', count: '1', appearance: 'A boy with a punt pole' }))).toEqual([]);
  });

  // Purpose: the same words under another stat block earn no note.
  it('says nothing of the same words under another stat block', () => {
    expect(beingTwiceNotes(withContents({ statBlockId: 'drowned-acolyte', appearance: 'A hunched figure in a reed cloak' }))).toEqual([]);
  });

  // Purpose: a person and a contents entry that name a required pack's stat block by `statBlockRef` (07, ZS-T9) are noted
  // as two with `statBlockId` are, the note giving the ref as written; a ref that names the file's own pack is the same
  // stat block as its plain id, on either side.
  it('notes a pair that names the stat block by statBlockRef', () => {
    const look = 'A hunched figure in a reed cloak';
    const { statBlockId, ...bare } = OSWY;
    const at = (npc, entry) => beingTwiceNotes(pack([{ ...HALL, contents: [{ appearance: look, ...entry }] }], { npcs: [{ ...bare, ...npc }] }));
    expect(at({ statBlockRef: 'mill-rules:reed-cutter' }, { statBlockRef: 'mill-rules:reed-cutter' })).toEqual([expect.stringContaining('as contents[0] ("mill-rules:reed-cutter")')]);
    expect(at({ statBlockId }, { statBlockRef: 'sunken-mill:reed-cutter' })).toHaveLength(1);
    expect(at({ statBlockRef: 'sunken-mill:reed-cutter' }, { statBlockId })).toHaveLength(1);
  });

  // Purpose (#2052): the checker and the app read a line's creature by one rule, held to one table of cases: a ref with the
  // pack's own prefix is the pack's own creature, as its plain id is.
  it.each(OWN_PACK_REF_CASES)('reads $says as the app does', ({ line, own }) => {
    const mill = pack([{ ...HALL, contents: [{ appearance: 'A hunched figure in a reed cloak', ...line }] }], { npcs: [OSWY] });
    expect([mill.meta.id, OSWY.statBlockId]).toEqual([OWN_PACK, CREATURE]);
    expect(beingTwiceNotes(mill)).toHaveLength(own ? 1 : 0);
  });

  // Purpose: one id in two packs is two stat blocks: of three entries with the person's look, only the one of the
  // person's own pack is noted, not another pack's nor the adventure's own of the same id.
  it("tells two packs' stat blocks with one id apart", () => {
    const appearance = 'A hunched figure in a reed cloak';
    const { statBlockId, ...bare } = OSWY;
    const contents = [{ statBlockRef: 'fen-rules:reed-cutter', appearance }, { statBlockId, appearance }, { statBlockRef: 'mill-rules:reed-cutter', appearance }];
    const notes = beingTwiceNotes(pack([{ ...HALL, contents }], { npcs: [{ ...bare, statBlockRef: 'mill-rules:reed-cutter' }] }));
    expect(notes).toEqual([expect.stringContaining('as contents[2] ("mill-rules:reed-cutter")')]);
  });

  // Purpose: a person with no stat block (no npcId, an npc missing, or an npc without one) earns no note.
  it('says nothing of a person with no stat block', () => {
    const entry = { statBlockId: 'reed-cutter', appearance: 'A hunched figure in a reed cloak' };
    const { statBlockId, ...bare } = OSWY;
    expect(statBlockId).toBe('reed-cutter');
    expect(beingTwiceNotes(pack([{ ...HALL, contents: [entry] }], { npcs: [bare] }))).toEqual([]);
    expect(beingTwiceNotes(pack([{ ...HALL, contents: [entry] }], { npcs: [] }))).toEqual([]);
    const nameless = { ...HALL, playerView: { people: [{ description: 'A hunched figure in a reed cloak' }] }, contents: [entry] };
    expect(beingTwiceNotes(pack([nameless], { npcs: [OSWY] }))).toEqual([]);
  });

  // Purpose: a person in one place and the same being in another place's contents earn no note.
  it('says nothing across two places', () => {
    const other = { id: 'mf-cellar', name: 'The cellar', type: 'room', contents: [{ statBlockId: 'reed-cutter', count: '1', appearance: 'A hunched figure in a reed cloak' }] };
    expect(beingTwiceNotes(pack([HALL, other], { npcs: [OSWY] }))).toEqual([]);
  });

  // Purpose: each pair is its own note: two people and two entries of one place, one pair each.
  it('gives a note for each pair', () => {
    const edda = { id: 'mf-npc-edda', name: 'Edda', statBlockId: 'ferry-hand', playerView: { description: 'A girl at the pole' } };
    const hall = {
      ...HALL,
      playerView: { people: [...HALL.playerView.people, { npcId: 'mf-npc-edda' }] },
      contents: [{ statBlockId: 'reed-cutter', appearance: 'A hunched figure in a reed cloak' }, { statBlockId: 'ferry-hand', count: 1, appearance: 'a girl at the pole.' }, { statBlockId: 'reed-cutter', count: '1' }],
    };
    const notes = beingTwiceNotes(pack([hall], { npcs: [OSWY, edda] }));
    expect(notes).toHaveLength(3);
    expect(notes.map((n) => n.match(/contents\[(\d)\]/)[1])).toEqual(['0', '2', '1']);
  });

  // Purpose: a person with no look at all makes no piece, so nothing is listed twice and no note is given.
  it('says nothing of a person with no words of any kind', () => {
    const mute = { ...OSWY, playerView: {} };
    const hall = { ...HALL, playerView: { people: [{ npcId: 'mf-npc-oswy' }] }, contents: [{ statBlockId: 'reed-cutter', count: '1' }] };
    expect(beingTwiceNotes(pack([hall], { npcs: [mute] }))).toEqual([]);
  });

  // Purpose: input that is not a pack's shape gives no note and no error.
  it('gives nothing for a file with no places or odd shapes', () => {
    expect(beingTwiceNotes(null)).toEqual([]);
    expect(beingTwiceNotes({ locations: 'x' })).toEqual([]);
    expect(beingTwiceNotes(pack([null, { id: 'a', contents: 'x', playerView: { people: 4 } }, { id: 'b', contents: [null], playerView: { people: [null, 3] } }], { npcs: [null, 4] }))).toEqual([]);
  });
});

describe('pack:check on the two notes', () => {
  // Purpose: the command prints both notes among a file's format notes, alone and with --stack, and the exit code stays 0.
  it('prints both notes alone and with --stack, and keeps the exit code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-place-notes-'));
    try {
      const setting = join(dir, '1-fen.pack.json');
      const adventure = join(dir, '2-mill.pack.json');
      writeFileSync(setting, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'rules' }, items: [{ id: 'reed-rope', name: 'Reed rope', category: 'gear' }] }));
      const hall = { ...HALL, parentId: 'sm', contents: [{ statBlockId: 'reed-cutter', count: '1', appearance: 'A hunched figure in a reed cloak' }] };
      writeFileSync(adventure, JSON.stringify(pack([MILL, { ...SLUICE, key: '3' }, hall], { npcs: [OSWY] })));
      const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
      for (const result of [run(adventure), run('--stack', setting, adventure)]) {
        expect(result.stdout).toContain('locations: "sm" (The Sunken Mill): the arrival place "sm-sluice" isn\'t written "0. Arrival": its key is "3"');
        expect(result.stdout).toContain('locations: "mf-hall": Oswy the reed-cutter (mf-npc-oswy) is written as a person and as contents[0]');
        expect(result.status).toBe(0);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('one being written twice under two names, with --stack (#2026)', () => {
  // Purpose: with --stack, a person's plain id and a contents entry's `statBlockRef` that find one stat block in the
  // app's own reader are noted, under the stack's heading, naming the pack; the adventure's own stat block of that id
  // wins, so that pair is two stat blocks and earns none; a pair the file's own check notes is not noted again.
  it('notes a pair that only the stack shows to be one stat block, once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-place-twice-'));
    try {
      const appearance = 'A hunched figure in a reed cloak';
      const cutter = { id: 'reed-cutter', name: 'Reed-cutter', hp: '1d6' };
      const setting = join(dir, '1-fen.pack.json');
      writeFileSync(setting, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'rules' }, statBlocks: [cutter] }));
      const twice = (contents, extra = {}) => {
        const adventure = join(dir, '2-mill.pack.json');
        const file = pack([MILL, SLUICE, { ...HALL, parentId: 'sm', contents }], { npcs: [OSWY], ...extra });
        writeFileSync(adventure, JSON.stringify({ ...file, meta: { ...file.meta, requires: ['fen-rules'] } }));
        const result = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', setting, adventure], { cwd: CHECKOUT, encoding: 'utf8' });
        expect(result.status).toBe(0);
        return result.stdout.split('\n').filter((line) => line.includes('is written as a person and as contents'));
      };
      expect(twice([{ statBlockRef: 'fen-rules:reed-cutter', appearance }])).toEqual([expect.stringContaining('The Sunken Mill: locations: "mf-hall": Oswy the reed-cutter (mf-npc-oswy) is written as a person and as contents[0] ("fen-rules:reed-cutter")')]);
      expect(twice([{ statBlockRef: 'fen-rules:reed-cutter', appearance }], { statBlocks: [cutter] })).toEqual([]);
      expect(twice([{ statBlockId: 'reed-cutter', appearance }])).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the stat block a name finds, for one being written twice with --stack (#2026)', () => {
  const appearance = 'A hunched figure in a reed cloak';
  // A pack of the stack as the checker holds it: its name, its file and the entries the app's reader made of it.
  const stacked = (name, file, statBlocks = file.statBlocks ?? []) => ({ name, file, entries: statBlocks.map((data) => ({ kind: 'statBlock', name: data.name, packEntryId: data.id, data })) });
  const rules = (id, statBlock, meta = {}) => stacked(id, { meta: { id, name: id, ...meta }, statBlocks: [statBlock] });
  // The mill, where Oswy uses the plain id "reed-cutter" and the hall's contents name each of these refs.
  const mill = (refs, extra = {}) => stacked('The Sunken Mill', pack([{ ...HALL, contents: refs.map((statBlockRef) => ({ statBlockRef, appearance })) }], { npcs: [OSWY], ...extra }));
  const CUTTER = { id: 'reed-cutter', name: 'Reed-cutter' };
  const fen = rules('fen-rules', CUTTER);
  const marsh = rules('marsh-rules', CUTTER);

  // Purpose: when two other packs have the plain id, the person's stat block is the higher one's, whichever is named
  // later; a homebrew pack is above every other pack, wherever it is named, as in the app.
  it("reads a plain id in the app's stack order", () => {
    const refs = ['fen-rules:reed-cutter', 'marsh-rules:reed-cutter'];
    expect(beingTwiceStackNotes([fen, marsh, mill(refs)])).toEqual([expect.stringContaining('as contents[1] ("marsh-rules:reed-cutter")')]);
    expect(beingTwiceStackNotes([marsh, fen, mill(refs)])).toEqual([expect.stringContaining('as contents[0] ("fen-rules:reed-cutter")')]);
    const homebrew = rules('fen-rules', CUTTER, { kind: 'homebrew' });
    expect(beingTwiceStackNotes([homebrew, marsh, mill(refs)])).toEqual([expect.stringContaining('as contents[0] ("fen-rules:reed-cutter")')]);
  });

  // Purpose: the adventure's own stat block of the plain id comes before a higher pack's, a homebrew pack's too, so the
  // entry that names the higher pack's is another stat block and earns no note.
  it("reads a plain id in the adventure's own pack before a higher pack", () => {
    const own = mill(['marsh-rules:reed-cutter'], { statBlocks: [CUTTER] });
    expect(beingTwiceStackNotes([own, marsh])).toEqual([]);
    expect(beingTwiceStackNotes([own, rules('marsh-rules', CUTTER, { kind: 'homebrew' })])).toEqual([]);
    expect(beingTwiceStackNotes([mill(['marsh-rules:reed-cutter']), marsh])).toHaveLength(1);
  });

  // Purpose: an old id (`replaces`) finds its entry when no pack has the id, and gives way to any pack that still has it,
  // even a lower one, as in the app.
  it('reads an old id only when no pack of the stack has it as its own', () => {
    const renamed = rules('marsh-rules', { id: 'marsh-cutter', name: 'Marsh cutter', replaces: ['reed-cutter'] });
    const refs = ['fen-rules:reed-cutter', 'marsh-rules:marsh-cutter'];
    expect(beingTwiceStackNotes([renamed, mill(refs)])).toEqual([expect.stringContaining('as contents[1] ("marsh-rules:marsh-cutter")')]);
    expect(beingTwiceStackNotes([fen, renamed, mill(refs)])).toEqual([expect.stringContaining('as contents[0] ("fen-rules:reed-cutter")')]);
  });

  // Purpose: a pack with no `meta.id` is named by its short name, else its name, as in the app; a Markdown pack (no JSON
  // file, only entries) is read too; a malformed `meta` or ref never throws.
  it('names a pack with no id by its short name or its name, a Markdown pack too', () => {
    const refs = ['fen:reed-cutter', 'fen-rules:reed-cutter', ':x', 'fen-rules:'];
    const short = stacked('Fen rules', { meta: { name: 'Fen rules', shortName: 'Fen' }, statBlocks: [CUTTER] });
    expect(beingTwiceStackNotes([short, stacked('odd', { meta: 3 }), mill(refs)])).toEqual([expect.stringContaining('as contents[0] ("fen:reed-cutter")')]);
    const markdown = stacked('Fen rules', null, [CUTTER]);
    expect(beingTwiceStackNotes([markdown, mill(refs)])).toEqual([expect.stringContaining('as contents[1] ("fen-rules:reed-cutter")')]);
  });
});

describe("a place's own activities (SC4, #912; sl-8, sb-2)", () => {
  const GATE = { id: 'sm-gate', name: 'Lift the sluice gate', group: 'Sluice', text: 'The chain is rusted.', source: 'p. 4' };
  const WHEEL = { id: 'sm-wheel', name: 'Turn the millwheel', text: { blocks: [{ p: 'Two hands on the spoke.' }] } };

  // Purpose: a well-formed list on a place and on an Area, and a place with none, earn no note.
  it('says nothing of a well-formed list on a place and on an Area', () => {
    expect(placeActionNotes(pack([{ ...MILL, playerActions: [WHEEL] }, { ...SLUICE, playerActions: [GATE, { ...WHEEL, id: 'sm-eels' }] }]))).toEqual([]);
    expect(placeActionNotes(pack([MILL, SLUICE]))).toEqual([]);
  });

  // Purpose: the checker's three notes: an activity with no name, one with no text, and an id another activity of the
  // same place has, each naming the place and the activity.
  it('notes no name, no text and a duplicate id within its place', () => {
    expect(placeActionNotes(pack([MILL, { ...SLUICE, playerActions: [GATE, { id: 'sm-wade', text: 'Cold.' }, { id: 'sm-eels', name: 'Count the eels' }, { ...GATE, name: 'Lower the gate' }] }]))).toEqual([
      'locations: "sm-sluice": playerActions[1] has no name, so players never see it.',
      'locations: "sm-sluice": playerActions[2] has no text, so it has no words to open.',
      'locations: "sm-sluice": playerActions[3]: the id "sm-gate" is another activity\'s of this place; give each its own.',
    ]);
  });

  // Purpose: one id on a place and on its Area is no fault: the duplicate note is within one place only.
  it("lets a place and its Area share an id", () => {
    expect(placeActionNotes(pack([{ ...MILL, playerActions: [GATE] }, { ...SLUICE, playerActions: [GATE] }]))).toEqual([]);
  });

  // Purpose: a field that is not a list, and an entry that is not an activity, are noted, never thrown on.
  it('notes a field that is not a list and an entry that is not an activity', () => {
    expect(placeActionNotes(pack([{ ...MILL, playerActions: 'Lift the gate' }, { ...SLUICE, playerActions: [7] }]))).toEqual([
      'locations: "sm": playerActions should be a list of activities, each { id, name, group?, text, source? } (07, A place\'s own activities).',
      'locations: "sm-sluice": playerActions[0] isn\'t an activity: write { id, name, group?, text, source? }.',
    ]);
    expect(placeActionNotes(null)).toEqual([]);
  });

  // Purpose: the command prints the note among the format notes, and the exit code stays 0.
  it('prints the note through the command', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-place-actions-'));
    try {
      const file = join(dir, 'mill.pack.json');
      writeFileSync(file, JSON.stringify(pack([MILL, { ...SLUICE, playerActions: [{ id: 'sm-eels', name: 'Count the eels' }] }])));
      const result = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), file], { cwd: CHECKOUT, encoding: 'utf8' });
      expect(result.stdout).toContain('locations: "sm-sluice": playerActions[0] has no text, so it has no words to open.');
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
