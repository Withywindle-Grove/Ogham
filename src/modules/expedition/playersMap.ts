// Reveal and the players' map (dungeon-maps DM6; sb-1; frames 82-2 P, 82-4 and 82-6 of december/82, redrawn and
// approved 17 Dec 2026; #959). What the screens read and work out, apart from how they are drawn:
//   * Reveal's choices (82-4): each room of the level by its number, the whole level (a found map), and each other
//     level with a grid; whether each is shown now (a live reveal of the same squares); the whole
//     level leaves out what only an unfound secret door leads to (#1785, pts-22; `levelReach.ts`);
//   * the squares the players' copy of a level's picture keeps clear (sb-1): every square a group explored, and every
//     square revealed; the rest is painted dark on the GM's device (`paintMask`) and the copy uploaded; a secret door
//     not found yet is painted over with the wall beside it, so a mark the picture prints there never shows (#1593);
//     on a level shown whole, what is left out is painted with the map's own rock, not dark (#1816, `rockCover.ts`);
//   * the players' levels (DM6): the levels they know that have a copy, named by the copy, and where their marker is.
// Every example is invented ("The Gull Tower").
import type { Db } from '../../core/supabase.ts';
import { dimRuns, type BigMapLevel, type BigMapLevels, type DimRun, type GridMoveRow } from './bigMap.ts';
import { loadLevelForPlayers, loadLevelsForPlayers, type PlayersLevel, type Square } from './dungeonMaps.ts';
import type { LevelRoom } from './levelMap.ts';
import { openSquares, REVEAL_MOST_SQUARES } from './levelReach.ts';
import type { MapKeyRow } from './mapKey.ts';
import { loadPlayersPlaceCards } from './placeKnowledge.ts';
import { paintRock, rockCover, smallPicture } from './rockCover.ts';
import { paintWalls, type PatchGrid } from './wallPatches.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const squareKey = (s: Square) => `${s[0]},${s[1]}`;
const squaresOf = (value: unknown): Square[] =>
  Array.isArray(value) ? value.filter((s): s is [number, number] => Array.isArray(s) && s.length === 2 && s.every((n) => typeof n === 'number')).map((s) => [s[0], s[1]] as const) : [];

/** The words of Reveal, the Players' view and the players' map. */
export const REVEAL_WORDS = {
  title: 'Reveal to the players',
  wholeLevel: (level: string) => `The whole ${level}`,
  wholeNote: 'a found map',
  otherNote: 'another level',
  shownNote: 'shown',
  /** A level shown before a secret door on it was found: Reveal shows the rest (#1785). */
  partNote: 'shown in part',
  room: (key: string, name: string | null) => (name ? `${key}. ${name}` : `Room ${key}`),
  reveal: (rooms: number, others: number) => (others === 0 && rooms > 1 ? `Reveal ${rooms} rooms` : others === 0 && rooms === 1 ? 'Reveal 1 room' : 'Reveal'),
  hide: 'Hide again',
  /** A tap on Reveal with nothing ticked that isn't shown yet. */
  nothingToReveal: 'Tick a room or a level that players don’t see yet.',
  /** A tap on Reveal for a level no open way is known into (#1785). */
  noWayIn: (level: string) => `No open way into ${level} is known. Reveal its rooms one by one, or put the party on it first.`,
  /** A tap on Reveal for a level with more open squares than one reveal may hold. */
  tooLarge: (level: string) => `${level} is too large to show at once. Reveal its rooms one by one.`,
  /** A tap on Hide again with nothing ticked that is shown. */
  nothingToHide: 'Tick something shown to hide it again.',
  /** The toasts (an effect out of view, `redraw-17-dec`), with Undo. */
  shown: (names: readonly string[]) => `Shown to the players: ${andList(names)}`,
  hidden: (names: readonly string[]) => `Hidden from the players again: ${andList(names)}`,
  /** The Players' view switch and its line in the foot (82-2 P; a colon for the frame's middle dot, dm-g-3). */
  playersView: 'Players’ view',
  playersViewLine: 'Players’ view: switch off to see the key and the S',
  /** Reveal's ⓘ (82-4; traps are off, dm-t-1, and a found secret door does not reach players yet, fix line 3). */
  about: 'A revealed room shows its walls and doors. Secret doors stay hidden, and a whole level leaves out the rooms that only a secret door leads to.',
  /** The players' map's foot: where the group is (82-6). */
  where: (who: string, place: string) => `${who}: ${place}`,
} as const;

