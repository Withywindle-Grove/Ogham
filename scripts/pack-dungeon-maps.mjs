// The pack checker's notes on a dungeon level's map fields (docs/specs/dungeon-maps.md, DM2; ticket #954; 07 Adventure
// packs §2 `vtt`, §3 `door`, `fromSquare`, `toSquare`), beside the dungeon turn's (pack-dungeon-turn.mjs):
//  - a level's `vtt` block the app can't read: no file, a square or grid size that isn't a whole number of 1 or more,
//    a room with no key or a rectangle that isn't one, a room key no place on the level has;
//  - a room's outline outside the level's grid (`columns` by `rows`);
//  - a secret door tied to no door: a route of `type: "secret"` or `hidden: true` between two places of one level with
//    a map file and no `door`; a `door` outside its level's grid, or on a route whose `from` is on no such level;
//  - a way between levels with a square on one side only, a square that isn't whole, or one outside its level's grid.
// The checker has the pack file only, never the VTT file: the grid is the one the level writes. Notes only: nothing
// blocks an import, and the exit code stays. The fields are read with the app's own reader (levelMap.ts).
//
// Used by scripts/pack-format.mjs (formatNotes); tested in scripts/pack-dungeon-maps.test.mjs with invented packs.

import { readDoorPoint, readLevelMap, readRect, readSquare } from '../src/modules/expedition/levelMap.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const list = (value) => (Array.isArray(value) ? value : []);
const text = (value) => (typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '');
const counted = (value) => Number.isInteger(value) && value >= 1;

/** The level a place is on: the nearest place up its `parentId` chain (itself first) with a `vtt` block. */
function levelOf(id, byId) {
  const seen = new Set();
  for (let at = byId.get(id); at && !seen.has(at); at = byId.get(text(at.parentId))) {
    seen.add(at);
    if (isObject(at.vtt)) return at;
  }
  return null;
}

/** The grid a level writes, when it writes both sizes. */
const gridOf = (level) => {
  const map = readLevelMap(level);
  return map && map.columns && map.rows ? { columns: map.columns, rows: map.rows } : null;
};
const gridWords = (grid) => `the grid of ${grid.columns} by ${grid.rows} squares`;

function levelNotes(level, places, byId) {
  const where = `locations: "${text(level.id)}" vtt`;
  const vtt = level.vtt;
  const notes = [];
  if (!isText(vtt.file)) notes.push(`${where}: no file; the level reads as having no map file. Write the VTT file's path, as an image's file.`);
  if (vtt.squareFeet !== undefined && !counted(vtt.squareFeet)) notes.push(`${where}: squareFeet should be a whole number of feet, 1 or more; the app counts 5 ft.`);
  for (const size of ['columns', 'rows']) {
    if (vtt[size] !== undefined && !counted(vtt[size])) notes.push(`${where}: ${size} should be a whole number of squares, 1 or more; nothing is checked against the grid.`);
  }
  const grid = counted(vtt.columns) && counted(vtt.rows) ? { columns: vtt.columns, rows: vtt.rows } : null;
  const keys = new Set(places.filter((p) => p !== level && levelOf(text(p.id), byId) === level).map((p) => text(p.key)));
  for (const [i, room] of list(vtt.rooms).entries()) {
    const key = isObject(room) ? text(room.key) : '';
    if (!key) {
      notes.push(`${where}, room #${i + 1}: no key; the room is left out.`);
      continue;
    }
    const at = `${where}, room "${key}"`;
    for (const raw of list(room.squares)) {
      const rect = readRect(raw);
      if (!rect) notes.push(`${at}: ${JSON.stringify(raw).replaceAll(',', ', ')} isn't a rectangle of squares [x0, y0, x1, y1] (whole numbers, x1 past x0, y1 past y0); it is left out.`);
      else if (grid && (rect.x1 > grid.columns || rect.y1 > grid.rows)) notes.push(`${at}: its squares [${raw.join(', ')}] reach outside ${gridWords(grid)}.`);
    }
    if (!keys.has(key)) notes.push(`${at}: no place on this level has key "${key}".`);
  }
  return notes;
}

const outside = (point, grid) => point.x < 0 || point.y < 0 || point.x > grid.columns || point.y > grid.rows;
const outsideSquare = (point, grid) => point.x >= grid.columns || point.y >= grid.rows;

function routeNotes(route, byId) {
  const where = `routes: "${text(route.id)}"`;
  const notes = [];
  const fromLevel = levelOf(text(route.from), byId);
  const toLevel = levelOf(text(route.to), byId);
  const secret = route.type === 'secret' || route.hidden === true;
  const door = readDoorPoint(route.door);
  if (door) {
    const grid = fromLevel && gridOf(fromLevel);
    if (!fromLevel) notes.push(`${where}: its door is on no level with a map file (its from, "${text(route.from)}"); it is tied to no door.`);
    else if (grid && outside(door, grid)) notes.push(`${where}: its door (${door.x}, ${door.y}) is outside ${gridWords(grid)} on "${text(fromLevel.id)}".`);
  } else if (secret && fromLevel && fromLevel === toLevel) {
    notes.push(`${where}: a secret way on "${text(fromLevel.id)}", which has a map file, is tied to no door; write its door's middle as "door": { "x": 12, "y": 5.5 }, in squares from the grid's top-left.`);
  }
  const squares = {};
  for (const [side, level] of [['fromSquare', fromLevel], ['toSquare', toLevel]]) {
    if (route[side] === undefined) continue;
    const square = readSquare(route[side]);
    if (!square) {
      notes.push(`${where}: ${side} should be a whole square { "x": 3, "y": 4 } (column and row from 0); it reads as none.`);
      continue;
    }
    squares[side] = square;
    const grid = level && gridOf(level);
    if (grid && outsideSquare(square, grid)) notes.push(`${where}: its ${side} (${square.x}, ${square.y}) is outside ${gridWords(grid)} on "${text(level.id)}".`);
  }
  const written = Object.keys(squares);
  if (written.length === 1) {
    const other = written[0] === 'fromSquare' ? 'toSquare' : 'fromSquare';
    notes.push(`${where}: a way between levels with its square on one side only (${written[0]}); write ${other} too, or neither.`);
  }
  return notes;
}

/** Every note above for one pack file. Never throws. */
export function dungeonMapNotes(file) {
  if (!isObject(file)) return [];
  const places = list(file.locations).filter(isObject);
  const byId = new Map(places.filter((p) => text(p.id)).map((p) => [text(p.id), p]));
  const notes = [];
  for (const level of places.filter((p) => isObject(p.vtt))) notes.push(...levelNotes(level, places, byId));
  for (const route of list(file.routes).filter(isObject)) notes.push(...routeNotes(route, byId));
  return notes;
}
