// The pack checker's notes on the squares the app draws a level from (docs/specs/crosshatch-maps.md, CM1; ticket #1859):
// what a level lacks before it can be drawn, the entries the app can't read, and those that stand in the wrong place.
// Read through the checker's own entry point. Every pack, place and number here is invented ("The Gull Tower").
import { describe, expect, it } from 'vitest';
import { dungeonMapNotes } from './pack-dungeon-maps.mjs';

/** A complete level with no map file: two corridors that touch, three rooms, each with a way in. */
const squares = {
  columns: 24, rows: 16, squareFeet: 5,
  rooms: [
    { key: '1', squares: [[1, 8, 6, 13]] },
    { key: '2', squares: [[17, 9, 23, 12]], shape: 'cave' },
    { key: '3', squares: [[7, 12, 11, 16]], shape: 'round' },
  ],
  corridors: [[6, 10, 17, 11], [8, 11, 9, 12]],
  doors: [{ x: 6, y: 10.5 }, { x: 17, y: 10.5, opening: true }, { x: 8.5, y: 12 }],
  stairs: [{ squares: [1, 8, 2, 10], down: 'north' }],
  features: [{ kind: 'pillar', at: [20, 10], seen: true }, { kind: 'pit', squares: [19, 9.5, 21, 11] }],
  draw: true,
};
const AT = 'locations: "gt-ground" vtt';
const notesOf = (vtt, routes = [{ id: 'gt-r-down', from: 'gt-1', to: 'gt-c1', type: 'stairs', fromSquare: { x: 1, y: 9 }, toSquare: { x: 0, y: 0 } }]) =>
  dungeonMapNotes({
    locations: [
      { id: 'gt', name: 'The Gull Tower', type: 'area', mode: 'dungeon' },
      { id: 'gt-cellar', name: 'Cellar', type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull-cellar.uvtt' } },
      { id: 'gt-c1', name: 'Salt cellar', type: 'room', key: '1', parentId: 'gt-cellar' },
      { id: 'gt-ground', name: 'Ground floor', type: 'floor', parentId: 'gt', vtt },
      ...['1', '2', '3'].map((key) => ({ id: `gt-${key}`, name: `Room ${key}`, type: 'room', key, parentId: 'gt-ground' })),
    ],
    routes,
  });
/** The complete level with some fields changed; a field given as undefined is not written. */
const withFields = (fields) => notesOf(JSON.parse(JSON.stringify({ ...squares, ...fields })));

describe('a level the app can draw', () => {
  // Purpose: a complete level earns no note, with no map file and with one.
  it('says nothing of complete squares', () => {
    expect(notesOf(squares)).toEqual([]);
    expect(withFields({ file: 'maps/gull-ground.uvtt' })).toEqual([]);
  });

  // Purpose: a level that is one room, with an empty list of doors, is complete: there is no other part to come from.
  it('takes a level of one room', () => {
    expect(withFields({ rooms: [squares.rooms[0]], corridors: undefined, doors: [], features: undefined })).toEqual([]);
  });

  // Purpose: a pack written before these fields, with a map file and rooms that touch or lie on each other, earns no new
  // note.
  it('says nothing new of an old pack', () => {
    expect(notesOf({ file: 'maps/gull-ground.uvtt', columns: 24, rows: 16, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }, { key: '2', squares: [[3, 3, 8, 8]] }] })).toEqual([]);
    expect(notesOf({ file: 'maps/gull-ground.uvtt' })).toEqual([]);
  });
});

