// Three marks of an adventure in the pack checker (spec adventure-format, B2, ticket #373): a person's `canJoin`, a
// route's `added` and the `givenAt` of a rumour row or a hook noted when wrong, and the added links counted and listed
// per Area (by `areaOf`) for the Pack Creator to take to the GM. Every pack, place, person and route is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { adventureMarkNotes } from './pack-adventure-marks.mjs';
import { areaAddedLinks } from './pack-areas.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const MILL = { id: 'sm', name: 'The Sunken Mill', type: 'area', mode: 'dungeon', arrivalId: 'sm-sluice' };
const SLUICE = { id: 'sm-sluice', name: 'The Sluice Gate', type: 'location', parentId: 'sm' };
const LOWER = { id: 'sm-lower', name: 'Lower works', type: 'floor', parentId: 'sm' };
const WHEEL = { id: 'sm-wheel', name: 'The wheel room', type: 'room', parentId: 'sm-lower' };
const REEDWICK = { id: 'rw', name: 'Reedwick', type: 'area' };
const GREEN = { id: 'rw-green', name: 'The Green', type: 'location', parentId: 'rw' };
const HEATH = { id: 'heath', name: 'Bare heath', type: 'location' };
const PLACES = [MILL, SLUICE, LOWER, WHEEL, REEDWICK, GREEN, HEATH];
const turn = { value: 1, unit: 'turn' };

/** An invented version 4 adventure. */
const pack = (parts = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' },
  locations: PLACES,
  ...parts,
});

describe('a person who can join, and a pet without its stats', () => {
  // Purpose: a person whose canJoin is one of the three words gives no note (a pet with its stat block included); a
  // word outside them ("squire") is named, and so is a pet with no statBlockId (a ferret named Pell).
  it('notes a word outside hireling, retainer and pet, and a pet with no stat block', () => {
    const npcs = [
      { id: 'sm-hobb', name: 'Hobb', canJoin: 'hireling' },
      { id: 'sm-wren', name: 'Wren', canJoin: 'retainer' },
      { id: 'sm-tansy', name: 'Tansy the otter', canJoin: 'pet', statBlockId: 'sm-tansy-stats' },
      { id: 'sm-ned', name: 'Ned', canJoin: 'squire' },
      { id: 'sm-pell', name: 'A ferret named Pell', canJoin: 'pet' },
      { id: 'sm-oswy', name: 'Oswy' },
    ];
    expect(adventureMarkNotes(pack({ npcs }))).toEqual([
      'npcs: "sm-ned": canJoin "squire" isn\'t one of hireling, retainer, pet; it is read as none.',
      'npcs: "sm-pell": canJoin is "pet" but it has no statBlockId; a pet needs its stat block.',
    ]);
  });
});

describe("a pet whose stat block is a required pack's", () => {
  // Purpose: a pet that names its stat block by `statBlockRef` (07, ZS-T9) has one, so it earns no note; a pet whose ref
  // names no entry ("mill-rules:") has none and keeps the note.
  it('says nothing of a pet with a statBlockRef, and notes one whose ref names nothing', () => {
    const npcs = [
      { id: 'sm-tansy', name: 'Tansy the otter', canJoin: 'pet', statBlockRef: 'mill-rules:otter' },
      { id: 'sm-pell', name: 'A ferret named Pell', canJoin: 'pet', statBlockRef: 'mill-rules:' },
    ];
    expect(adventureMarkNotes(pack({ npcs }))).toEqual([expect.stringContaining('npcs: "sm-pell": canJoin is "pet"')]);
  });

  // Purpose: a ref the app can't read hides a good `statBlockId` beside it, so the note names the ref, not the id.
  it('names a statBlockRef that is not "<pack id>:<id>", even beside a statBlockId', () => {
    const npcs = [{ id: 'sm-bram', name: 'Bram the goose', canJoin: 'pet', statBlockRef: 'mill-rules:', statBlockId: 'otter' }];
    expect(adventureMarkNotes(pack({ npcs }))).toEqual(['npcs: "sm-bram": canJoin is "pet" but its statBlockRef "mill-rules:" names no stat block (write "<pack id>:<id>"); a pet needs its stat block.']);
  });
});

