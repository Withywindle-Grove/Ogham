// The pack checker's notes on the squares the app draws a level from (docs/specs/crosshatch-maps.md, CM1; ticket #1859;
// 07 Adventure packs §2 `vtt`), beside the level's other map notes (pack-dungeon-maps.mjs):
//  - a level with neither a `file` nor complete squares, and `draw` on a level whose squares are not complete, each with
//    what is missing;
//  - an entry the app can't read (a room with no squares, a corridor, a door off the grid's lines, a stair, a feature, a shape), and one outside
//    the level's grid;
//  - a hidden way's door the app can't place; a door that touches no floor, a feature outside every room and corridor, a stair no way off the level uses;
//  - a feature that players should see and never will;
//  - steps outside every room and corridor that stand between a room and another part, or against none, with no door or opening on them;
//  - a room or a corridor that nothing reaches, and two parts that lie on each other.
// A level that writes none of these fields and has a `file` earns none of them. Notes only: nothing blocks an import.
// The fields are read with the app's own reader (levelMap.ts, levelSquares.ts).
//
// Used by scripts/pack-dungeon-maps.mjs; tested in scripts/pack-drawn-maps.test.mjs with invented packs.

import { doorOfRoute, readFeature, readLevelDoor, readRect, readStair, readVttBlock } from '../src/modules/expedition/levelMap.ts';
import { doorSides, featureSquares, lackingToDraw, levelParts, levelSteps, overlap, partHolds, stepsOpenTo, unreachedParts } from '../src/modules/expedition/levelSquares.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const shown = (raw) => (JSON.stringify(raw) ?? 'nothing').replaceAll(',', ', ');
const rectWords = (r) => `[${r.x0}, ${r.y0}, ${r.x1}, ${r.y1}]`;
const partWords = (part) => (part.room === null ? `corridor ${rectWords(part.squares[0])}` : `room "${part.room}"`);

const LACKING = {
  columns: 'write columns',
  rows: 'write rows',
  rooms: 'write rooms, each with its squares',
  doors: 'write doors (an empty list when there is none)',
  ways: 'give each room a door or an opening to another part',
};
const lackingWords = (lacking) => lacking.map((what) => LACKING[what]).join('; ');

/** A yes that isn't written as `true` is read as no. */
const flagNotes = (at, raw, name) =>
  isObject(raw) && raw[name] !== undefined && typeof raw[name] !== 'boolean' ? [`${at}: ${name} should be true, or left out; ${shown(raw[name])} reads as left out.`] : [];

function roomNotes(where, rooms) {
  return list(rooms).filter((room) => isObject(room) && String(room.key ?? '').trim()).flatMap((room) => {
    const at = `${where}, room "${room.key}"`;
    if (!list(room.squares).length) return [`${at}: no squares; the room is left out.`];
    if (room.shape === undefined) return [];
    if (room.shape !== 'cave' && room.shape !== 'round') return [`${at}: ${shown(room.shape)} is not a shape the app knows (cave, round); the room is drawn with straight walls.`];
    if (room.shape === 'round' && list(room.squares).length > 1) return [`${at}: a round room is one rectangle, and this one has ${room.squares.length}; it is drawn with straight walls.`];
    return [];
  });
}

const LISTS = [
  ['corridors', 'corridor', readRect, 'a rectangle of squares [x0, y0, x1, y1] (whole numbers, x1 past x0, y1 past y0)'],
  ['doors', 'door', readLevelDoor, 'on a line of the grid, as { "x": 6, "y": 10.5 } (the door\'s middle: one number whole, the other ending in .5)'],
  ['stairs', 'stair', readStair, 'as { "squares": [x0, y0, x1, y1], "down": "south" } (whole squares; north, east, south or west)'],
  ['features', 'feature', readFeature, 'a pillar, water, pit or well with either "at": [x, y] or "squares": [x0, y0, x1, y1] (halves allowed)'],
];

/** Each entry of the four lists that doesn't read, with the shape it should have. */
const unreadNotes = (where, vtt) => LISTS.flatMap(([field, one, read, shape]) => {
  if (vtt[field] !== undefined && !Array.isArray(vtt[field])) return [`${where}: ${field} should be a list; it reads as none.`];
  return list(vtt[field]).flatMap((raw, i) => (read(raw) ? [] : [`${where}, ${one} #${i + 1}: ${shown(raw)} isn't ${shape}; it is left out.`]));
});

/** The whole squares of a rectangle inside the grid (each is checked against that first). */
const squaresOf = ({ x0, y0, x1, y1 }) => Array.from({ length: (x1 - x0) * (y1 - y0) }, (_, i) => ({ x: x0 + (i % (x1 - x0)), y: y0 + Math.floor(i / (x1 - x0)) }));

