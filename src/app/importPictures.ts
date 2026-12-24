import { runCommand, type CurrentUser } from '../core/commands.ts';
import { PACK_PICTURE_TOO_LARGE, typeRefusedWords, UNREADABLE_PICTURE } from '../core/files.ts';
import type { Db } from '../core/supabase.ts';
import type { LibraryPack } from '../modules/library/library.ts';
import type { ReadPack } from '../modules/library/packFile.ts';
import { readStoredMap, type PackMap } from '../modules/library/packMaps.ts';
import { addPackPicture, PICTURE_LOST, type PackPicture } from '../modules/library/packPictures.ts';
import { sheetPictures, type SheetPicture } from '../modules/library/printedSheet.ts';
import { MAX_INPUT_BYTES, PhotoError, shrinkArt, shrinkMap, shrinkSheet } from './image.ts';
import type { ChosenBundle } from './packImport.ts';
import { registry } from './services.ts';

// The pictures of a pack's .zip, kept with the pack once it is saved (B14, p2p-27): its maps, then the pictures its
// creatures and people name (PF6). Those that did not go in are named one by one with the reason (#2015; page 103,
// frame 103-1A, approved 2026-12-23): one lost on the way can be sent again from the bundle still held, any other needs
// a file. Shared by the Rules library and New campaign. The pages of its printed sheet (PRS2 of spec print-sheets) go in
// first, and are named last. One the .zip lacks is no row there: it is told apart, for the row that asks for the .zip again (101-11;
// packImport.ts `leftPages`). One the .zip holds that did not go in is named with the rest: that .zip can't be mended
// by adding the page.

/** Why a picture isn't in: lost on the way (another try may work), not in the .zip, not a readable picture, too large. */
export type WhyOut = 'lost' | 'absent' | 'unreadable' | 'tooLarge';

/** One picture of the pack that did not go in. */
export interface PictureOut {
  id: string;
  /** Its path in the bundle, as the pack gives it. */
  file: string;
  /** The map's title, the creature or person the picture is of, or which page of the printed sheet it is. */
  name: string;
  kind: 'map' | 'picture' | 'sheet';
  why: WhyOut;
}

/** A bundle's pictures once the pack is saved: the maps kept with it, and every picture that is not (maps first). */
export interface PackPictures {
  found: PackMap[];
  out: PictureOut[];
  /** The pages of its printed sheet that the .zip does not hold (101-11); absent when there is none. */
  missingSheet?: SheetPicture[];
}

/** The pack in the library the pictures are kept with: its id and whose it is (only its owner may keep one). */
export type SavedPack = Pick<LibraryPack, 'id' | 'ownerUserId'>;

/** A saved pack whose pictures are not all in, with what a second go needs: the pack as read, and the .zip it came in. */
export interface ImportedPack extends PackPictures {
  saved: SavedPack;
  pack: ReadPack;
  bundle: ChosenBundle | null;
}