describe('what a level lacks', () => {
  // Purpose: a level with neither a map file nor complete squares is named once, with each thing that is missing.
  it('names a level with neither a file nor complete squares', () => {
    expect(notesOf({ squareFeet: 5 })).toEqual([
      `${AT}: no file and no complete squares, so the level has no map. Write the VTT file's path, as an image's file; or, for a map the app draws, write columns; write rows; write rooms, each with its squares; write doors (an empty list when there is none).`,
    ]);
  });

  // Purpose: `draw` on a level the app can't draw is named, though the level has a map file; without `draw` the same
  // level says nothing of it.
  it('names draw on a level that is not complete', () => {
    const level = { file: 'maps/gull-ground.uvtt', columns: 24, rows: 16, rooms: [{ key: '1', squares: [[1, 8, 6, 13]] }] };
    expect(notesOf({ ...level, draw: true })).toEqual([`${AT}: draw is true, but the squares are not complete, so the app can't draw the level: write doors (an empty list when there is none).`]);
    expect(notesOf({ ...level, draw: false })).toEqual([]);
  });

  // Purpose: a room that no door or opening leads into makes the level incomplete and is named itself; touching a
  // corridor is not enough, because a wall stands between them.
  it('names a room that nothing reaches', () => {
    expect(withFields({ draw: undefined, doors: squares.doors.slice(0, 2) })).toEqual([
      `${AT}: no file and no complete squares, so the level has no map. Write the VTT file's path, as an image's file; or, for a map the app draws, give each room a door or an opening to another part.`,
      `${AT}, room "3": nothing reaches it; write the door or the opening that leads into it in doors, a secret door too.`,
    ]);
  });

  // Purpose: with several things wrong, one note says what the level lacks: no file comes before `draw`, and no list of
  // doors before the rooms that nothing reaches.
  it('says once what is missing, the first cause first', () => {
    expect(withFields({ doors: undefined, corridors: undefined, stairs: undefined, features: undefined })).toEqual([
      `${AT}: no file and no complete squares, so the level has no map. Write the VTT file's path, as an image's file; or, for a map the app draws, write doors (an empty list when there is none).`,
    ]);
  });

  // Purpose: a room behind a hidden way is reached by that way's door, though the list of doors leaves it out: the app
  // draws a hidden door there. An open way's door is no such door, and a hidden one on another level is none here.
  it('counts the door of a hidden way as a way in', () => {
    const unlisted = { ...squares, stairs: [], doors: squares.doors.slice(0, 2) };
    const way = { id: 'gt-r-secret', from: 'gt-1', to: 'gt-3', door: { x: 8.5, y: 12 } };
    const unreached = expect.stringContaining('room "3": nothing reaches it');
    expect(notesOf(unlisted, [{ ...way, type: 'secret' }])).toEqual([]);
    expect(notesOf(unlisted, [{ ...way, hidden: true }])).toEqual([]);
    expect(notesOf(unlisted, [{ ...way, type: 'door' }])).toContainEqual(unreached);
    expect(notesOf(unlisted, [{ ...way, type: 'secret', to: 'gt-c1' }])).toContainEqual(unreached);
  });

  // Purpose: a room reached only from off the level is reached: by a way whose square is in it, or on steps that stand
  // against it. Steps that touch only its corner lead nowhere.
  it('counts a way from off the level as a way in', () => {
    const cut = { ...squares, doors: squares.doors.slice(0, 2) };
    const up = (x, y) => [{ id: 'gt-r-up', from: 'gt-c1', to: 'gt-3', type: 'stairs', fromSquare: { x: 0, y: 0 }, toSquare: { x, y } }];
    expect(notesOf({ ...cut, stairs: [] }, up(8, 13))).toEqual([]);
    expect(notesOf({ ...cut, stairs: [{ squares: [11, 13, 13, 14], down: 'east' }] }, up(12, 13))).toEqual([]);
    expect(notesOf({ ...cut, stairs: [{ squares: [11, 11, 13, 12], down: 'east' }] }, up(12, 11))).toContainEqual(expect.stringContaining('room "3": nothing reaches it'));
    // A way from a place on no level comes in the same way; its one square, with no steps written, may stand beside.
    expect(notesOf({ ...cut, stairs: [] }, [{ id: 'gt-r-yard', from: 'gt', to: 'gt-3', toSquare: { x: 11, y: 13 } }]).filter((note) => note.startsWith(AT))).toEqual([]);
  });

  // Purpose: steps between a corridor and a room would lead round the wall between them, so they lead into neither and are
  // named, until an opening of the list says where they lead. So are steps that touch nothing.
  it('names steps that stand between a room and another part, or against none', () => {
    const cut = { ...squares, stairs: [], doors: squares.doors.slice(0, 2) };
    const up = (x, y) => [{ id: 'gt-r-up', from: 'gt-c1', to: 'gt-3', type: 'stairs', fromSquare: { x: 0, y: 0 }, toSquare: { x, y } }];
    const named = (x, y) => `${AT}, steps [${x}, ${y}, ${x + 1}, ${y + 1}]: they stand between a room and another part, or against none, so nobody can walk onto them; write the door or the opening that leads onto them in doors.`;
    const unreached = expect.stringContaining('room "3": nothing reaches it');
    expect(notesOf(cut, up(9, 11))).toEqual(expect.arrayContaining([unreached, named(9, 11)]));
    expect(notesOf({ ...cut, doors: [...cut.doors, { x: 9.5, y: 12, opening: true }] }, up(9, 11))).toEqual([]);
    expect(notesOf(squares, [...up(1, 9), ...up(21, 2)])).toEqual([named(21, 2)]);
    expect(notesOf({ file: 'maps/gull-ground.uvtt' }, up(21, 2))).toEqual([]);
  });

  // Purpose: steps that lie in one room lead into that room alone, not through the wall into the room beside it.
  it('counts no steps in the next room as a way in', () => {
    const rooms = [{ key: '1', squares: [[0, 0, 4, 4]] }, { key: '2', squares: [[4, 0, 8, 4]] }];
    const up = [{ id: 'gt-r-up', from: 'gt-c1', to: 'gt-1', type: 'stairs', fromSquare: { x: 0, y: 0 }, toSquare: { x: 3, y: 1 } }];
    expect(notesOf({ file: 'maps/gull-ground.uvtt', columns: 24, rows: 16, rooms, doors: [], stairs: [{ squares: [3, 0, 4, 3], down: 'north' }] }, up)).toEqual([
      `${AT}, room "2": nothing reaches it; write the door or the opening that leads into it in doors, a secret door too.`,
    ]);
  });

  // Purpose: a hidden way's door that is near no listed door and is no edge's middle is named, because the app can't put
  // a hidden door there; near a listed door it is that door, and a level that writes no list of doors,
  // with some of the new fields or none, is told nothing.
  it('names a hidden door it cannot place', () => {
    const way = (door) => [{ id: 'gt-r-secret', from: 'gt-1', to: 'gt-3', type: 'secret', door }];
    const level = { ...squares, stairs: [] };
    expect(notesOf(level, way({ x: 9, y: 14 }))).toEqual([
      `${AT}: a hidden way's door (9, 14) is near no door of the list and isn't the middle of a square's edge, so the app can't place it; write it as { "x": 6, "y": 10.5 }.`,
    ]);
    expect(notesOf(level, way({ x: 8, y: 12 }))).toEqual([]);
    const old = { file: 'maps/gull-ground.uvtt', columns: 24, rows: 16 };
    expect(notesOf(old, way({ x: 9, y: 14 }))).toEqual([]);
    expect(notesOf({ ...old, rooms: [{ key: '2', squares: [[17, 9, 23, 12]], shape: 'cave' }] }, way({ x: 9, y: 14 }))).toEqual([]);
  });

  // Purpose: a door that leads from a room to the outside, where the level has no floor, is no way in from another part.
  it('counts no door to the outside as a way in', () => {
    expect(withFields({ file: 'maps/gull-ground.uvtt', draw: undefined, doors: [...squares.doors.slice(0, 2), { x: 8.5, y: 16 }] })).toEqual([
      `${AT}, room "3": nothing reaches it; write the door or the opening that leads into it in doors, a secret door too.`,
    ]);
  });

  // Purpose: a corridor that touches only a corner of another, with no door, is named; the level's rooms are all reached,
  // so it can still be drawn.
  it('names a corridor that nothing reaches', () => {
    expect(withFields({ corridors: [...squares.corridors, [9, 6, 10, 9], [10, 5, 14, 6]] })).toEqual([
      `${AT}, corridor [9, 6, 10, 9]: nothing reaches it; write the door or the opening that leads into it in doors, a secret door too.`,
      `${AT}, corridor [10, 5, 14, 6]: nothing reaches it; write the door or the opening that leads into it in doors, a secret door too.`,
    ]);
  });
});