/** "2", "2 and 3", "2, 3 and 4". */
export function andList(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Every square of a room's outline (its rectangles, ends not included), row by row. Pure. */
export function roomSquares(room: Pick<LevelRoom, 'squares'>): Square[] {
  const seen = new Set<string>();
  const out: Square[] = [];
  for (const r of room.squares)
    for (let y = r.y0; y < r.y1; y += 1)
      for (let x = r.x0; x < r.x1; x += 1) {
        const s: Square = [x, y];
        if (seen.has(squareKey(s))) continue;
        seen.add(squareKey(s));
        out.push(s);
      }
  return out;
}

/** A live reveal (map.reveal, not hidden or undone): the squares of a room, or those open of the whole level. */
export interface RevealRow {
  id: string;
  gridId: string;
  label: string | null;
  squares: Square[];
  /** The whole level, a found map (#1816): players are told nothing of the squares it leaves out. */
  whole?: boolean;
}

/** The campaign's live reveals (the GM's read), oldest first. Null when they couldn't be read. */
export async function loadLiveReveals(db: Db, campaignId: string): Promise<RevealRow[] | null> {
  const { data, error } = await db.from('grid_reveals').select('id, grid_id, label, squares, whole, hidden, undone, created_at').eq('campaign_id', campaignId).eq('hidden', false).eq('undone', false).order('created_at');
  if (error) return null;
  return (data ?? []).filter(isRecord).map((r) => ({
    id: String(r.id),
    gridId: String(r.grid_id),
    label: typeof r.label === 'string' && r.label ? r.label : null,
    squares: squaresOf(r.squares),
    whole: r.whole === true,
  }));
}

const sameSquares = (a: readonly Square[], b: readonly Square[]) => {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(squareKey));
  return b.every((s) => keys.has(squareKey(s)));
};

/** One row of Reveal's list (82-4). */
export interface RevealChoice {
  /** The row's own key in the list. */
  id: string;
  kind: 'room' | 'level';
  /** The row's words, and what the toast names it by (the room's number, or the level's name). */
  label: string;
  short: string;
  note: string | null;
  gridId: string;
  /** The squares a reveal of it sends. */
  squares: Square[];
  /** The live reveals that show it now, each hidden by Hide again; none while players don't see it. */
  shown: RevealRow[];
  /** A reveal would show something its live reveals don't (always, while none does). */
  more: boolean;
  /** Why it can't be revealed as a whole, said in place of revealing it; null when it can. */
  why: string | null;
}

/**
 * Reveal's rows for the level shown (82-4): its rooms by number (the key's names), the whole level, then each other
 * level with a grid (another level). A room is shown while a live reveal of the same squares is. A whole level sends
 * the squares `openSquares` gives (#1785); every live reveal of its grid that is no room's outline is the level's, so
 * one made before a secret door was found still says shown (in part) and is still hidden by Hide again. So does one
 * made before the whole level was a found map (#1816): showing it again tells players nothing of what it leaves out.
 * Pure.
 */
