// The part of a drawn level that its tile shows (98-4; #1864), and the numbers' room on a drawn map. Every level is invented.
import { describe, expect, it } from 'vitest';
import type { DrawnTileLevel } from '../modules/expedition/drawnViews.ts';
import { featureMarks, numberSpot, tilePart } from './mapMarks.ts';

const level = (more: Partial<DrawnTileLevel>): DrawnTileLevel => ({ name: 'Cellar', map: { width: 24, height: 16 } as DrawnTileLevel['map'], rooms: [], doors: { doors: [], unfound: new Set() }, markers: [], group: 2, place: null, ...more });
const TILE = { width: 480, height: 120 };

describe('the part of the level on its tile', () => {
  // Purpose: the rules in their order: the page's own group's marker, then the page's place, then the whole level; another
  // group's marker moves nothing.
  it('stands round the group’s marker, else the place, else shows the level whole', () => {
    const others = [{ group: 1, at: [1, 1] as [number, number] }];
    const own = { group: 2, at: [10, 5] as [number, number] };
    expect(tilePart(level({ markers: [...others, own], place: { x: 3, y: 3 } }), TILE)).toEqual({ square: 24, x0: 0.5, y0: 3, x1: 20.5, y1: 8 });
    expect(tilePart(level({ markers: others, place: { x: 3, y: 3 } }), TILE)).toEqual({ square: 24, x0: -7, y0: 0.5, x1: 13, y1: 5.5 });
    const whole = tilePart(level({ markers: others }), TILE);
    expect(whole.square).toBeCloseTo(120 / 18);
    expect([whole.y0, whole.y1].map(Math.round)).toEqual([-1, 17]);
    expect(whole.x0).toBeLessThan(0);
    expect(whole.x1).toBeGreaterThan(24);
  });
});

describe('a room’s number beside what the drawing puts in the room', () => {
  const screen = (p: { x: number; y: number }) => ({ x: p.x * 30, y: p.y * 30 });
  const room = { squares: [{ x0: 0, y0: 0, x1: 6, y1: 6 }] };

  // Purpose (98-1): a pit or a well in the middle of a room keeps its number off it; an empty room has it in the middle.
  it('keeps clear of a pit and a well', () => {
    expect(numberSpot(room, [], 15, screen)).toEqual({ x: 90, y: 90 });
    const pit = featureMarks([{ kind: 'pit', squares: { x0: 2, y0: 2, x1: 4, y1: 4 } }], screen, 30);
    const well = featureMarks([{ kind: 'well', at: { x: 3, y: 3 } }], screen, 30);
    for (const marks of [pit, well]) {
      const at = numberSpot(room, marks, 15, screen)!;
      expect(Math.hypot(at.x - 90, at.y - 90)).toBeGreaterThan(30);
    }
  });
});
