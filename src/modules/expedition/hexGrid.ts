// A Region's hex grid (07, "Hexes, roads and hidden features"), as far as End expedition needs it (#2496): which hexes
// stand beside a hex, by their numbers. A grid written in any other way gives none: nothing is guessed. Pure.

const COORDS = ['offset-odd-columns', 'offset-even-columns', 'offset-odd-rows', 'offset-even-rows'] as const;

export interface HexGrid {
  /** Which columns (or rows) stand half a hex further down (or to the right). */
  coords: (typeof COORDS)[number];
  /** How a hex's number is written: "CCRR" is two digits of the column, then two of the row. */
  keyFormat: string;
}

/** A Region's `hexGrid`; null where it does not say how its hexes stand, or says two things that cannot both be so. */
export function readHexGrid(raw: unknown): HexGrid | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { coords: written, keyFormat, orientation } = raw as Record<string, unknown>;
  const coords = COORDS.find((c) => c === written);
  if (!coords || typeof keyFormat !== 'string' || !/^(C+R+|R+C+)$/.test(keyFormat)) return null;
  // Columns are moved on a grid of flat-topped hexes, rows on one of pointy-topped.
  if (orientation !== undefined && orientation !== (coords.endsWith('columns') ? 'flat' : 'pointy')) return null;
  return { coords, keyFormat };
}

/** The numbers of the hexes beside `hex` on its grid, those off the map's low edges left out; none for a number the grid cannot read. */
export function hexesBeside({ coords, keyFormat }: HexGrid, hex: string): string[] {
  if (hex.length !== keyFormat.length || !/^\d+$/.test(hex)) return [];
  const part = (letter: string) => [keyFormat.indexOf(letter), keyFormat.lastIndexOf(letter) + 1] as const;
  const columnAt = part('C');
  const rowAt = part('R');
  const column = Number(hex.slice(...columnAt));
  const row = Number(hex.slice(...rowAt));
  // `line`: the column (or row) that is moved as one; `along`: the hex's place on it.
  const byColumn = coords.endsWith('columns');
  const [line, along] = byColumn ? [column, row] : [row, column];
  const moved = line % 2 === (coords.startsWith('offset-odd') ? 1 : 0);
  const near = moved ? [along, along + 1] : [along - 1, along];
  const beside = [[line, along - 1], [line, along + 1], ...[line - 1, line + 1].flatMap((l) => near.map((a) => [l, a]))];
  return beside.flatMap(([l, a]) => {
    const [c, r] = byColumn ? [l!, a!] : [a!, l!];
    const digits = (n: number, [from, to]: readonly [number, number]) => String(n).padStart(to - from, '0');
    const [cc, rr] = [digits(c, columnAt), digits(r, rowAt)];
    return c < 0 || r < 0 || cc.length + rr.length !== hex.length ? [] : [columnAt[0] === 0 ? cc + rr : rr + cc];
  });
}
