// The VTT reader (dungeon-maps DM1; dxa-1, P-10, frame 82-7): a dungeon level's map file, as a map tool or the Pack
// Creator writes it (.uvtt, .dd2vtt, .df2vtt: one JSON format), read into its picture, grid, walls, doors and lights,
// every position in squares from the grid's top-left corner; or plain words saying why it can't be used. Pure: no
// package (the file is JSON), no storage. The caller says nothing is saved when it gets an error (user story 7).

/** A point in squares from the grid's top-left corner; a wall's or door's end may fall between squares (4.5). */
export interface SquarePoint {
  x: number;
  y: number;
}
/** A straight piece of wall (the file's `line_of_sight` and `objects_line_of_sight`), which blocks sight and movement. */
export interface Wall {
  from: SquarePoint;
  to: SquarePoint;
}
/** A door (the file's `portals`): where it stands, its two ends, and whether the file draws it closed. */
export interface Door {
  at: SquarePoint;
  from: SquarePoint;
  to: SquarePoint;
  closed: boolean;
}
/** A light the file places, and its reach in squares. */
export interface MapLight {
  at: SquarePoint;
  reach: number;
}
/** The map's picture: its plain base64 and the type a browser shows it as. */
export interface VttPicture {
  type: string;
  base64: string;
}
/** The grid: whole squares across and down, and the picture's pixels per square. */
export interface VttGrid {
  columns: number;
  rows: number;
  pixelsPerSquare: number;
}

export type VttRead =
  | {
      kind: 'map';
      picture: VttPicture;
      grid: VttGrid;
      /** Where the grid starts on the picture, in squares (`map_origin`), when not at its corner; walls and doors are read from it. */
      origin?: SquarePoint;
      walls: Wall[];
      doors: Door[];
      lights: MapLight[];
      /** Feet per square: the pack's, else 5 (DM1). */
      squareFeet: number;
      /** The line saying 5 ft was assumed, when the pack gave no size. */
      squareFeetNote?: string;
    }
  /** A file with a picture and no grid: used as today's map ("Use it as a picture", P-10). */
  | { kind: 'picture'; picture: VttPicture }
  | { kind: 'error'; words: string };

export interface VttReadOptions {
  /** The app's picture limit in bytes (the caller's `MAX_INPUT_BYTES`): a larger file is refused before it is read. */
  maxBytes: number;
  /** Feet per square from the pack's level entry (DM2), when it gives one. */
  squareFeet?: number;
}

/** A square's feet when the pack gives none (DM1), and the line that says so. */
export const DEFAULT_SQUARE_FEET = 5;
export const DEFAULT_SQUARE_FEET_NOTE = `The pack gives no square size, so each square counts as ${DEFAULT_SQUARE_FEET} ft.`;

const NOTHING_ADDED = 'Nothing was added.';
export const NOT_A_MAP_FILE = `That isn't a map file. Choose a .uvtt, .dd2vtt or .df2vtt file. ${NOTHING_ADDED}`;
export const NO_PICTURE = `That map file holds no picture. ${NOTHING_ADDED}`;
export const UNREADABLE_MAP_PICTURE = `Couldn't read the picture in that map file. ${NOTHING_ADDED}`;
export const tooLargeWords = (maxBytes: number) =>
  `That map file is too large. Choose one under ${Math.floor(maxBytes / (1024 * 1024))} MB. ${NOTHING_ADDED}`;
const partWords = (part: Part) => `The ${part} in that map file can't be read. ${NOTHING_ADDED}`;

type Part = 'grid' | 'walls' | 'doors' | 'lights';
/** Thrown inside the reader when a part is written wrongly; the whole file is then refused (nothing half-read). */
class PartError extends Error {
  constructor(readonly part: Part) {
    super(part);
  }
}

/** The opening base64 of each picture type a browser shows as it is (the buckets' four, `SHOWN_AS_IS`). */
const PICTURE_STARTS: [string, string][] = [
  ['iVBORw0KGgo', 'image/png'],
  ['/9j/', 'image/jpeg'],
  ['UklGR', 'image/webp'],
  ['R0lGOD', 'image/gif'],
];