const PICTURE_TYPES: Record<string, string> = { png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

type Named = Omit<PictureOut, 'why'>;

/**
 * The pack's maps, the pictures its creatures and people name, each by the first entry that names it, and the pages of
 * its printed sheet, each by its number in the whole pack: `onlyPictures` leaves the layouts that name them.
 */
function picturesOf(pack: ReadPack): { maps: PackMap[]; art: Named[]; pages: Named[] } {
  const maps = pack.entries.filter((entry) => entry.kind === 'map').map(readStoredMap);
  const art = (pack.art ?? []).map((picture): Named => {
    const of = pack.entries.find((entry) => entry.data.imageId === picture.id);
    return { id: picture.id, file: picture.file, name: of?.name || picture.title || picture.file, kind: 'picture' };
  });
  const order = sheetPictures(pack.entries).map(({ id }) => id);
  const pages = (pack.sheet ?? []).map(({ id, file }): Named => ({ id, file, name: `Page ${order.indexOf(id) + 1} of the printed sheet`, kind: 'sheet' }));
  return { maps, art, pages };
}

const namedMap = (map: PackMap): Named => ({ id: map.id, file: map.file, name: map.title, kind: 'map' });

/** Why one picture wasn't kept, and what to say when it was picked by hand. */
interface NotKept {
  why: WhyOut;
  message: string;
}

/** How each kind of picture is made smaller before it is kept. */
const SHRINK: Record<PackPicture['kind'], (file: Blob) => Promise<Blob>> = { map: shrinkMap, art: shrinkArt, sheet: shrinkSheet };

/** A picture's kind as the pack keeps it: "picture" is this list's word for art. */
const kept = ({ id, kind }: Pick<Named, 'id' | 'kind'>): PackPicture => ({ id, kind: kind === 'picture' ? 'art' : kind });

/** The same picture: a page may have a map's or an art picture's id. */
const same = (a: Pick<Named, 'id' | 'kind'>, b: Pick<Named, 'id' | 'kind'>): boolean => a.id === b.id && a.kind === b.kind;

/**
 * Keeps one picture with the pack: a map made smaller as a place's map is (mc-32), a creature's or a person's to
 * 1600 px (07 §9), a printed sheet's page to 3508 px, then stored (library.addPicture). Null once it is kept, else why not.
 */
async function savePicture(db: Db, user: CurrentUser, saved: SavedPack, picture: PackPicture, file: Blob, shrink = SHRINK[picture.kind]): Promise<NotKept | null> {
  let image: Blob;
  try {
    image = await shrink(file);
  } catch (problem) {
    return { why: file.size > MAX_INPUT_BYTES ? 'tooLarge' : 'unreadable', message: problem instanceof PhotoError ? problem.message : UNREADABLE_PICTURE };
  }
  const sent = await runCommand(registry, db, user, addPackPicture, { packId: saved.id, ownerUserId: saved.ownerUserId, picture: { kind: picture.kind, id: picture.id }, image });
  if (sent.ok) return null;
  const { message } = sent;
  return { why: message === PACK_PICTURE_TOO_LARGE ? 'tooLarge' : message === typeRefusedWords('saved') ? 'unreadable' : 'lost', message };
}

/** Keeps one picture the bundle holds with the pack: null once kept, else why not. One it doesn't hold is never sent. */
async function saveFromBundle(db: Db, user: CurrentUser, saved: SavedPack, bundle: ChosenBundle, picture: PackPicture & { file: string }, shrink?: (file: Blob) => Promise<Blob>): Promise<WhyOut | null> {
  const read = bundle.picture(picture.file);
  if (!read) return 'absent';
  const type = PICTURE_TYPES[picture.file.split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg';
  let file: Blob;
  try {
    file = new Blob([(await read()) as BlobPart], { type });
  } catch {
    return 'unreadable'; // the .zip couldn't give it
  }
  return (await savePicture(db, user, saved, picture, file, shrink))?.why ?? null;
}

/** After this many pictures in a row are lost, each with all its tries, the line is down: the rest aren't sent. */
const LOST_IN_A_ROW = 2;

/**
 * Keeps the bundle's pictures with the saved pack. The pack is imported all the same when some are `out`. One lost on
 * the way has been sent several times by then (`addPackPicture`); after LOST_IN_A_ROW of those the rest that the bundle
 * holds are lost without a send, so a dead line doesn't hold the import for a quarter of an hour.
 * `onPicture` hears after each map how many are done, of how many (B11, FX2-15): the card's count is the maps' (72-H1).
 */
export async function savePackPictures(
  db: Db,
  user: CurrentUser,
  saved: SavedPack,
  pack: ReadPack,
  bundle: ChosenBundle,
  shrink?: (file: Blob) => Promise<Blob>,
  onPicture?: (done: number, of: number) => void,
): Promise<PackPictures> {
  const { maps, art, pages } = picturesOf(pack);
  const found: PackMap[] = [];
  const out: PictureOut[] = [];
  const missingSheet: SheetPicture[] = [];
  let lost = 0;
  const keep = async (picture: Named): Promise<boolean> => {
    const why = lost >= LOST_IN_A_ROW && bundle.picture(picture.file) ? 'lost' : await saveFromBundle(db, user, saved, bundle, { ...kept(picture), file: picture.file }, shrink);
    if (why === 'lost') lost += 1;
    else if (why === null) lost = 0;
    if (why === 'absent' && picture.kind === 'sheet') missingSheet.push({ id: picture.id, file: picture.file });
    else if (why !== null) out.push({ ...picture, why });
    return why === null;
  };
  // The sheet's pages go first: until they are in, a print made during an Update has the new boxes on the old pages.
  for (const page of pages) await keep(page);
  const lateOut = out.splice(0);
  for (const [at, map] of maps.entries()) {
    if (await keep(namedMap(map))) found.push(map);
    onPicture?.(at + 1, maps.length);
  }
  for (const picture of art) await keep(picture);
  return { found, out: [...out, ...lateOut], ...(missingSheet.length > 0 ? { missingSheet } : {}) };
}

/**
 * The pack with only these pictures: the rest of its words as they are, its other maps, art and sheet's pages left out.
 * A page is one only when it says so (`kind`): a map or art may have the same id.
 */
export function onlyPictures(pack: ReadPack, pictures: readonly { id: string; kind?: string }[]): ReadPack {
  const ids = new Set(pictures.filter(({ kind }) => kind !== 'sheet').map(({ id }) => id));
  const pages = new Set(pictures.filter(({ kind }) => kind === 'sheet').map(({ id }) => id));
  return {
    ...pack,
    entries: pack.entries.filter((entry) => entry.kind !== 'map' || ids.has(entry.packEntryId)),
    art: (pack.art ?? []).filter(({ id }) => ids.has(id)),
    sheet: (pack.sheet ?? []).filter(({ id }) => pages.has(id)),
  };
}

/** "Try again" (103-1A): sends the lost pictures again from the bundle still held, and nothing already in. */
export async function tryLostAgain(db: Db, user: CurrentUser, now: ImportedPack): Promise<PackPictures> {
  const { found, out, saved, pack, bundle } = now;
  const lost = out.filter((picture) => picture.why === 'lost');
  if (!bundle || lost.length === 0) return { found, out };
  const again = await savePackPictures(db, user, saved, onlyPictures(pack, lost), bundle);
  return { found: [...found, ...again.found], out: out.flatMap((picture) => (picture.why === 'lost' ? again.out.filter((still) => same(still, picture)) : picture)) };
}

/**
 * "Add from a file" (103-1A; IM1b's "Add it"): the picked files become the pictures no second try can bring. `message`
 * says what went wrong with one, or that none of the files is one of them.
 */
export async function addPicked(db: Db, user: CurrentUser, now: ImportedPack, files: readonly File[]): Promise<PackPictures & { message: string | null }> {
  let { found, out } = now;
  const wanted = out.filter((picture) => picture.why !== 'lost');
  const picked = matchPicked(wanted, files);
  const shared = wanted.length > 1 ? files.find((file) => named(wanted, file).length > 1) : undefined;
  let message: string | null = shared ? sharedNameWords(shared.name) : null;
  if (picked.length === 0) return { found, out, message: message ?? `None of those is a missing picture. Pick ${wanted.map((picture) => picture.file).join(', ')}.` };
  const maps = picturesOf(now.pack).maps;
  for (const { picture, file } of picked) {
    const problem = await savePicture(db, user, now.saved, kept(picture), file);
    if (problem) {
      message = problem.message;
      continue;
    }
    out = out.filter((other) => !same(other, picture));
    if (picture.kind === 'map') found = [...found, ...maps.filter((map) => map.id === picture.id)];
  }
  return { found, out, message };
}

/**
 * Which picture each picked file is for: by its file name, whatever the folder or the case. One file picked for the
 * one picture wanted is taken whatever its name. A name that two wanted pictures share is nobody's: a picked file has no
 * folder, and a map taken for a page of the printed sheet would be shown to every player.
 */
export function matchPicked<P extends { file: string }, F extends { name: string }>(wanted: readonly P[], files: readonly F[]): { picture: P; file: F }[] {
  if (wanted.length === 1 && files.length === 1) return [{ picture: wanted[0]!, file: files[0]! }];
  return wanted.flatMap((picture) => {
    const file = files.find((one) => baseName(one.name) === baseName(picture.file));
    return file && named(wanted, file).length === 1 ? [{ picture, file }] : [];
  });
}

const baseName = (path: string): string => path.replaceAll('\\', '/').split('/').pop()!.toLowerCase();

/** The wanted pictures that a picked file's name fits. */
const named = <P extends { file: string }>(wanted: readonly P[], file: { name: string }): P[] => wanted.filter((picture) => baseName(picture.file) === baseName(file.name));

/** Said for a picked file whose name two missing pictures have. */
export const sharedNameWords = (name: string): string => `More than one missing picture is named ${name}. Give each its own name in the pack, then import its .zip again.`;

/** The toast once every picture is in (IM1): "Saltwick Island imported, with 2 maps." A pack with no map names none. */
export const importedWords = (name: string, maps: number, updated = false): string =>
  `${name} ${updated ? 'updated' : 'imported'}${maps === 0 ? '' : `, with ${maps === 1 ? '1 map' : `${maps} maps`}`}.`;

/**
 * A picture's row (103-1A): "The Shingle Beach: map", "Marsh heron: picture"; a name that says map already says it once,
 * as "Page 2 of the printed sheet" does.
 */
export const outTitle = (picture: Pick<PictureOut, 'name' | 'kind'>): string =>
  new RegExp(`\\b${picture.kind}\\b`, 'i').test(picture.name) ? picture.name : `${picture.name}: ${picture.kind}`;

/** Why it isn't in, under its name (103-1A): the file only where the GM must find it. */
export const outWords = ({ why, file }: Pick<PictureOut, 'why' | 'file'>): string =>
  why === 'lost' ? "Couldn't be saved." : `${{ absent: 'Not in the .zip', unreadable: "Couldn't be read", tooLarge: 'Too large' }[why]}: ${file}`;

/** The row under a pack on New campaign (103-2): "3 pictures did not go in." */
export const notInWords = (count: number): string => `${count === 1 ? '1 picture' : `${count} pictures`} did not go in.`;

/** Said when Try again didn't bring them all: one, or how many are still lost. */
export const stillLostWords = (count: number): string => (count === 1 ? PICTURE_LOST : `Couldn't save ${count} pictures. Check your connection and try again.`);