/** What reads, but stands in the wrong place. */
function placeNotes(where, map, { waySquares }) {
  const notes = [];
  const parts = levelParts(map);
  const floor = [...parts, ...map.stairs.map(({ squares }) => ({ squares: [squares] }))];
  const leaves = (x, y) => map.columns && map.rows && (x > map.columns || y > map.rows);
  const outside = (at) => notes.push(`${where}, ${at}: outside the grid of ${map.columns} by ${map.rows} squares.`);

  for (const rect of map.corridors) if (leaves(rect.x1, rect.y1)) outside(`corridor ${rectWords(rect)}`);
  for (const door of map.doors ?? []) {
    const at = `door (${door.x}, ${door.y})`;
    if (leaves(door.x, door.y)) outside(at);
    else if (!doorSides(door).some((square) => floor.some((part) => partHolds(part, square)))) notes.push(`${where}, ${at}: it touches no room and no corridor.`);
  }
  for (const { squares } of map.stairs) {
    const at = `stair ${rectWords(squares)}`;
    if (leaves(squares.x1, squares.y1)) outside(at);
    else if (!waySquares.some((square) => partHolds({ squares: [squares] }, square))) notes.push(`${where}, ${at}: no way off the level has its square on it (fromSquare, toSquare).`);
  }
  // With no list of doors the level isn't drawn.
  for (const { squares } of map.doors ? levelSteps(map.stairs, waySquares) : []) {
    if (leaves(squares.x1, squares.y1)) continue;
    const holds = (square) => partHolds({ squares: [squares] }, square);
    const past = squaresOf(squares).some((square) => !parts.some((part) => partHolds(part, square)));
    const door = map.doors.some((at) => doorSides(at).filter(holds).length === 1);
    if (past && !door && !stepsOpenTo(parts, squares).length) notes.push(`${where}, steps ${rectWords(squares)}: they stand between a room and another part, or against none, so nobody can walk onto them; write the door or the opening that leads onto them in doors.`);
  }
  for (const feature of map.features) {
    const { kind, at: point, squares, seen } = feature;
    const at = `${kind} ${squares ? rectWords(squares) : `[${point.x}, ${point.y}]`}`;
    // A point may stand on a room's very edge; a rectangle must share some floor.
    const inside = (r) => (squares ? overlap(r, squares) : point.x >= r.x0 && point.x <= r.x1 && point.y >= r.y0 && point.y <= r.y1);
    if (squares ? leaves(squares.x1, squares.y1) : leaves(point.x, point.y)) outside(at);
    else if (!floor.some((part) => part.squares.some(inside))) notes.push(`${where}, ${at}: outside every room and corridor.`);
    // Players see a feature once every square it touches is known, and rock never is.
    else if (seen && squaresOf(featureSquares(feature)).some((square) => !floor.some((part) => partHolds(part, square)))) notes.push(`${where}, ${at}: seen is true, but it touches a square with no floor (the wall's own line counts), so players never see it; move it by half a square.`);
  }
  parts.forEach((part, i) => {
    for (const other of parts.slice(i + 1)) {
      if (part.squares.some((r) => other.squares.some((s) => overlap(r, s)))) notes.push(`${where}: ${partWords(part)} and ${partWords(other)} lie on each other.`);
    }
  });
  return notes;
}

/**
 * The notes on one level's `vtt` block. `where` starts each note; `routes` is what the pack's routes add to the level
 * (levelSquares.ts, `RoutesOnLevel`).
 */
export function drawnMapNotes(vtt, where, routes) {
  const map = readVttBlock(vtt);
  const lacking = lackingToDraw(map, routes);
  const notes = [];
  if (!map.file && lacking.length) notes.push(`${where}: no file and no complete squares, so the level has no map. Write the VTT file's path, as an image's file; or, for a map the app draws, ${lackingWords(lacking)}.`);
  else if (map.draw && lacking.length) notes.push(`${where}: draw is true, but the squares are not complete, so the app can't draw the level: ${lackingWords(lacking)}.`);

  const written = ['corridors', 'doors', 'stairs', 'features', 'draw'].some((field) => vtt[field] !== undefined) || list(vtt.rooms).some((room) => isObject(room) && room.shape !== undefined);
  if (!written) return notes;
  notes.push(
    ...flagNotes(where, vtt, 'draw'),
    ...roomNotes(where, vtt.rooms),
    ...unreadNotes(where, vtt),
    ...list(vtt.doors).flatMap((door, i) => flagNotes(`${where}, door #${i + 1}`, door, 'opening')),
    ...list(vtt.features).flatMap((feature, i) => flagNotes(`${where}, feature #${i + 1}`, feature, 'seen')),
    ...placeNotes(where, map, routes),
    // With no list of doors the level isn't drawn, and the route's door is tied to the map file's.
    ...(map.doors ? routes.hiddenDoors : [])
      .filter((door) => !readLevelDoor(door) && doorOfRoute(door, map.doors.map((at) => ({ at }))) === null)
      .map((door) => `${where}: a hidden way's door (${door.x}, ${door.y}) is near no door of the list and isn't the middle of a square's edge, so the app can't place it; write it as { "x": 6, "y": 10.5 }.`),
  );
  if (vtt.corridors !== undefined || vtt.doors !== undefined) {
    for (const part of unreachedParts(map, routes)) notes.push(`${where}, ${partWords(part)}: nothing reaches it; write the door or the opening that leads into it in doors, a secret door too.`);
  }
  return notes;
}