describe('a link the Pack Creator added', () => {
  // Purpose: only a plain `added: true` is the mark: "yes" and false are each named; true and no mark say nothing.
  it('notes added written as anything but true', () => {
    const routes = [
      { id: 'sm-race', from: 'sm-wheel', to: 'sm-sluice', travel: turn, added: true },
      { id: 'sm-down', from: 'sm-sluice', to: 'sm-wheel', travel: turn },
      { id: 'sm-chute', from: 'sm-wheel', to: 'sm-sluice', travel: turn, added: 'yes' },
      { id: 'sm-stair', from: 'sm-sluice', to: 'sm-wheel', travel: turn, added: false },
    ];
    expect(adventureMarkNotes(pack({ routes }))).toEqual([
      'routes: "sm-chute": added should be true (a link the book doesn\'t draw) or left out; "yes" is read as the book\'s own link.',
      'routes: "sm-stair": added should be true (a link the book doesn\'t draw) or left out; false is read as the book\'s own link.',
    ]);
  });

  // Purpose (EB1, #798): a lock's and a waiting way's faults are each named: a lock that isn't an object, a key that
  // isn't words, a key naming no item of the pack (unless the pack requires another, whose items the stack check reads),
  // an onlyAfter that isn't an object, and onlyAfter beside opensAfter; a pack whose routes are well formed, or carry
  // none of the fields, earns none.
  it('notes a lock and a waiting way written wrong', () => {
    const items = [{ id: 'iron-key', name: 'Iron key' }];
    const routes = [
      { id: 'sm-ok', from: 'sm-wheel', to: 'sm-sluice', travel: turn, locked: { keyItemId: 'iron-key', note: 'The strongroom door.' }, onlyAfter: undefined },
      { id: 'sm-bell', from: 'sm-sluice', to: 'sm-wheel', travel: turn, onlyAfter: { note: 'Once the bell is rung.' } },
      { id: 'sm-bar', from: 'sm-wheel', to: 'sm-sluice', travel: turn, locked: true },
      { id: 'sm-num', from: 'sm-wheel', to: 'sm-sluice', travel: turn, locked: { keyItemId: 7 } },
      { id: 'sm-moon', from: 'sm-wheel', to: 'sm-sluice', travel: turn, locked: { keyItemId: 'moon-key' } },
      { id: 'sm-word', from: 'sm-wheel', to: 'sm-sluice', travel: turn, onlyAfter: 'bell' },
      { id: 'sm-both', from: 'sm-wheel', to: 'sm-sluice', travel: turn, onlyAfter: {}, opensAfter: 'sm-sluice' },
    ];
    expect(adventureMarkNotes(pack({ items, routes }))).toEqual([
      'routes: "sm-bar": locked should be { "keyItemId", "note" } (either may be left out); it is read as not locked.',
      'routes: "sm-num": locked.keyItemId should be an item\'s id; the lock is read with no key.',
      'routes: "sm-moon": locked.keyItemId "moon-key" isn\'t an item in this pack; the lock names a key no one can carry.',
      'routes: "sm-word": onlyAfter should be { "note" } (the words for what opens it); it is read as a way that is always there.',
      'routes: "sm-both": has both onlyAfter (the GM opens it) and opensAfter (a visit opens it); keep one.',
    ]);
    const required = pack({ items, routes: [routes[4]] });
    expect(adventureMarkNotes({ ...required, meta: { ...required.meta, requires: [{ packId: 'fen-rules' }] } })).toEqual([]);
    expect(adventureMarkNotes(pack({ items, routes: routes.slice(0, 2) }))).toEqual([]);
  });

  // Purpose (G-314, #1791): a `stuck` that isn't true, one on a route that is no door, and one beside `locked` are each
  // named; a stuck door, a stuck secret door and a door without the mark earn no note. Beside a `locked` the app can't
  // read the door is stuck, so the lock's own note is the only one (#1795).
  it('notes a stuck mark written wrong', () => {
    const way = { from: 'sm-wheel', to: 'sm-sluice', travel: turn };
    const routes = [
      { id: 'sm-ok', ...way, type: 'door', stuck: true },
      { id: 'sm-panel', ...way, type: 'secret', stuck: true },
      { id: 'sm-plain', ...way, type: 'door' },
      { id: 'sm-word', ...way, type: 'door', stuck: 'yes' },
      { id: 'sm-stairs', ...way, type: 'stairs', stuck: true },
      { id: 'sm-both', ...way, type: 'door', stuck: true, locked: {} },
      { id: 'sm-false', ...way, type: 'door', stuck: false },
      { id: 'sm-badlock', ...way, type: 'door', stuck: true, locked: 'barred' },
    ];
    expect(adventureMarkNotes(pack({ routes }))).toEqual([
      'routes: "sm-word": stuck should be true (a door the book calls stuck) or left out; "yes" is read as not stuck.',
      'routes: "sm-stairs": stuck is only for a route of type "door" or "secret"; it is not read here.',
      'routes: "sm-both": has both locked and stuck; the door is read as locked.',
      'routes: "sm-false": stuck should be true (a door the book calls stuck) or left out; false is read as not stuck.',
      'routes: "sm-badlock": locked should be { "keyItemId", "note" } (either may be left out); it is read as not locked.',
    ]);
  });

  // Purpose: the added links are counted and listed under the Area of each route's `from` (by areaOf, a room two
  // levels down included), each named from and to, in the pack's order, one word for one link; a link from a place in
  // no Area is counted last, under "Outside any Area"; the book's own links are not listed, and a pack with none
  // prints nothing.
  it('counts and lists the added links per Area', () => {
    const routes = [
      { id: 'sm-race', from: 'sm-wheel', to: 'sm-sluice', travel: turn, added: true },
      { id: 'rw-lane', from: 'rw-green', to: 'sm-sluice', travel: turn, added: true },
      { id: 'sm-down', from: 'sm-sluice', to: 'sm-wheel', travel: turn },
      { id: 'sm-out', from: 'sm-sluice', to: 'rw-green', travel: turn, added: true },
      { id: 'heath-path', from: 'heath', to: 'rw-green', travel: turn, added: true },
      { id: 'sm-chute', from: 'sm-wheel', to: 'sm-sluice', travel: turn, added: 'yes' },
    ];
    expect(areaAddedLinks(pack({ routes }))).toEqual([
      'The Sunken Mill: 2 added links: The wheel room to The Sluice Gate; The Sluice Gate to The Green',
      'Reedwick: 1 added link: The Green to The Sluice Gate',
      'Outside any Area: 1 added link: Bare heath to The Green',
    ]);
    expect(areaAddedLinks(pack({ routes: [routes[2], routes[5]] }))).toEqual([]);
    expect(areaAddedLinks(pack())).toEqual([]);
  });

  // Purpose: a version 3 pack's Area (written `site`) is read by the file's version, as areaOf reads it.
  it('reads a version 3 pack’s Areas by its version', () => {
    const v3 = { ...pack({ routes: [{ id: 'sm-race', from: 'sm-wheel', to: 'sm-sluice', travel: turn, added: true }] }), formatVersion: 3 };
    v3.locations = [{ ...MILL, type: 'site' }, { ...SLUICE, type: 'area' }, LOWER, WHEEL];
    expect(areaAddedLinks(v3)).toEqual(['The Sunken Mill: 1 added link: The wheel room to The Sluice Gate']);
  });
});

