// The hexes beside a hex, from their numbers and the Region's grid (#2496; 07, "Hexes, roads and hidden features").
// Invented grids only.
import { describe, expect, it } from 'vitest';
import { hexesBeside, readHexGrid, type HexGrid } from './hexGrid.ts';

const grid = (coords: HexGrid['coords'], keyFormat = 'CCRR'): HexGrid => ({ coords, keyFormat });

describe('readHexGrid', () => {
  // Purpose: a grid is read only as docs/07 writes it; a grid that says less, or two things that can't both be so, is
  // none, so nothing is guessed from it.
  it('reads the four ways of docs/07, and no other', () => {
    expect(readHexGrid({ size: 6, orientation: 'flat', coords: 'offset-odd-columns', keyFormat: 'CCRR', defaultTerrain: 'mire' })).toEqual({ coords: 'offset-odd-columns', keyFormat: 'CCRR' });
    expect(readHexGrid({ coords: 'offset-even-rows', keyFormat: 'RRCC' })).toEqual({ coords: 'offset-even-rows', keyFormat: 'RRCC' });
    for (const none of [undefined, null, 'flat', {}, { coords: 'axial', keyFormat: 'CCRR' }, { coords: 'offset-odd-rows' }, { coords: 'offset-odd-rows', keyFormat: 'CC.RR' }, { coords: 'offset-odd-rows', keyFormat: 'CCRR', orientation: 'flat' }]) {
      expect(readHexGrid(none)).toBeNull();
    }
  });
});

describe('hexesBeside', () => {
  // Purpose: six hexes stand beside one inside the map: the two on its own column, and two on each side, which are the
  // same row and the next for a column that stands lower, and the row before and the same for one that does not.
  it('gives the six, for a moved column and for one that is not', () => {
    expect(hexesBeside(grid('offset-even-columns'), '0412').sort()).toEqual(['0312', '0313', '0411', '0413', '0512', '0513']);
    expect(hexesBeside(grid('offset-odd-columns'), '0412').sort()).toEqual(['0311', '0312', '0411', '0413', '0511', '0512']);
    expect(hexesBeside(grid('offset-odd-columns'), '0312').sort()).toEqual(['0212', '0213', '0311', '0313', '0412', '0413']);
  });

  // Purpose: on a grid moved by rows the same holds with row and column changed about; the number is read as its format
  // writes it, the row first too.
  it('moves rows, and reads a number with the row first', () => {
    expect(hexesBeside(grid('offset-odd-rows'), '0403').sort()).toEqual(['0303', '0402', '0404', '0502', '0503', '0504']);
    expect(hexesBeside(grid('offset-even-rows', 'RRCC'), '0304').sort()).toEqual(['0203', '0204', '0303', '0305', '0403', '0404']);
  });

  // Purpose: at the edge of the map a hex has fewer beside it: no number under 0, and none too long for the format.
  it('leaves out what is off the edge', () => {
    expect(hexesBeside(grid('offset-odd-columns'), '0000').sort()).toEqual(['0001', '0100']);
    expect(hexesBeside(grid('offset-odd-columns'), '9999').sort()).toEqual(['9899', '9998']);
  });

  // Purpose: a number the grid can't read has no hexes beside it.
  it('gives none for a number that is not of the grid', () => {
    for (const odd of ['412', '04120', 'D12a', '']) expect(hexesBeside(grid('offset-odd-columns'), odd)).toEqual([]);
  });

  // Purpose: beside goes both ways: if one hex is beside another, that one is beside it, on each of the four grids.
  it('is the same from both sides', () => {
    for (const coords of ['offset-odd-columns', 'offset-even-columns', 'offset-odd-rows', 'offset-even-rows'] as const) {
      for (const hex of ['0405', '0504', '0505', '0404']) {
        const beside = hexesBeside(grid(coords), hex);
        expect(new Set(beside).size).toBe(6);
        for (const other of beside) expect(hexesBeside(grid(coords), other)).toContain(hex);
      }
    }
  });
});