export function revealChoices(
  dungeon: Pick<BigMapLevels, 'levels' | 'links'>,
  index: number,
  reveals: readonly RevealRow[],
  moves: readonly GridMoveRow[],
  keyOf: (entryId: string) => readonly MapKeyRow[],
): RevealChoice[] {
  const { levels } = dungeon;
  const level = levels[index];
  if (!level?.grid) return [];
  const gridId = level.grid.id;
  const names = new Map(keyOf(level.entryId).map((r) => [r.number, r.name]));
  const here = reveals.filter((r) => r.gridId === gridId);
  const rooms: RevealChoice[] = level.rooms.map((room) => {
    const squares = roomSquares(room);
    const shown = here.filter((r) => !r.whole && sameSquares(r.squares, squares));
    return {
      id: `room:${room.key}`,
      kind: 'room',
      label: REVEAL_WORDS.room(room.key, names.get(room.key) ?? null),
      short: room.key,
      note: null,
      gridId,
      squares,
      shown,
      more: shown.length === 0,
      why: null,
    };
  });
  const whole = (l: BigMapLevel, note: string): RevealChoice => {
    const squares = openSquares(dungeon, levels.indexOf(l), moves);
    const outlines = l.rooms.map(roomSquares);
    const shown = reveals.filter((r) => r.gridId === l.grid!.id && (r.whole || sameSquares(r.squares, squares) || !outlines.some((o) => sameSquares(r.squares, o))));
    const seen = new Set(shown.flatMap((r) => r.squares).map(squareKey));
    return {
      id: `level:${l.grid!.id}`,
      kind: 'level',
      label: l === level ? REVEAL_WORDS.wholeLevel(l.name) : l.name,
      short: l.name,
      note,
      gridId: l.grid!.id,
      squares,
      shown,
      more: !shown.some((r) => r.whole) || squares.some((s) => !seen.has(squareKey(s))),
      why: squares.length === 0 ? REVEAL_WORDS.noWayIn(l.name) : squares.length > REVEAL_MOST_SQUARES ? REVEAL_WORDS.tooLarge(l.name) : null,
    };
  };
  const others = levels.filter((l) => l !== level && l.grid).map((l) => whole(l, REVEAL_WORDS.otherNote));
  return [...rooms, whole(level, REVEAL_WORDS.wholeNote), ...others];
}

// The players' copy of a level's picture (sb-1) ------------------------------------------------------------------------

/**
 * The squares a group's players' copy keeps clear (HO-2: one copy a group): that group's explored squares and every
 * revealed one (a reveal is every player's). With no group, every group's explored squares (the GM's own view of what any
 * player sees). Pure.
 */
export function copyCleared(moves: readonly GridMoveRow[], reveals: readonly RevealRow[], gridId: string, group?: number): Square[] {
  const seen = new Map<string, Square>();
  for (const m of moves) if (!m.undone && m.grid_id === gridId && (group === undefined || m.group_number === group)) for (const s of m.explored) seen.set(squareKey(s), s);
  for (const r of reveals) if (r.gridId === gridId) for (const s of r.squares) seen.set(squareKey(s), s);
  return [...seen.values()];
}

/**
 * The squares of a level's rooms while it is shown whole (#1816), which its players' copy never takes for rock; null
 * while it isn't: what players don't see is then dark. Pure.
 */
export function wholeRooms(reveals: readonly RevealRow[], gridId: string, rooms: readonly Pick<LevelRoom, 'squares'>[]): Square[] | null {
  return reveals.some((r) => r.gridId === gridId && r.whole) ? rooms.flatMap(roomSquares) : null;
}

/**
 * The groups a level's players' copies are made for (HO-2): each group with a live move on it (its marker or its
 * explored squares), and every group of the campaign while anything of the level is revealed (a reveal is every
 * player's, so each group's level buttons show it). In number order. Pure.
 */
export function copyGroups(moves: readonly GridMoveRow[], reveals: readonly RevealRow[], gridId: string, groups: readonly number[]): number[] {
  const out = new Set<number>();
  for (const m of moves) if (!m.undone && m.grid_id === gridId) out.add(m.group_number);
  if (reveals.some((r) => r.gridId === gridId)) for (const g of groups) out.add(g);
  return [...out].sort((a, b) => a - b);
}

/** A group's players' copy of a level, as the GM reads it (public.level_grid_views, HO-2; none: taken off). */
export interface GroupViewRow {
  gridId: string;
  group: number;
  assetId: string | null;
}

/** The campaign's live group copies (the GM's read). Null when they couldn't be read. */
export async function loadGroupViews(db: Db, campaignId: string): Promise<GroupViewRow[] | null> {
  const { data, error } = await db.from('level_grid_views').select('grid_id, group_number, asset_id').eq('campaign_id', campaignId).eq('undone', false);
  if (error) return null;
  return (data ?? []).map((r) => ({ gridId: String(r.grid_id), group: Number(r.group_number), assetId: typeof r.asset_id === 'string' ? r.asset_id : null }));
}

/** Whether players know a level at all (a group explored on it, or something is revealed): only then is a copy made. Pure. */
export const copyWanted = (cleared: readonly Square[]) => cleared.length > 0;

