// The pack checker's notes on a dungeon level's map fields (docs/specs/dungeon-maps.md, DM2; ticket #954): a room's
// outline outside its level's grid, a secret door tied to no door, a way between levels with a square on one side only,
// and the shapes the app can't read. Every pack, place and number here is invented ("The Gull Tower").
import { describe, expect, it } from 'vitest';
import { dungeonMapNotes } from './pack-dungeon-maps.mjs';
import { formatNotes } from './pack-format.mjs';

const ground = (vtt = {}) => ({
  id: 'gt-ground', name: 'Ground floor', type: 'floor', parentId: 'gt',
  vtt: { file: 'maps/gull-ground.uvtt', squareFeet: 5, columns: 24, rows: 16, rooms: [{ key: '1', squares: [[2, 2, 7, 10]] }, { key: '2', squares: [[8, 2, 12, 10]] }], ...vtt },
});
const loft = { id: 'gt-loft', name: 'Loft', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-loft.uvtt', squareFeet: 5, columns: 10, rows: 10 } };
const tower = (routes = [], ground_ = ground()) => ({
  locations: [
    { id: 'gt', name: 'The Gull Tower', type: 'area', mode: 'dungeon' },
    ground_,
    { id: 'gt-1', name: 'Net store', type: 'room', key: '1', parentId: 'gt-ground' },
    { id: 'gt-2', name: 'Gutting hall', type: 'room', key: '2', parentId: 'gt-ground' },
    { id: 'gt-closet', name: 'Closet', type: 'room', key: '3', parentId: 'gt-ground' },
    loft,
    { id: 'gt-l1', name: 'Lamp room', type: 'room', key: '1', parentId: 'gt-loft' },
    { id: 'gt-yard', name: 'Yard', type: 'location' },
  ],
  routes,
});

describe("a level's map block", () => {
  // Purpose: a level written as 07 says, with a secret door tied by its position and stairs with both squares, earns no
  // note; a pack with no level map earns none.
  it('says nothing of a well-written level', () => {
    expect(dungeonMapNotes(tower([
      { id: 'gt-r-12', from: 'gt-1', to: 'gt-2', type: 'door' },
      { id: 'gt-r-closet', from: 'gt-2', to: 'gt-closet', type: 'secret', hidden: true, door: { x: 12, y: 5 } },
      { id: 'gt-r-up', from: 'gt-1', to: 'gt-l1', type: 'stairs', fromSquare: { x: 3, y: 3 }, toSquare: { x: 3, y: 4 } },
      { id: 'gt-r-out', from: 'gt-yard', to: 'gt-1', type: 'secret' },
    ]))).toEqual([]);
    expect(dungeonMapNotes({ locations: [{ id: 'gt', name: 'The Gull Tower' }] })).toEqual([]);
  });

  // Purpose: a room's outline reaching past the level's grid is named, so the Pack Creator fixes it before the fog
  // clears squares the map doesn't have.
  it("names a room's outline outside the grid", () => {
    const notes = dungeonMapNotes(tower([], ground({ rooms: [{ key: '1', squares: [[2, 2, 7, 10], [20, 12, 25, 16]] }, { key: '2', squares: [[8, 14, 12, 17]] }] })));
    expect(notes).toEqual([
      'locations: "gt-ground" vtt, room "1": its squares [20, 12, 25, 16] reach outside the grid of 24 by 16 squares.',
      'locations: "gt-ground" vtt, room "2": its squares [8, 14, 12, 17] reach outside the grid of 24 by 16 squares.',
    ]);
  });

  // Purpose: the shapes the app can't read are named: no file and no complete squares, a square size or grid size that isn't a whole number of
  // 1 or more, a room with no key, a rectangle that isn't four whole numbers running right and down, and a room key
  // that names no place on its level.
  it('names what it cannot read', () => {
    const notes = dungeonMapNotes(tower([], ground({
      file: '', squareFeet: 2.5, columns: 'wide',
      rooms: [{ squares: [[0, 0, 1, 1]] }, { key: '2', squares: [[4, 4, 3, 5]] }, { key: '9', squares: [[0, 0, 1, 1]] }],
    })));
    expect(notes).toEqual([
      'locations: "gt-ground" vtt: squareFeet should be a whole number of feet, 1 or more; the app counts 5 ft.',
      'locations: "gt-ground" vtt: columns should be a whole number of squares, 1 or more; nothing is checked against the grid.',
      'locations: "gt-ground" vtt, room #1: no key; the room is left out.',
      'locations: "gt-ground" vtt, room "2": [4, 4, 3, 5] isn\'t a rectangle of squares [x0, y0, x1, y1] (whole numbers, x1 past x0, y1 past y0); it is left out.',
      'locations: "gt-ground" vtt, room "9": no place on this level has key "9".',
      'locations: "gt-ground" vtt: no file and no complete squares, so the level has no map. Write the VTT file\'s path, as an image\'s file; or, for a map the app draws, write columns; write doors (an empty list when there is none).',
    ]);
  });
});

describe('a secret door and its door', () => {
  // Purpose: a secret or hidden way between two places of one level with a map, naming no door, is named: the map
  // couldn't keep its door hidden. So it is on a level with no map file, which the app draws.
  it('names a secret door tied to no door', () => {
    const notes = dungeonMapNotes(tower([
      { id: 'gt-r-closet', from: 'gt-2', to: 'gt-closet', type: 'secret' },
      { id: 'gt-r-hidden', from: 'gt-1', to: 'gt-2', hidden: true, door: { x: 'east' } },
    ]));
    expect(notes).toEqual([
      'routes: "gt-r-closet": a secret way on "gt-ground", which has a map, is tied to no door; write its door\'s middle as "door": { "x": 12, "y": 5.5 }, in squares from the grid\'s top-left.',
      'routes: "gt-r-hidden": a secret way on "gt-ground", which has a map, is tied to no door; write its door\'s middle as "door": { "x": 12, "y": 5.5 }, in squares from the grid\'s top-left.',
    ]);
    const drawn = ground({ file: undefined, corridors: [[7, 5, 8, 6]], doors: [{ x: 7, y: 5.5 }, { x: 8, y: 5.5 }] });
    expect(dungeonMapNotes(tower([{ id: 'gt-r-closet', from: 'gt-2', to: 'gt-closet', type: 'secret' }], drawn))).toEqual(notes.slice(0, 1));
  });

  // Purpose: a door outside its level's grid, or on a route whose `from` is on no level with a map, is named.
  it('names a door off its grid or on no mapped level', () => {
    const notes = dungeonMapNotes(tower([
      { id: 'gt-r-closet', from: 'gt-2', to: 'gt-closet', type: 'secret', door: { x: 30, y: 5 } },
      { id: 'gt-r-yard', from: 'gt-yard', to: 'gt-1', type: 'secret', door: { x: 1, y: 1 } },
    ]));
    expect(notes).toEqual([
      'routes: "gt-r-closet": its door (30, 5) is outside the grid of 24 by 16 squares on "gt-ground".',
      'routes: "gt-r-yard": its door is on no level with a map (its from, "gt-yard"); it is tied to no door.',
    ]);
  });
});

describe('a way between levels and its squares', () => {
  // Purpose: a way with its square on one level only is named: "Take the stairs?" can't move the party to the other end.
  it('names a way with a square on one side only', () => {
    const notes = dungeonMapNotes(tower([
      { id: 'gt-r-up', from: 'gt-1', to: 'gt-l1', type: 'stairs', fromSquare: { x: 3, y: 3 } },
      { id: 'gt-r-down', from: 'gt-l1', to: 'gt-1', type: 'stairs', fromSquare: { x: 3, y: 4.5 }, toSquare: { x: 3, y: 3 } },
    ]));
    expect(notes).toEqual([
      'routes: "gt-r-up": a way between levels with its square on one side only (fromSquare); write toSquare too, or neither.',
      'routes: "gt-r-down": fromSquare should be a whole square { "x": 3, "y": 4 } (column and row from 0); it reads as none.',
      'routes: "gt-r-down": a way between levels with its square on one side only (toSquare); write fromSquare too, or neither.',
    ]);
  });

  // Purpose: a way's square outside its level's grid is named.
  it("names a square outside its level's grid", () => {
    const notes = dungeonMapNotes(tower([{ id: 'gt-r-up', from: 'gt-1', to: 'gt-l1', type: 'stairs', fromSquare: { x: 3, y: 3 }, toSquare: { x: 10, y: 2 } }]));
    expect(notes).toEqual(['routes: "gt-r-up": its toSquare (10, 2) is outside the grid of 10 by 10 squares on "gt-loft".']);
  });

  // Purpose: the notes reach the checker's Format notes.
  it('reaches the checker through formatNotes', () => {
    expect(formatNotes(tower([{ id: 'gt-r-up', from: 'gt-1', to: 'gt-l1', fromSquare: { x: 3, y: 3 } }]))).toContain(
      'routes: "gt-r-up": a way between levels with its square on one side only (fromSquare); write toSquare too, or neither.',
    );
  });
});
