// The two pictures of a dungeon level (#2046; sfm-2, sfm-3; 07 Adventure packs §2, "Two pictures of one level"): the
// GM's, with the names of the rooms on it (`vtt.gmPicture`), and the players', blank (`vtt.playersPicture`). Each names
// one of the pack's maps and the part of that picture that the level's squares cover. This is the one place that says
// which picture each side gets. Players never get the GM's (hard rule 5): not when theirs is missing, not when it can't
// be read, and not when a pack names one picture for both. Pure; the pack checker reads with it too
// (scripts/pack-level-pictures.mjs). A place entry is the GM's, so the GM's device asks, also for the copy it makes for
// the players.
//
// `levelSources` turns that into where the app takes each side's picture from now (#2044, #1864).
import { packPicturePath } from '../../core/files.ts';

/** A rectangle on a picture, each side a percentage of the picture from 0 (left, top) to 100. */
export interface PictureGrid {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** One picture of a level: a map of the pack, and the rectangle on it that the level's `columns` and `rows` cover. */
export interface LevelPicture {
  image: string;
  grid: PictureGrid;
}

/** What one side sees under the squares: a picture of the pack, the map file's own, the app's drawing, or nothing. */
export type LevelGround = { from: 'picture'; picture: LevelPicture } | { from: 'file' } | { from: 'drawing' } | { from: 'nothing' };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const written = (value: unknown): boolean => value !== undefined && value !== null;

/** `[left, top, right, bottom]` in percentages, inside the picture and with a size; null when it isn't that. */
export function readPictureGrid(raw: unknown): PictureGrid | null {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((n) => typeof n === 'number' && n >= 0 && n <= 100)) return null;
  const [left, top, right, bottom] = raw as [number, number, number, number];
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

/** A level's picture as written; null with no image named or no rectangle that reads. */
export function readLevelPicture(raw: unknown): LevelPicture | null {
  if (!isObject(raw)) return null;
  const image = words(raw.image);
  const grid = readPictureGrid(raw.grid);
  return image && grid ? { image, grid } : null;
}

/**
 * What the GM and the players see under a level's squares, from its `vtt` block. `complete`: the pack's squares are
 * enough for the app to draw the level (`lackingToDraw`, levelSquares.ts). `file` keeps its meaning of today: the GM's
 * map of it, and for the players the darkened copy. A file that is blurry or doesn't fit is never kept on a level that
 * the app draws (`fileLeftOut`, levelFile.ts; crosshatch-maps CM6), so a file here is one to show.
 */
export function levelGrounds(vtt: unknown, complete: boolean): { gm: LevelGround; players: LevelGround } {
  const nothing: LevelGround = { from: 'nothing' };
  if (!isObject(vtt)) return { gm: nothing, players: nothing };
  const drawing: LevelGround = complete ? { from: 'drawing' } : nothing;
  const file: LevelGround | null = words(vtt.file) ? { from: 'file' } : null;
  const ground = (picture: LevelPicture | null): LevelGround | null => picture && { from: 'picture', picture };
  const labelled = readLevelPicture(vtt.gmPicture);
  const blank = readLevelPicture(vtt.playersPicture);
  const forPlayers = blank && blank.image !== (isObject(vtt.gmPicture) ? words(vtt.gmPicture.image) : '') ? blank : null;
  const gm = ground(labelled) ?? file ?? ground(blank) ?? drawing;
  // `draw: true` says that the level's picture gives a secret away, so no picture of it goes to the players.
  if (vtt.draw === true) return { gm: complete ? drawing : gm, players: drawing };
  // A GM's picture as written, also one that can't be read, says that the level has a labelled picture: the players get
  // the blank one or the drawing, and never the file's.
  return { gm, players: ground(forPlayers) ?? (written(vtt.gmPicture) ? drawing : (file ?? drawing)) };
}

/** Whether the GM's map of a level with complete squares is the app's drawing until a map file is kept: the pack names no
 *  picture that the GM would see in its place, or asks for the drawing. */
export const drawsForGm = (vtt: unknown): boolean => levelGrounds(isObject(vtt) ? { ...vtt, file: undefined } : vtt, true).gm.from === 'drawing';

/**
 * Where one side's picture of a level comes from: the pack's own picture (`path` in the pack's files, and the part of it
 * the squares cover; `labelled`: it is the one with the names of the rooms), the picture kept with the level's grid (its
 * map file's), the app's own drawing, or nowhere.
 */
export type LevelSource = { from: 'pack'; path: string; part: PictureGrid; labelled: boolean } | { from: 'kept' } | { from: 'drawing' } | { from: 'nothing' };

/** Both sides' pictures of a level. */
export interface LevelSources {
  gm: LevelSource;
  players: LevelSource;
}

/** A level whose pack names no picture: both sides have the one kept with its grid. */
export const KEPT_SOURCES: LevelSources = { gm: { from: 'kept' }, players: { from: 'kept' } };

/** Where both sides' pictures of a level come from. `kept`: the campaign holds a picture of the level itself. `complete`:
 *  the level has a grid made from the pack's squares, so the app draws it. A level that keeps its map file's grid is not
 *  drawn, whatever its pack says: that choice is #1866's. */
export function levelSources(packId: string, vtt: unknown, kept: boolean, complete = false): LevelSources {
  const block = isObject(vtt) ? vtt : {};
  // The picture kept stands for the file's, also where an Update of the pack no longer names the file.
  const { gm, players } = levelGrounds({ ...block, file: kept ? words(block.file) || 'kept' : undefined }, complete && !kept);
  const labelled = readLevelPicture(block.gmPicture)?.image;
  const source = (ground: LevelGround): LevelSource => {
    if (ground.from === 'picture') return { from: 'pack', path: packPicturePath(packId, ground.picture.image), part: ground.picture.grid, labelled: ground.picture.image === labelled };
    return { from: ground.from === 'file' ? 'kept' : ground.from };
  };
  return { gm: source(gm), players: source(players) };
}

/** A key that changes with the picture. */
export const sourceKey = (source: LevelSource): string => (source.from === 'pack' ? `${source.path}@${source.part.left},${source.part.top},${source.part.right},${source.part.bottom}` : source.from);
