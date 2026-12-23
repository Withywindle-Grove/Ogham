// A dungeon's levels keep the pack's order (#1417 item 6; dmr-r1, "levels listed lowest first"): the importer keeps
// each level's place among the pack's levels as `order` (the importer's, as a person's; 07 §5, TC4), so the big map
// orders the levels itself, whatever order the database reads them back in; an exported file never carries it.
// Invented places only ("The Gull Tower").
import { describe, expect, it } from 'vitest';
import { packFile } from './exportPack.ts';
import { readPackJson } from './packFile.ts';

const pack = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'The Gull Tower', version: '0.1', kind: 'adventure' },
  locations: [
    { id: 'gt', name: 'The Gull Tower', type: 'area' },
    { id: 'gt-cellar', name: 'Cellar', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' } },
    { id: 'gt-ground', name: 'Ground floor', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-ground.uvtt' } },
    { id: 'gt-1', name: 'Gate hall', type: 'room', parentId: 'gt-ground', key: '1' },
  ],
};

describe('a level’s place in the pack (#1417 item 6)', () => {
  // Purpose: the importer keeps each level's (a place with a `vtt` block) place among the pack's levels as `order`, and
  // adds nothing to a place that is not a level.
  it('keeps each level’s place among the levels as `order`', () => {
    const read = readPackJson(JSON.stringify(pack));
    if (!read.ok) throw new Error(read.message);
    const orderOf = (id: string) => (read.pack.entries.find((e) => e.packEntryId === id)?.data as { order?: unknown }).order;
    expect(['gt', 'gt-cellar', 'gt-ground', 'gt-1'].map(orderOf)).toEqual([undefined, 0, 1, undefined]);
  });

  // Purpose: a level with no map file, only squares the app draws it from (crosshatch-maps CM1), keeps its place among
  // the levels, and its new fields come out of an exported file as they were written.
  it('keeps the place and the fields of a level with no map file', () => {
    const vtt = {
      columns: 8, rows: 6, rooms: [{ key: '1', squares: [[0, 0, 3, 3]], shape: 'cave' }], corridors: [[3, 1, 6, 2]],
      doors: [{ x: 3, y: 1.5, opening: true }], stairs: [{ squares: [5, 1, 6, 2], down: 'east' }], features: [{ kind: 'pit', at: [1.5, 1.5] }], draw: true,
    };
    const drawn = { ...pack, locations: pack.locations.map((place) => (place.id === 'gt-ground' ? { ...place, vtt } : place)) };
    const read = readPackJson(JSON.stringify(drawn));
    if (!read.ok) throw new Error(read.message);
    const orderOf = (id: string) => (read.pack.entries.find((e) => e.packEntryId === id)?.data as { order?: unknown }).order;
    expect(['gt-cellar', 'gt-ground'].map(orderOf)).toEqual([0, 1]);
    const shuffled = [...read.pack.entries].reverse();
    const { file } = packFile({ name: 'The Gull Tower', version: '0.1', kind: 'adventure', formatVersion: 4 }, shuffled);
    const levels = (file.locations as Record<string, unknown>[]).filter((place) => 'vtt' in place);
    expect(levels.map((place) => place.id)).toEqual(['gt-cellar', 'gt-ground']);
    expect(levels[1]?.vtt).toEqual(vtt);
  });

  // Purpose: a place that is not a level, added before the levels, leaves the levels' `order` as it was, so an Update
  // that adds one lists no level as changed (review of PR 1445, nit 2).
  it('leaves the levels’ `order` as it was when another place is added before them', () => {
    const more = { ...pack, locations: [{ id: 'gt-gate', name: 'Gate', type: 'area' }, ...pack.locations] };
    const read = readPackJson(JSON.stringify(more));
    if (!read.ok) throw new Error(read.message);
    const orderOf = (id: string) => (read.pack.entries.find((e) => e.packEntryId === id)?.data as { order?: unknown }).order;
    expect(['gt-cellar', 'gt-ground'].map(orderOf)).toEqual([0, 1]);
  });

  // Purpose: an exported file lists a dungeon's levels in their `order`, lowest first, whatever order the library gives
  // the entries in, and every other place keeps its slot; importing that file again keeps the same order (review of
  // PR 1445, finding 1).
  it('lists the levels lowest first in an exported file, and importing it keeps that order', () => {
    const read = readPackJson(JSON.stringify(pack));
    if (!read.ok) throw new Error(read.message);
    const byId = (id: string) => read.pack.entries.find((e) => e.packEntryId === id)!;
    const shuffled = [byId('gt'), byId('gt-ground'), byId('gt-1'), byId('gt-cellar')];
    const { file } = packFile({ name: 'The Gull Tower', version: '0.1', kind: 'adventure', formatVersion: 4 }, shuffled);
    expect((file.locations as Record<string, unknown>[]).map((place) => place.id)).toEqual(['gt', 'gt-cellar', 'gt-1', 'gt-ground']);
    const again = readPackJson(JSON.stringify(file));
    if (!again.ok) throw new Error(again.message);
    const orderOf = (id: string) => (again.pack.entries.find((e) => e.packEntryId === id)?.data as { order?: unknown }).order;
    expect(['gt-cellar', 'gt-ground'].map(orderOf)).toEqual([0, 1]);
  });

  // Purpose: the importer keeps the levels' `order`, and no place in the exported file carries it.
  it('keeps the levels’ `order` and writes none of it to an exported file', () => {
    const read = readPackJson(JSON.stringify(pack));
    if (!read.ok) throw new Error(read.message);
    const kept = read.pack.entries.filter((e) => (e.data as { order?: unknown }).order !== undefined).map((e) => e.packEntryId);
    expect(kept).toEqual(['gt-cellar', 'gt-ground']);
    const { file } = packFile({ name: 'The Gull Tower', version: '0.1', kind: 'adventure' }, read.pack.entries);
    expect((file.locations as Record<string, unknown>[]).map((place) => [place.id, 'order' in place])).toEqual([
      ['gt', false],
      ['gt-cellar', false],
      ['gt-ground', false],
      ['gt-1', false],
    ]);
  });
});