describe('what the app cannot read', () => {
  // Purpose: each entry the app leaves out is named with the shape it should have, so nothing goes missing in silence.
  it('names a broken corridor, door, stair and feature', () => {
    expect(withFields({
      corridors: [...squares.corridors, [3, 3, 2, 4]],
      doors: [...squares.doors, { x: 6.5, y: 10.5 }, { x: 6, y: 10 }],
      stairs: [...squares.stairs, { squares: [2, 8, 3, 9], down: 'below' }],
      features: [...squares.features, { kind: 'altar', at: [2, 9] }, { kind: 'well', at: [2, 9], squares: [2, 9, 3, 10] }],
    })).toEqual([
      `${AT}, corridor #3: [3, 3, 2, 4] isn't a rectangle of squares [x0, y0, x1, y1] (whole numbers, x1 past x0, y1 past y0); it is left out.`,
      `${AT}, door #4: {"x":6.5, "y":10.5} isn't on a line of the grid, as { "x": 6, "y": 10.5 } (the door's middle: one number whole, the other ending in .5); it is left out.`,
      `${AT}, door #5: {"x":6, "y":10} isn't on a line of the grid, as { "x": 6, "y": 10.5 } (the door's middle: one number whole, the other ending in .5); it is left out.`,
      `${AT}, stair #2: {"squares":[2, 8, 3, 9], "down":"below"} isn't as { "squares": [x0, y0, x1, y1], "down": "south" } (whole squares; north, east, south or west); it is left out.`,
      `${AT}, feature #3: {"kind":"altar", "at":[2, 9]} isn't a pillar, water, pit or well with either "at": [x, y] or "squares": [x0, y0, x1, y1] (halves allowed); it is left out.`,
      `${AT}, feature #4: {"kind":"well", "at":[2, 9], "squares":[2, 9, 3, 10]} isn't a pillar, water, pit or well with either "at": [x, y] or "squares": [x0, y0, x1, y1] (halves allowed); it is left out.`,
    ]);
  });

  // Purpose: a room with a key and no squares is left out, and says so, whatever its shape: else the level could be
  // drawn without it.
  it('names a room with no squares', () => {
    expect(withFields({ rooms: [...squares.rooms, { key: '1', squares: [] }, { key: '2', shape: 'star' }] })).toEqual([
      `${AT}, room "1": no squares; the room is left out.`,
      `${AT}, room "2": no squares; the room is left out.`,
    ]);
  });

  // Purpose: an unknown shape, and a round room of two rectangles, are named; the rooms keep their squares.
  it('names a shape it cannot draw', () => {
    const [one, two, three] = squares.rooms;
    expect(withFields({ rooms: [{ ...one, shape: 'star' }, two, { ...three, squares: [[7, 12, 11, 15], [7, 15, 10, 16]] }] })).toEqual([
      `${AT}, room "1": "star" is not a shape the app knows (cave, round); the room is drawn with straight walls.`,
      `${AT}, room "3": a round room is one rectangle, and this one has 2; it is drawn with straight walls.`,
    ]);
  });

  // Purpose: a yes not written as true reads as no, and says so: a pit marked seen "yes" stays hidden from players.
  it('names a yes that is not true, and a list that is not one', () => {
    expect(withFields({ draw: 'yes', stairs: 'north', doors: [{ x: 6, y: 10.5, opening: 1 }, ...squares.doors.slice(1)], features: [{ kind: 'well', at: [2, 9], seen: 'yes' }] })).toEqual([
      `${AT}: draw should be true, or left out; "yes" reads as left out.`,
      `${AT}: stairs should be a list; it reads as none.`,
      `${AT}, door #1: opening should be true, or left out; 1 reads as left out.`,
      `${AT}, feature #1: seen should be true, or left out; "yes" reads as left out.`,
    ]);
  });
});