describe('where a rumour is heard or a hook given', () => {
  // Purpose: a rumour row's or a hook's givenAt naming a place of the pack gives no note; one naming no place of the
  // pack is named, and a rumour row's givenAt that isn't words is named (a hook's is the importer's note).
  it('notes a givenAt naming no place of the pack', () => {
    const tables = [
      {
        id: 'sm-rumours',
        name: 'What they say in Reedwick',
        uses: ['world.rumours'],
        rows: [
          { min: 1, max: 1, result: 'The wheel turns by itself.', givenAt: 'rw-green' },
          { min: 2, max: 3, result: 'The keeper drinks.', givenAt: 'rw-tavern' },
          { min: 4, max: 4, result: 'Eels in the well.', givenAt: 4 },
          { min: 5, max: 5, result: 'Nothing grows on the heath.' },
        ],
      },
      { id: 'sm-names', name: 'Names', uses: ['people.names'], rows: [{ min: 1, max: 1, result: 'Ada', givenAt: 'nowhere' }] },
    ];
    const adventureHooks = [
      { id: 'sm-lost-wheel', name: 'The lost wheel', text: 'Words.', pays: 'Ten silver', givenAt: 'rw-green' },
      { id: 'sm-bounty', name: 'A bounty', text: 'Words.', pays: 'Five silver', givenAt: 'rw-tavern' },
    ];
    expect(adventureMarkNotes(pack({ tables, adventureHooks }))).toEqual([
      'tables: "sm-rumours": row 2–3: givenAt "rw-tavern" isn\'t a place in this pack; it is read as written, and names nowhere.',
      'tables: "sm-rumours": row 4: givenAt should be a place\'s id; it is read as anywhere.',
      'adventureHooks: "sm-bounty": givenAt "rw-tavern" isn\'t a place in this pack; it is read as written, and names nowhere.',
    ]);
  });
});

describe('pack:check on the three marks', () => {
  // Purpose: the command prints the marks' notes among the format notes and the added links per Area, alone and with
  // --stack, and keeps the exit code at 0; a pack with no added link prints no such list.
  it('prints the notes and the added links, and keeps the exit code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-marks-'));
    try {
      const setting = join(dir, '1-fen.pack.json');
      const adventure = join(dir, '2-mill.pack.json');
      const plain = join(dir, 'plain.pack.json');
      writeFileSync(setting, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'rules' }, items: [{ id: 'reed-rope', name: 'Reed rope', category: 'gear' }] }));
      const routes = [
        { id: 'sm-race', from: 'sm-wheel', to: 'sm-sluice', travel: turn, added: true },
        { id: 'sm-out', from: 'sm-sluice', to: 'rw-green', travel: turn, added: 'yes' },
      ];
      writeFileSync(adventure, JSON.stringify(pack({ routes, npcs: [{ id: 'sm-pell', name: 'A ferret named Pell', canJoin: 'pet' }] })));
      writeFileSync(plain, JSON.stringify(pack({ routes: [{ id: 'sm-down', from: 'sm-sluice', to: 'sm-wheel', travel: turn }] })));
      const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
      for (const result of [run(adventure), run('--stack', setting, adventure)]) {
        expect(result.stdout).toContain('npcs: "sm-pell": canJoin is "pet" but it has no statBlockId');
        expect(result.stdout).toContain('routes: "sm-out": added should be true');
        expect(result.stdout).toContain("Added links, per Area (links the book doesn't draw; take them to the GM before the pack is finalized):\n  - The Sunken Mill: 1 added link: The wheel room to The Sluice Gate");
        expect(result.status).toBe(0);
      }
      const none = run(plain);
      expect(none.stdout).not.toContain('Added links');
      expect(none.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