/** Reads a VTT file's text. Never throws: an unusable file comes back as `{ kind: 'error', words }`. */
export function readVtt(text: string, options: VttReadOptions): VttRead {
  // The file's size in bytes is its text's length: the format is plain JSON with a base64 picture.
  if (text.length > options.maxBytes) return { kind: 'error', words: tooLargeWords(options.maxBytes) };
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { kind: 'error', words: NOT_A_MAP_FILE };
  }
  if (!isRecord(file)) return { kind: 'error', words: NOT_A_MAP_FILE };
  if (typeof file.image !== 'string' || file.image === '') return { kind: 'error', words: NO_PICTURE };
  const picture = readPicture(file.image);
  if (!picture) return { kind: 'error', words: UNREADABLE_MAP_PICTURE };
  try {
    const found = readGrid(file.resolution);
    if (!found) return { kind: 'picture', picture };
    const { grid, origin } = found;
    const at = (point: unknown, part: Part) => squarePoint(point, origin, part);
    const squareFeet = options.squareFeet ?? DEFAULT_SQUARE_FEET;
    return {
      kind: 'map',
      picture,
      grid,
      ...(origin.x !== 0 || origin.y !== 0 ? { origin } : {}),
      walls: [...readWalls(file.line_of_sight, at), ...readWalls(file.objects_line_of_sight, at)],
      doors: list(file.portals, 'doors').map((door) => readDoor(door, at)),
      lights: list(file.lights, 'lights').map((light) => readLight(light, at)),
      squareFeet,
      ...(options.squareFeet === undefined ? { squareFeetNote: DEFAULT_SQUARE_FEET_NOTE } : {}),
    };
  } catch (error) {
    if (error instanceof PartError) return { kind: 'error', words: partWords(error.part) };
    throw error;
  }
}

function readPicture(image: string): VttPicture | null {
  const base64 = image.replace(/^data:[^,]*;base64,/, '');
  const type = PICTURE_STARTS.find(([start]) => base64.startsWith(start))?.[1];
  return type && /^[A-Za-z0-9+/]+=*$/.test(base64) ? { type, base64 } : null;
}

/** The grid and its origin, or null for a file with none (no `resolution`, or a grid of no squares). */
function readGrid(resolution: unknown): { grid: VttGrid; origin: SquarePoint } | null {
  if (resolution === undefined || resolution === null) return null;
  if (!isRecord(resolution) || !isRecord(resolution.map_size)) throw new PartError('grid');
  const { x: columns, y: rows } = resolution.map_size;
  const pixelsPerSquare = resolution.pixels_per_grid;
  if (columns === 0 && rows === 0) return null;
  if (![columns, rows, pixelsPerSquare].every((n) => Number.isInteger(n) && (n as number) > 0)) throw new PartError('grid');
  const origin = resolution.map_origin === undefined ? { x: 0, y: 0 } : plainPoint(resolution.map_origin, 'grid');
  return { grid: { columns: columns as number, rows: rows as number, pixelsPerSquare: pixelsPerSquare as number }, origin };
}

type At = (point: unknown, part: Part) => SquarePoint;

/** Each line of points as its straight pieces. */
function readWalls(lines: unknown, at: At): Wall[] {
  return list(lines, 'walls').flatMap((line) => {
    if (!Array.isArray(line)) throw new PartError('walls');
    const points = line.map((point) => at(point, 'walls'));
    return points.slice(1).map((to, i) => ({ from: points[i]!, to }));
  });
}

function readDoor(door: unknown, at: At): Door {
  if (!isRecord(door) || !Array.isArray(door.bounds) || door.bounds.length !== 2) throw new PartError('doors');
  if (door.closed !== undefined && typeof door.closed !== 'boolean') throw new PartError('doors');
  return { at: at(door.position, 'doors'), from: at(door.bounds[0], 'doors'), to: at(door.bounds[1], 'doors'), closed: door.closed ?? true };
}

function readLight(light: unknown, at: At): MapLight {
  if (!isRecord(light) || !isNumber(light.range) || light.range < 0) throw new PartError('lights');
  return { at: at(light.position, 'lights'), reach: light.range };
}

/** A list the file may leave out (read as none); anything else written there is refused. */
function list(value: unknown, part: Part): unknown[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new PartError(part);
  return value;
}

function squarePoint(point: unknown, origin: SquarePoint, part: Part): SquarePoint {
  const { x, y } = plainPoint(point, part);
  return { x: x - origin.x, y: y - origin.y };
}

function plainPoint(point: unknown, part: Part): SquarePoint {
  if (!isRecord(point) || !isNumber(point.x) || !isNumber(point.y)) throw new PartError(part);
  return { x: point.x, y: point.y };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