/** Whether `now` clears less than `before` did: a square players saw is dark again (sent at once; finding 1). Pure. */
export function copyShrank(before: readonly Square[], now: readonly Square[]): boolean {
  const keep = new Set(now.map(squareKey));
  return before.some((s) => !keep.has(squareKey(s)));
}

/**
 * The copy's key: the same squares clear, the same secret doors not found and the level shown whole or not give the
 * same key, so a copy is sent only when it changes. Pure.
 */
export function copyKey(cleared: readonly Square[], width: number, height: number, unfound: ReadonlySet<number>, whole = false): string {
  const doors = unfound.size > 0 ? `:doors ${[...unfound].sort((a, b) => a - b).join(';')}` : '';
  return `${width}x${height}:${cleared.map(squareKey).sort().join(';')}${doors}${whole ? ':whole' : ''}`;
}

/** Whether a secret door that was found is not found any more: sent at once, as a square taken back is. Pure. */
export const doorsTakenBack = (before: ReadonlySet<number>, now: ReadonlySet<number>): boolean => [...now].some((door) => !before.has(door));

/** The part of a canvas the mask paints on. */
export interface MaskPainter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
}

/**
 * A square's size in the copy's picture, each way (review of PR 972, finding 4a): the grid keeps a whole number of
 * pixels a square, rounded when the picture was made smaller, so across a wide map the rounding adds up. When the
 * picture spans the grid's squares (to the nearest square) a square is the picture's size over the squares; a picture
 * wider than its grid keeps the grid's own size. Pure.
 */
export function copyScale(image: { width: number; height: number }, grid: { width: number; height: number; pixels: number }): { x: number; y: number } {
  const along = (size: number, squares: number) => (Math.round(size / grid.pixels) === squares ? size / squares : grid.pixels);
  return { x: along(image.width, grid.width), y: along(image.height, grid.height) };
}

/**
 * Paints every dark run over the picture in the fog's colour, at `scale` pixels a square (a number for both ways),
 * each run rounded outward to whole pixels: a pixel a dark square touches is dark. Pure but for the painter.
 */
export function paintMask(painter: MaskPainter, runs: readonly DimRun[], scale: number | { x: number; y: number }, fill: string): void {
  const { x: sx, y: sy } = typeof scale === 'number' ? { x: scale, y: scale } : scale;
  painter.fillStyle = fill;
  for (const r of runs) {
    const x0 = Math.floor(r.x * sx);
    const y0 = Math.floor(r.y * sy);
    painter.fillRect(x0, y0, Math.ceil((r.x + r.length) * sx) - x0, Math.ceil((r.y + 1) * sy) - y0);
  }
}

/**
 * The players' copy (sb-1): the level's picture with every secret door in `unfound` (indexes of the grid's doors) painted over with wall (#1593) and
 * every square neither explored nor revealed painted dark, as a PNG. With `rooms` (the level shown whole, `wholeRooms`)
 * those squares are painted with the map's own rock (#1816), and dark only where the map has no open rock. Made on the GM's device (a canvas); null when the picture can't be read or painted.
 */
export async function makePlayersCopy(picture: Blob, grid: PatchGrid & { pixels: number }, cleared: readonly Square[], fill: string, unfound: ReadonlySet<number>, rooms: readonly Square[] | null = null): Promise<Blob | null> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null;
  try {
    const image = await createImageBitmap(picture);
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0);
    const scale = copyScale(image, grid);
    paintWalls(context, image, grid.doors.filter((_, i) => unfound.has(i)), scale, grid);
    // Past the grid's last square (a picture wider than its grid) is dark too: nothing there was explored.
    const gridWidth = Math.floor(grid.width * scale.x);
    const gridHeight = Math.floor(grid.height * scale.y);
    context.fillStyle = fill;
    if (image.width > gridWidth) context.fillRect(gridWidth, 0, image.width - gridWidth, image.height);
    if (image.height > gridHeight) context.fillRect(0, gridHeight, image.width, image.height - gridHeight);
    const small = rooms && smallPicture(image, scale, grid);
    const rock = rooms && small ? rockCover(grid, cleared, rooms, small) : null;
    if (rock) paintRock(context, image, rock, scale);
    else paintMask(context, dimRuns(grid.width, grid.height, cleared), scale, fill);
    image.close?.();
    return await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  } catch {
    return null;
  }
}

