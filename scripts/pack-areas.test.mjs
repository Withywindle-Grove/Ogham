// An adventure's Areas in the pack checker (lb-19; spec adventure-format, B1, ticket #372): an Area's mode, arrival
// place and settlement block noted when wrong, and each Area's entrances listed. Every pack, place and route is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { areaEntrances, areaNotes, explorationErrors, outdoorsErrors } from './pack-areas.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const MILL = { id: 'sm', name: 'The Sunken Mill', type: 'area', mode: 'dungeon', arrivalId: 'sm-sluice' };
const SLUICE = { id: 'sm-sluice', name: 'The Sluice Gate', key: '0', type: 'location', parentId: 'sm' };
const LOWER = { id: 'sm-lower', name: 'Lower works', type: 'floor', parentId: 'sm', mapId: 'sm-map-lower' };
const WHEEL = { id: 'sm-wheel', name: 'The wheel room', key: '3', type: 'room', parentId: 'sm-lower' };
const REEDWICK = { id: 'rw', name: 'Reedwick', type: 'area', mode: 'settlement', arrivalId: 'rw-green', settlement: { size: 'village', population: 80 } };
const GREEN = { id: 'rw-green', name: 'The Green', type: 'location', parentId: 'rw' };
const MILL_LANE = { id: 'rw-mill-lane', name: 'Mill Lane', type: 'location', parentId: 'rw' };
const FEN_ROAD = { id: 'fr', name: 'The Fen Road', type: 'area', mode: 'pointToPoint' };
const STILE = { id: 'fr-stile', name: 'The Stile', type: 'location', parentId: 'fr' };

/** An invented version 4 adventure with its three Areas, each played its own way. */
const pack = (locations, routes = []) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm' },
  locations,
  routes,
});
const PLACES = [MILL, SLUICE, LOWER, WHEEL, REEDWICK, GREEN, MILL_LANE, FEN_ROAD, STILE];