describe('what stands in the wrong place', () => {
  // Purpose: a door in solid rock, a feature on no floor and a stair no way uses are each named.
  it('names a door, a feature and a stair with nothing there', () => {
    expect(withFields({
      doors: [...squares.doors, { x: 20, y: 2.5 }],
      features: [{ kind: 'water', squares: [18, 1, 20, 3.5] }, { kind: 'pillar', at: [15, 3] }],
      stairs: [{ squares: [3, 8, 4, 10], down: 'south' }],
    })).toEqual([
      `${AT}, door (20, 2.5): it touches no room and no corridor.`,
      `${AT}, stair [3, 8, 4, 10]: no way off the level has its square on it (fromSquare, toSquare).`,
      `${AT}, water [18, 1, 20, 3.5]: outside every room and corridor.`,
      `${AT}, pillar [15, 3]: outside every room and corridor.`,
    ]);
  });

  // Purpose: steps that stand against a room are floor of their own: a door at their end and a pillar on them are in place.
  it('takes steps beside a room as floor', () => {
    expect(notesOf(
      { ...squares, stairs: [{ squares: [1, 13, 2, 15], down: 'south' }], doors: [...squares.doors, { x: 1.5, y: 15 }], features: [{ kind: 'pillar', at: [1, 15] }] },
      [{ id: 'gt-r-down', from: 'gt-1', to: 'gt-c1', type: 'stairs', fromSquare: { x: 1, y: 14 }, toSquare: { x: 0, y: 0 } }],
    )).toEqual([]);
  });

  // Purpose: a stair is used by a way that arrives on this level too, and not by one whose square is on another level.
  it('finds the way of a stair from either end, on its own level only', () => {
    expect(notesOf(squares, [{ id: 'gt-r-up', from: 'gt-c1', to: 'gt-1', type: 'stairs', fromSquare: { x: 0, y: 0 }, toSquare: { x: 1, y: 8 } }])).toEqual([]);
    expect(notesOf(squares, [{ id: 'gt-r-up', from: 'gt-c1', to: 'gt-1', type: 'stairs', fromSquare: { x: 1, y: 8 }, toSquare: { x: 5, y: 12 } }])).toEqual([
      `${AT}, stair [1, 8, 2, 10]: no way off the level has its square on it (fromSquare, toSquare).`,
    ]);
  });

  // Purpose: a corridor, a door, a stair and a feature past the level's grid are each named.
  it('names what is outside the grid', () => {
    expect(withFields({
      corridors: [...squares.corridors, [23, 10, 26, 11]],
      doors: [...squares.doors, { x: 23, y: 10.5 }, { x: 25, y: 10.5 }],
      stairs: [{ squares: [23, 15, 24, 17], down: 'south' }],
      features: [{ kind: 'well', at: [24.5, 10] }],
    })).toEqual([
      `${AT}, corridor [23, 10, 26, 11]: outside the grid of 24 by 16 squares.`,
      `${AT}, door (25, 10.5): outside the grid of 24 by 16 squares.`,
      `${AT}, stair [23, 15, 24, 17]: outside the grid of 24 by 16 squares.`,
      `${AT}, well [24.5, 10]: outside the grid of 24 by 16 squares.`,
    ]);
  });

  // Purpose: a feature that players should see, on a room's wall line or partly in the rock, is named, because they never
  // will; inside the room, or kept for the GM, it is not.
  it('names a feature that players should see and never will', () => {
    const never = (what) => `${AT}, ${what}: seen is true, but it touches a square with no floor (the wall's own line counts), so players never see it; move it by half a square.`;
    const of = (seen) => withFields({ features: [{ kind: 'pillar', at: [20, 9], seen }, { kind: 'water', squares: [22, 10, 24, 11], seen }, { kind: 'pillar', at: [20, 9.5], seen }] });
    expect(of(true)).toEqual([never('pillar [20, 9]'), never('water [22, 10, 24, 11]')]);
    expect(of(false)).toEqual([]);
  });

  // Purpose: a corridor drawn over a room, and a corridor over another, are named: a square belongs to one part.
  it('names two parts that lie on each other', () => {
    expect(withFields({ corridors: [[5, 10, 17, 11], [8, 10, 9, 12]] })).toEqual([
      `${AT}: room "1" and corridor [5, 10, 17, 11] lie on each other.`,
      `${AT}: corridor [5, 10, 17, 11] and corridor [8, 10, 9, 12] lie on each other.`,
    ]);
  });
});
