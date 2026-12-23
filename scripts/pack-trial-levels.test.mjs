// Tests for the test book's adventure half (spec pack-creator-test-book, TB1, #1930): the levels' squares, which draw the
// book's maps and which the right packs take over, and what the rooms' text says about them. No test here opens a
// browser: the source is read as text.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { doorSides, levelParts, partHolds } from '../src/modules/expedition/levelSquares.ts';
import { readVttBlock } from '../src/modules/expedition/levelMap.ts';
import { drawnMapNotes } from './pack-drawn-maps.mjs';
import { BOOK_DIR } from './pack-trial-stamp.mjs';

const SOURCE = join(BOOK_DIR, 'source');
const levels = JSON.parse(readFileSync(join(SOURCE, 'levels.json'), 'utf8'));
const book = readdirSync(SOURCE).filter((name) => name.endsWith('.html')).sort().map((name) => readFileSync(join(SOURCE, name), 'utf8')).join('\n');

const words = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const sorted = (numbers) => [...new Set(numbers)].sort((a, b) => a - b);

/** Each room's text, by its number: from its heading to the next heading of that size, or the end of its page. */
const roomText = new Map([...book.matchAll(/<h2>(\d+)\. [^<]*<\/h2>([\s\S]*?)(?=<h2>|<\/section>)/g)].map(([, key, text]) => [key, text]));

/** The rooms that can be reached from each room with no other room between, as the squares have them, by room number. */
function neighbours() {
  const parts = levels.flatMap((level) => levelParts(readVttBlock(level)).map((part) => ({ ...part, level: level.id })));
  const at = (level, square) => parts.find((part) => part.level === level && partHolds(part, square));
  const joins = levels.flatMap((level) => level.doors.map((door) => doorSides(door).map((square) => at(level.id, square))));
  // The two levels lie on one grid, so a flight of steps has the same squares on both.
  for (const { squares: [x, y] } of levels[0].stairs) joins.push(levels.map((level) => at(level.id, { x, y })));
  const touch = (a, b) => {
    const across = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    const down = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    return across >= 0 && down >= 0 && across + down > 0;
  };
  const corridors = parts.filter((part) => part.room === null);
  for (const a of corridors) for (const b of corridors) if (a !== b && a.level === b.level && touch(a.squares[0], b.squares[0])) joins.push([a, b]);
  const next = (part) => joins.filter((join) => join.includes(part)).flatMap((join) => join.filter((other) => other && other !== part));

  return new Map(parts.filter((part) => part.room !== null).map((room) => {
    const seen = new Set([room]);
    const found = [];
    const walk = (part) => {
      for (const other of next(part)) {
        if (seen.has(other)) continue;
        seen.add(other);
        if (other.room === null) walk(other);
        else found.push(Number(other.room));
      }
    };
    walk(room);
    return [room.room, sorted(found)];
  }));
}

describe('the levels of the test book', () => {
  // Purpose: the pack checker finds nothing wrong with either level's squares, so the right packs can take them as they are.
  it.each(levels.map((level) => [level.id, level]))('gives squares the app can draw: %s', (_id, level) => {
    const waySquares = level.stairs.map(({ squares: [x, y] }) => ({ x, y, hidden: false }));
    expect(drawnMapNotes({ ...level, draw: true }, level.name, { hiddenDoors: level.doors.filter((door) => door.secret), waySquares })).toEqual([]);
  });

  // Purpose: each level has the one secret door that the book marks with an S.
  it('has one secret door on each level', () => {
    expect(levels.map((level) => level.doors.filter((door) => door.secret).length)).toEqual([1, 1]);
  });
});

describe('the rooms of the test book', () => {
  // Purpose: the book prints rooms 1 to 15 once each, and the maps have the same rooms.
  it('has the same rooms on the maps and in the text', () => {
    expect([...roomText.keys()]).toEqual(Array.from({ length: 15 }, (_, i) => String(i + 1)));
    expect(levels.flatMap((level) => level.rooms.map((room) => room.key))).toEqual([...roomText.keys()]);
  });

  // Purpose: the size that a room's text prints is the size its squares have on the map.
  it.each(levels.flatMap((level) => level.rooms.map((room) => [room.key, room, level.squareFeet])))('prints the size of room %s as the map has it', (key, room, feet) => {
    const side = (from, to) => (Math.max(...room.squares.map((r) => r[to])) - Math.min(...room.squares.map((r) => r[from]))) * feet;
    const size = room.shape === 'round' ? `is ${side(0, 2)} feet across` : `is ${side(0, 2)} by ${side(1, 3)} feet`;
    expect(words(roomText.get(key))).toContain(size);
  });

  // Purpose: a room's "Ways out" names the rooms that the map joins it to, and no other; only room 14 leaves one out, the
  // secret steps from room 4, which is planted (fault 9).
  it('names each room\'s ways out as the maps have them', () => {
    const told = new Map([...roomText].map(([key, text]) => [key, sorted((/<b>Ways out:<\/b>([^<]*)/.exec(text)?.[1].match(/\d+/g) ?? []).map(Number))]));
    const drawn = neighbours();
    expect(drawn.get('14')).toEqual([4, 10]);
    drawn.set('14', [10]);
    expect(told).toEqual(drawn);
  });
});

describe('the pages of the test book', () => {
  // Purpose: the book has printed pages 1 to 16, in order.
  it('has 16 printed pages', () => {
    expect([...book.matchAll(/data-page="(\d+)"/g)].map(([, page]) => Number(page))).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });

  // Purpose: the contents page lists every heading and table title with its page, but for the two that are planted (fault 2).
  it('lists every heading in the contents but the two planted ones', () => {
    const contents = /<section class="page contents">([\s\S]*?)<\/section>/.exec(book)[1];
    const listed = [...contents.matchAll(/<span>([^<]*)<\/span><span>(\d+)<\/span>/g)].map(([, title, page]) => `${title}, ${page}`);
    const printed = [...book.matchAll(/<section class="page" data-page="(\d+)">([\s\S]*?)<\/section>/g)]
      .flatMap(([, page, html]) => [...html.matchAll(/<h[1-4]>([^<]*)<\/h[1-4]>/g)].map(([, title]) => `${title}, ${page}`));
    expect(printed.filter((heading) => !listed.includes(heading))).toEqual(['When the light fails, 3', 'The mood of strangers, 4']);
    expect(listed.filter((heading) => !printed.includes(heading))).toEqual([]);
  });

  // Purpose: a creature's stat line in a danger box is the one page 5 prints, so the book has no misprint nobody planted.
  it('repeats the creatures\' stat lines word for word', () => {
    const lines = [...book.matchAll(/<p>([A-Z][a-z]+ [A-Za-z]+): (<b>AC<\/b>[^\n]*)<\/p>/g)];
    expect(lines.map(([, name]) => name)).toEqual(['Reed hound', 'Bog lurker', 'Lantern Warden']);
    for (const [, name, line] of lines) {
      expect(new RegExp(`<h2>${name}</h2>[\\s\\S]*?<p>(<b>AC</b>[^\\n]*)</p>`).exec(book)[1], name).toBe(line);
    }
  });
});