/** A level players know by no name of theirs: "Level 1", "Level 2", in the order the levels were added. */
export const levelWords = (index: number) => `Level ${index + 1}`;

/** The players' copy's asset name: neutral, as every member can read it (review of PR 972, finding 3). */
export const COPY_ASSET_NAME = 'The players’ map';

// The players' levels (DM6) --------------------------------------------------------------------------------------------

/** A level a player sees: its read (players' squares, doors, markers), named as players know its place. */
export interface PlayersLevelShown {
  name: string;
  /** Its `viewAssetId` is null while the copy is held back (HO-1): the map frame waits. */
  level: PlayersLevel;
}

/** The players' dungeon for one of their groups: the levels they know with a copy, and the one its marker is on. */
export interface PlayersDungeon {
  levels: PlayersLevelShown[];
  at: number;
}

/**
 * The levels a player knows that have a copy, each read as players see it, and for each of the reader's groups with
 * a marker on one, its dungeon (the level buttons, DM6, in the order the levels were added: players read no pack).
 * Null when it couldn't be read. With `group` the GM reads as that group (Players' view).
 */
export async function loadPlayersDungeons(db: Db, campaignId: string, group?: number): Promise<Map<number, PlayersDungeon> | null> {
  return (await readPlayersDungeons(db, campaignId, group))?.dungeons ?? null;
}

/**
 * `loadPlayersDungeons`, and whether the reader knows any level at all (`knows`, with a copy or not): while they know
 * none, a change of the campaign can't change what their Scene draws unless their groups' places change (fix-959-db-red).
 */
export async function readPlayersDungeons(db: Db, campaignId: string, group?: number): Promise<{ dungeons: Map<number, PlayersDungeon>; knows: boolean } | null> {
  const known = await loadLevelsForPlayers(db, campaignId, group);
  if (!known) return null;
  const knows = known.length > 0;
  const reads = (await Promise.all(known.map((k) => loadLevelForPlayers(db, k.gridId, group)))).filter((r): r is PlayersLevel => !!r);
  // Each group with a marker reads its own copy of each level (HO-2): a level stays in its list while that group has a
  // copy, shown or held back after a take-back (HO-1: its card keeps its frame, the copy waiting).
  const copyFor = (level: PlayersLevel, g: number) => level.views.find((v) => v.group === g && (v.viewAssetId !== null || v.held));
  const marked = [...new Set(reads.flatMap((r) => r.markers.map((m) => m.group)))];
  const lists = new Map<number, PlayersLevel[]>();
  for (const g of marked) {
    const own = reads.flatMap((r) => {
      const v = copyFor(r, g);
      return v ? [{ ...r, viewAssetId: v.viewAssetId, held: v.held }] : [];
    });
    if (own.some((r) => r.markers.some((m) => m.group === g))) lists.set(g, own);
  }
  if (lists.size === 0) return { dungeons: new Map(), knows };
  // A level is named as players know its place (hard rule 5; review of PR 972, finding 3): the name their own read of
  // the place gives (the place they're at, or one they know), else "Level N". Never the pack's name or the copy's.
  const cards = await loadPlayersPlaceCards(db, campaignId);
  if (!cards) return null;
  const nameOf = new Map<string, string>();
  for (const card of cards.values()) {
    for (const known of card.known) if (known.name) nameOf.set(known.placeId, known.name);
    if (card.here.name) nameOf.set(card.here.placeId, card.here.name);
  }
  const out = new Map<number, PlayersDungeon>();
  for (const [g, own] of lists) {
    const levels = own.map((level, i) => ({ name: nameOf.get(level.placeId) || levelWords(i), level }));
    out.set(g, { levels, at: levels.findIndex((l) => l.level.markers.some((m) => m.group === g)) });
  }
  return { dungeons: out, knows };
}

/** A level's read as a key: a new key when what players see of it changes (the copy is fetched again); a found map sends
 *  no squares, so the time they last saw new ground is in it (#1816). Pure. */
export const playersReadKey = (level: PlayersLevel) => `${level.viewAssetId ?? ''}|${level.found ? 'found' : ''}|${level.fresh ?? ''}|${level.squares.map(squareKey).sort().join(';')}`;