describe("an Area's notes", () => {
  // Purpose: three Areas written as 07 says (a dungeon with its levels as child places, a settlement with its block, a
  // point-to-point road), and a pack with none of the fields, give no note.
  it('says nothing of Areas written as 07 says, nor of a pack without the fields', () => {
    expect(areaNotes(pack(PLACES))).toEqual([]);
    expect(areaNotes(pack([{ id: 'sm', name: 'The Sunken Mill', type: 'area' }, SLUICE]))).toEqual([]);
    expect(areaNotes({ ...pack([{ id: 'sm', name: 'The Sunken Mill', type: 'site' }, { ...SLUICE, type: 'area' }]), formatVersion: 3 })).toEqual([]);
  });

  // Purpose: a mode outside the three words ("dungeun") is named, with the three words.
  it('notes a mode outside the three words', () => {
    expect(areaNotes(pack([{ ...MILL, mode: 'dungeun' }, SLUICE]))).toEqual([
      'locations: "sm": mode "dungeun" isn\'t one of pointToPoint, dungeon, settlement; the Area is read with no mode.',
    ]);
  });

  // Purpose: mode or arrivalId on a place that isn't an Area (a Location, a version 3 `area`) is noted, each field.
  it('notes mode and arrivalId on a place that is not an Area', () => {
    expect(areaNotes(pack([MILL, { ...SLUICE, mode: 'dungeon', arrivalId: 'sm-sluice' }]))).toEqual([
      'locations: "sm-sluice": mode is an Area\'s (a place of type "area"); this place isn\'t an Area, so nothing reads it.',
      'locations: "sm-sluice": arrivalId is an Area\'s (a place of type "area"); this place isn\'t an Area, so nothing reads it.',
    ]);
    const v3 = { ...pack([{ id: 'sm', name: 'The Sunken Mill', type: 'site' }, { ...SLUICE, type: 'area', mode: 'dungeon' }]), formatVersion: 3 };
    expect(areaNotes(v3)).toEqual([expect.stringMatching(/^locations: "sm-sluice": mode is an Area's/)]);
  });

  // Purpose: an arrivalId that names no place, a place that isn't a Location, or a Location of another Area is noted;
  // one that is a Location deeper inside its Area is fine.
  it('notes an arrivalId that is not a Location inside its Area', () => {
    const notesFor = (arrivalId) => areaNotes(pack([{ ...MILL, arrivalId }, SLUICE, LOWER, WHEEL, REEDWICK, GREEN]));
    expect(notesFor('sm-gone')).toEqual(['locations: "sm": arrivalId "sm-gone" isn\'t a place in this pack.']);
    expect(notesFor('sm-wheel')).toEqual(['locations: "sm": arrivalId "sm-wheel" isn\'t a Location (a place of type "location"); the party arrives at a Location.']);
    expect(notesFor('rw-green')).toEqual(['locations: "sm": arrivalId "rw-green" isn\'t inside this Area; name one of its own Locations.']);
    expect(notesFor(7)).toEqual(['locations: "sm": arrivalId should be the id of a Location inside this Area.']);
    const deep = { id: 'sm-ledge', name: 'The Ledge', type: 'location', parentId: 'sm-lower' };
    expect(areaNotes(pack([{ ...MILL, arrivalId: 'sm-ledge' }, LOWER, deep]))).toEqual([]);
  });

  // Purpose: a settlement Area with no settlement block, and a settlement block on an Area of another mode or none, are
  // each noted (lb-19: one without the other).
  it('notes a settlement mode and block written apart', () => {
    const { settlement, ...bare } = REEDWICK;
    expect(settlement).toBeDefined();
    expect(areaNotes(pack([bare, GREEN]))).toEqual(['locations: "rw": mode is "settlement" but it has no settlement block; give it { "size", "population" } as a town has.']);
    expect(areaNotes(pack([{ ...REEDWICK, mode: 'pointToPoint' }, GREEN]))).toEqual(['locations: "rw": it has a settlement block but its mode is "pointToPoint"; a settlement Area writes "mode": "settlement" with its block.']);
    const { mode, ...modeless } = REEDWICK;
    expect(mode).toBe('settlement');
    expect(areaNotes(pack([modeless, GREEN]))).toEqual(['locations: "rw": it has a settlement block but no mode; a settlement Area writes "mode": "settlement" with its block.']);
  });

  // Purpose: a settlement block on a Location is a town's, as today (G-157), and gives no note.
  it('says nothing of a settlement block on a Location', () => {
    expect(areaNotes(pack([{ id: 'heath', name: 'Bare heath', type: 'location', settlement: { size: 'hamlet' } }]))).toEqual([]);
  });
});

describe('how a place is explored', () => {
  // Purpose: each of the three words is accepted on any place, a Region, an Area and a room included; another value is
  // an error that names the place and the three words.
  it('refuses an exploration outside the three words, on any place', () => {
    const fen = { id: 'fen', name: 'The Fen', type: 'region', exploration: 'waterborne' };
    expect(explorationErrors(pack([fen, { ...MILL, exploration: 'wilderness' }, { ...WHEEL, exploration: 'dungeon' }, SLUICE]))).toEqual([]);
    expect(explorationErrors(pack([{ ...WHEEL, exploration: 'Dungeon' }, { ...MILL, exploration: null }]))).toEqual([
      'locations: "sm-wheel": exploration "Dungeon" isn\'t one of dungeon, wilderness, waterborne.',
      'locations: "sm": exploration null isn\'t one of dungeon, wilderness, waterborne.',
    ]);
  });
});

describe('a place outdoors or indoors', () => {
  // Purpose (#2438): true and false are accepted on any place; anything else is an error that names the place, as the app
  // would read no mark and nobody would see it.
  it('refuses an `outdoors` that is not true or false, on any place', () => {
    expect(outdoorsErrors(pack([{ ...MILL, outdoors: true }, { ...WHEEL, outdoors: false }, SLUICE]))).toEqual([]);
    expect(outdoorsErrors(pack([{ ...WHEEL, outdoors: 'true' }, { ...MILL, outdoors: null }]))).toEqual(['locations: "sm-wheel": outdoors "true" isn\'t true or false.', 'locations: "sm": outdoors null isn\'t true or false.']);
    for (const file of [null, {}, { locations: 7 }, { locations: [null, 'x'] }]) expect(outdoorsErrors(file)).toEqual([]);
  });

  // Purpose: the command prints it among the errors, and the exit code is 1.
  it('is printed among the errors', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-outdoors-'));
    try {
      const adventure = join(dir, '1-mill.pack.json');
      writeFileSync(adventure, JSON.stringify(pack([MILL, { ...SLUICE, outdoors: 1 }])));
      const result = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), adventure], { cwd: CHECKOUT, encoding: 'utf8' });
      expect(result.stdout).toContain('locations: "sm-sluice": outdoors 1 isn\'t true or false.');
      expect(result.status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("an Area's entrances", () => {
  // Purpose: a route whose `to` is in The Sunken Mill and whose `from` is in Reedwick is listed under the Mill; a route
  // inside one Area, and one from a place under no Area, are not.
  it('lists the routes into an Area from another Area, under the Area', () => {
    const routes = [
      { id: 'rw-mill-road', from: 'rw-mill-lane', to: 'sm-sluice', travel: { value: 1, unit: 'hour' } },
      { id: 'sm-down', from: 'sm-sluice', to: 'sm-wheel', travel: { value: 1, unit: 'turn' } },
      { id: 'heath-mill', from: 'heath', to: 'sm-sluice', travel: { value: 2, unit: 'hour' } },
      { id: 'fr-to-green', from: 'fr-stile', to: 'rw-green', travel: { value: 3, unit: 'hour' } },
    ];
    expect(areaEntrances(pack([...PLACES, { id: 'heath', name: 'Bare heath', type: 'location' }], routes))).toEqual([
      'The Sunken Mill (sm): rw-mill-road from rw-mill-lane in Reedwick, to sm-sluice',
      'Reedwick (rw): fr-to-green from fr-stile in The Fen Road, to rw-green',
    ]);
    expect(areaEntrances(pack(PLACES, [routes[1]]))).toEqual([]);
  });
});

describe('pack:check on Areas', () => {
  // Purpose: the command prints an Area's notes among a file's format notes and its entrances as a list, alone and with
  // --stack; notes keep the exit code at 0.
  it('prints the notes and the entrances alone and with --stack, and keeps the exit code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-areas-'));
    try {
      const setting = join(dir, '1-fen.pack.json');
      const adventure = join(dir, '2-mill.pack.json');
      writeFileSync(setting, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'rules' }, items: [{ id: 'reed-rope', name: 'Reed rope', category: 'gear' }] }));
      const routes = [{ id: 'rw-mill-road', from: 'rw-mill-lane', to: 'sm-sluice', travel: { value: 1, unit: 'hour' } }];
      writeFileSync(adventure, JSON.stringify(pack([{ ...MILL, mode: 'dungeun' }, SLUICE, REEDWICK, GREEN, MILL_LANE], routes)));
      const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
      for (const result of [run(adventure), run('--stack', setting, adventure)]) {
        expect(result.stdout).toContain('locations: "sm": mode "dungeun" isn\'t one of pointToPoint, dungeon, settlement');
        expect(result.stdout).toContain('Entrances, per Area (1; routes into it from another Area):\n  - The Sunken Mill (sm): rw-mill-road from rw-mill-lane in Reedwick, to sm-sluice');
        expect(result.status).toBe(0);
      }
      // Purpose: a mark outside the three words is printed among the errors and makes the exit code 1; a good one is quiet.
      const marked = (exploration) => {
        writeFileSync(adventure, JSON.stringify(pack([MILL, { ...SLUICE, exploration }])));
        return run(adventure);
      };
      const refused = marked('underground');
      expect(refused.stdout).toContain('Errors (1):\n  - locations: "sm-sluice": exploration "underground" isn\'t one of dungeon, wilderness, waterborne.');
      expect(refused.status).toBe(1);
      const accepted = marked('dungeon');
      expect(accepted.stdout).not.toContain('exploration "');
      expect(accepted.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
