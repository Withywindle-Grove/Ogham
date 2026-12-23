import type { ChangeEvent } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { listWords } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import { loadPackEntries, type LibraryPack } from '../modules/library/library.ts';
import { isZip, readBundle, type PackBundle } from '../modules/library/packBundle.ts';
import { loadUsesWorld } from '../modules/library/keptEntries.ts';
import { comparePacks, type EntryKind, type ReadPack } from '../modules/library/packFile.ts';
import { KIND_WORDS } from '../modules/library/kindWords.ts';
import { groupImportNotes } from '../modules/library/expectedNotes.ts';
import { renamedUsers, updateNames } from '../modules/library/updateNames.ts';
import { changelogBetween } from '../modules/library/changelogBetween.ts';
import { loadMadePlaces } from '../modules/expedition/refreshPlaces.ts';
import { loadOtherGmCampaigns, updatePlaces } from '../modules/expedition/updatePlaces.ts';
import { readStoredMap, type PackMap } from '../modules/library/packMaps.ts';
import { readPackFile } from '../modules/library/packMarkdown.ts';
import { packRefId } from '../modules/library/packMeta.ts';
import { namedIds, replacedNotes } from '../modules/library/replacedNotes.ts';
import { addPackPicture, packPictureName, type PackPicture } from '../modules/library/packPictures.ts';
import type { SheetPicture } from '../modules/library/printedSheet.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { PhotoError, shrinkArt, shrinkMap, shrinkSheet } from './image.ts';
import { packKindLabel, type Preview } from './PackPreview.tsx';
import { registry } from './services.ts';

// Choosing a pack file, shared by the Rules library, Campaign → Setting rules and New campaign: read it,
// say what's wrong in plain words, and (for an update) compare it with what's in the library now.
//
// A pack may arrive with its pictures in one bundled file, a .zip (B14, p2p-27; mockup december/24, IM1 and IM1b,
// approved 2026-11-18 with fixes): the pack file inside it is read as any pack file is, and once the pack is saved
// each map's picture is kept with the pack (`savePackPictures`). A picture the bundle doesn't hold is named, and the
// pack still imports. A pack with no pictures imports as before.

/** The bundle a pack came in: the .zip's own name, and its pictures by the path the pack names them with. */
export interface ChosenBundle {
  name: string;
  picture: PackBundle['picture'];
}

/** A pack file as read: the pack, the picked file's own name, and the bundle it came in when it is a .zip. */
export type ChosenPack = { ok: true; pack: ReadPack; file: string; bundle?: ChosenBundle } | { ok: false; message: string };

/**
 * Reads the file picked in a file input, or null if none was picked. The input is cleared either way,
 * so picking the same file again (after fixing it) reads it again. A .zip is known by how it starts, not by its name.
 */
export async function readChosenPack(event: ChangeEvent<HTMLInputElement>): Promise<ChosenPack | null> {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isZip(bytes)) {
    const read = readPackFile(file.name, await file.text());
    return read.ok ? { ok: true, pack: read.pack, file: file.name } : { ok: false, message: read.message };
  }
  const bundle = await readBundle(bytes);
  if (!bundle.ok) return bundle;
  const read = readPackFile(bundle.bundle.fileName, bundle.bundle.text);
  return read.ok ? { ok: true, pack: read.pack, file: file.name, bundle: { name: file.name, picture: bundle.bundle.picture } } : { ok: false, message: read.message };
}

/**
 * The pack with the preview's notes on old ids (spec setting-format A-D12, ticket #364): each reference it makes to an
 * id a pack it names in `requires` or `prefers`, in the library, has since renamed. Only the notes change; the entries
 * stay as the file holds them. A named pack that can't be read adds no note: the import goes on as before.
 */
export async function withReplacedNotes(db: Db, library: readonly LibraryPack[], pack: ReadPack): Promise<ReadPack> {
  const ids = new Set(namedIds(pack.meta));
  const named = library.flatMap((p) => {
    const refId = packRefId(p.extraMeta, p.name);
    return refId !== null && ids.has(refId) ? [{ id: p.id, name: p.name, refId }] : [];
  });
  if (named.length === 0) return pack;
  const loaded = await Promise.all(named.map(async (p) => ({ ...p, entries: (await loadPackEntries(db, p.id)) ?? [] })));
  const notes = replacedNotes(pack, loaded);
  return notes.length === 0 ? pack : { ...pack, warnings: [...pack.warnings, ...notes] };
}

/**
 * What updating a library pack from this file will change, and who (frame 56-5, #318; frames 58-4 and 58-5, #384): the
 * characters in the campaigns using it whose stored ids meet a renamed or removed entry, who uses each rename, how many
 * campaigns it reaches, what it does to the places those campaigns made from it (the owner's own campaigns; the others
 * named), and the pack's changelog lines between the library's version and the file's. A message if the library or
 * those campaigns couldn't be read (offline, as every library change: nothing is previewed or saved).
 */
export async function updatePreview(db: Db, target: LibraryPack, pack: ReadPack): Promise<{ ok: true; preview: Preview } | { ok: false; message: string }> {
  const [before, world, made] = await Promise.all([loadPackEntries(db, target.id), loadUsesWorld(db, target.id), loadMadePlaces(db, target.id, target.ownerUserId)]);
  const others = world && (await loadOtherGmCampaigns(db, target.ownerUserId, world.campaigns));
  if (!before || !world || !made || !others) return { ok: false, message: "Couldn't load what's in your library now. Try again." };
  const diff = comparePacks(before, pack.entries);
  const changes = updateNames(before, diff, world, target.id, target.name);
  return {
    ok: true,
    preview: {
      mode: 'update',
      target,
      pack,
      diff,
      changes,
      campaigns: world.campaigns.length,
      renamedUsers: renamedUsers(before, diff, world, target.id),
      // The places as the Update itself reads them (`loadMadePlaces`): an entry kept, marked removed, counts as before.
      places: updatePlaces(made.places, made.before, pack.entries, others),
      changelog: changelogBetween(pack.meta.changelog, target.version, pack.meta.version),
    },
  };
}

/** A bundle's maps once the pack is saved: those whose picture is kept with the pack, and those still without one. */
export interface PackPictures {
  found: PackMap[];
  missing: PackMap[];
  /** The art its stat blocks and people name (PF6), by image id: kept with the pack, or not in the bundle (or unreadable).
   *  Nothing shows it yet (no mockup): the checker names a missing one. Absent before the bundle is read. */
  art?: { kept: string[]; missing: string[] };
  /** The pages of its printed sheet (PRS2 of spec print-sheets) that the bundle didn't bring; absent before it is read. */
  missingSheet?: SheetPicture[];
}

/** The pack in the library the pictures are kept with: its id and whose it is (only its owner may keep one). */
export type SavedPack = Pick<LibraryPack, 'id' | 'ownerUserId'>;

const PICTURE_TYPES: Record<string, string> = { png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

/** How each kind of picture is made smaller before it is kept. */
const SHRINK: Record<PackPicture['kind'], (file: Blob) => Promise<Blob>> = { map: shrinkMap, art: shrinkArt, sheet: shrinkSheet };

/**
 * Keeps one picture with the pack: made smaller as its kind is (a map as a place's map, mc-32), then stored (library.addPicture).
 * Gives back what went wrong in plain words, or null when it is kept.
 */
export async function savePicture(db: Db, user: CurrentUser, pack: SavedPack, picture: PackPicture, file: Blob, shrink: (file: Blob) => Promise<Blob> = SHRINK[picture.kind]): Promise<string | null> {
  let image: Blob;
  try {
    image = await shrink(file);
  } catch (problem) {
    return problem instanceof PhotoError ? problem.message : "Couldn't read that picture. Try a JPEG or PNG.";
  }
  const saved = await runCommand(registry, db, user, addPackPicture, { packId: pack.id, ownerUserId: pack.ownerUserId, picture: { kind: picture.kind, id: picture.id }, image });
  return saved.ok ? null : saved.message;
}

/**
 * Keeps the bundle's pictures with the saved pack, one for each map the pack names. A map whose picture the bundle
 * doesn't hold, or holds in a form that can't be read or saved, is `missing`: the pack is imported all the same.
 * `onPicture` hears after each picture how many are done, of how many (B11, FX2-15).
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
  const art = { kept: [] as string[], missing: [] as string[] };
  const pictures: PackPictures = { found: [], missing: [], art };
  const maps = pack.entries.filter((entry) => entry.kind === 'map').map(readStoredMap);
  for (const map of maps) {
    const kept = await saveFromBundle(db, user, saved, bundle, { ...map, kind: 'map' }, shrink);
    (kept ? pictures.found : pictures.missing).push(map);
    // The import's card reads it (B11; 72-H1): "Saving its maps: 3 of 5." after each picture, kept or not.
    onPicture?.(pictures.found.length + pictures.missing.length, maps.length);
  }
  // A creature's or a person's picture (PF6): the art an `imageId` names, kept as a map's is, made smaller to 1600 px.
  // The card's count stays the maps' (72-H1 names maps); art nothing names is never kept.
  for (const named of pack.art ?? []) {
    const kept = await saveFromBundle(db, user, saved, bundle, { ...named, kind: 'art' }, shrink);
    (kept ? art.kept : art.missing).push(named.id);
  }
  // The printed sheet's pages (PRS2), out of the card's count too.
  const missingSheet: SheetPicture[] = [];
  for (const page of pack.sheet ?? []) if (!(await saveFromBundle(db, user, saved, bundle, { ...page, kind: 'sheet' }, shrink))) missingSheet.push(page);
  return { ...pictures, missingSheet };
}

/** Keeps one picture the bundle holds at `file` with the pack, under its name; false when it isn't there or can't be kept. */
async function saveFromBundle(db: Db, user: CurrentUser, saved: SavedPack, bundle: ChosenBundle, picture: PackPicture & { file: string }, shrink?: (file: Blob) => Promise<Blob>): Promise<boolean> {
  const read = bundle.picture(picture.file);
  if (!read) return false;
  try {
    const type = PICTURE_TYPES[picture.file.split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg';
    return (await savePicture(db, user, saved, picture, new Blob([(await read()) as BlobPart], { type }), shrink)) === null;
  } catch {
    // The .zip couldn't give this picture: named as missing, and a map's can be added by hand.
    return false;
  }
}

/** The toast once a bundle is in with every picture found (IM1): "Saltwick Island imported, with 2 maps."; with no map, no count. */
export const importedWords = (name: string, maps: number, updated = false): string =>
  `${name} ${updated ? 'updated' : 'imported'}${maps === 0 ? '' : `, with ${maps === 1 ? '1 map' : `${maps} maps`}`}.`;

/** What a missing picture costs, in words (IM1b): "The Shingle Beach has no map until this picture is added." */
export function missingWords(map: PackMap, pack: Pick<ReadPack, 'entries'>): string {
  // A place named by an old id its `replaces` lists is named too (arch2-7; KG-8).
  const names = map.locationIds.flatMap((id) => entryByRef(pack.entries, 'location', id)?.name ?? []);
  if (names.length === 0) return `${map.title} has no picture until this one is added.`;
  // A map of many places names the first three: "A, B, C and 12 more".
  const shown = names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  const list = shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
  return `${list} ${names.length === 1 ? 'has' : 'have'} no map until this picture is added.`;
}

/**
 * Which missing map each picked file is for: by its file name, whatever the folder or the case. One file picked for
 * the one map missing is taken whatever its name.
 */
export function matchPicked<F extends { name: string }>(missing: readonly PackMap[], files: readonly F[]): { map: PackMap; file: F }[] {
  if (missing.length === 1 && files.length === 1) return [{ map: missing[0]!, file: files[0]! }];
  const base = (path: string) => path.replaceAll('\\', '/').split('/').pop()!.toLowerCase();
  return missing.flatMap((map) => {
    const file = files.find((picked) => base(picked.name) === base(map.file));
    return file ? [{ map, file }] : [];
  });
}

// A pack file imported without its pictures (fxl-9; spec fixes-loop, FX5; page 67, frames 67-9 and 67-12 E, approved
// 2026-12-05): a .pack.json names its maps' pictures and holds none; they travel in the pack's .zip. The import says so
// in the Imported panel (the Rules library) and under the pack's row (New campaign), and "Import the .zip…" brings the
// pictures to the pack already imported, without importing its words again (SB-3).

/** A picture a pack names and that is not kept with it: a map's, or a page of its printed sheet (PRS2). */
export type LeftPicture = PackPicture & { kind: 'map' | 'sheet' };

/**
 * The maps and the printed sheet's pages a pack names whose picture is not kept with it once the import ends (SB-1,
 * SB-2; a page since PRS2). A handout, an art picture or a crop is never here.
 * A fresh import keeps nothing yet (`kept` empty); an Update counts only those with no picture kept. A .zip brought its
 * own pictures, so it never leaves any behind here (a map missing from it is IM1b's; a page, `missingSheet`).
 */
export function picturesLeftBehind(pack: Pick<ReadPack, 'entries' | 'sheet'>, kept: ReadonlySet<string>, zip: boolean): LeftPicture[] {
  if (zip) return [];
  const named: LeftPicture[] = [...pack.entries.filter((entry) => entry.kind === 'map').map((entry) => ({ kind: 'map' as const, id: entry.packEntryId })), ...leftPages(pack.sheet)];
  return named.filter((picture) => !kept.has(packPictureName(picture)));
}

/** A printed sheet's pages as pictures left behind. */
export const leftPages = (pages: readonly SheetPicture[] = []): LeftPicture[] => pages.map(({ id }) => ({ kind: 'sheet', id }));

/** The notice's sentence: "4 pictures did not come with this file." */
export const leftBehindWords = (count: number): string => `${count === 1 ? '1 picture' : `${count} pictures`} did not come with this file.`;

/** Quiet under it: where the pictures are. */
export const LEFT_BEHIND_WHERE = "A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them.";

/**
 * A pack file picked where its .zip was asked for (fxl-11, ⚑ C-1 B; page 67, 67-17, 67-19 A): the button it was picked
 * under, said in words that name the pack whose .zip it wants.
 */
export const packFileNotZipWords = (packName: string): string => `That's a pack file, not a .zip. Pick ${packName}'s .zip here.`;

/**
 * "Import the .zip…" (SB-3): reads the picked file as a bundle of the pack already imported. A pack file (JSON or
 * Markdown, any pack's) gets its own words (fxl-11); any other file that is not a .zip, or a .zip that can't be read,
 * gives the built message for it (⚑ C-2); a .zip of another pack is refused. The same pack is told by its own id
 * (`meta.id`, the id another pack names it by in `requires`), so a .zip of another version of it is taken.
 */
export async function readPackZip(file: Blob & { name: string }, pack: Pick<ReadPack, 'meta'>): Promise<{ ok: true; bundle: ChosenBundle } | { ok: false; message: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isZip(bytes) && readPackFile(file.name, new TextDecoder().decode(bytes)).ok) return { ok: false, message: packFileNotZipWords(pack.meta.name) };
  const read = await readBundle(bytes);
  if (!read.ok) return read;
  const inside = readPackFile(read.bundle.fileName, read.bundle.text);
  if (!inside.ok) return { ok: false, message: inside.message };
  const same = packRefId(inside.pack.meta.extra, inside.pack.meta.name) === packRefId(pack.meta.extra, pack.meta.name);
  return same ? { ok: true, bundle: { name: file.name, picture: read.bundle.picture } } : { ok: false, message: `That .zip holds another pack. Pick ${pack.meta.name}'s .zip.` };
}

/** The pack with only these among its maps and its sheet's pages: the .zip brings the pictures left behind, never one already kept. */
export function onlyPictures(pack: ReadPack, left: readonly LeftPicture[]): ReadPack {
  const names = new Set(left.map(packPictureName));
  return {
    ...pack,
    entries: pack.entries.filter((entry) => entry.kind !== 'map' || names.has(entry.packEntryId)),
    ...(pack.sheet ? { sheet: pack.sheet.filter(({ id }) => names.has(packPictureName({ kind: 'sheet', id }))) } : {}),
  };
}

// The import's card (fx2-11, fx2-25; spec fixes-loop-2, FX2-15; page 72, frames 72-H1 to H3 and P7, approved
// 2026-12-07): what it says while the import runs, and what came in once it is done.

/** The step the import is on: the pack's own save, one step with no count (B11), then its maps, picture by picture. */
export type ImportStep = { kind: 'pack' } | { kind: 'maps'; done: number; of: number };

/** The card's line for the step: "Saving the pack." or "Saving its maps: 3 of 5." */
export const stepWords = (step: ImportStep): string => (step.kind === 'pack' ? 'Saving the pack.' : `Saving its maps: ${step.done} of ${step.of}.`);

/** The toast for a second import while one runs (72-H1): "One import at a time: The Sunken Mill is still saving its maps." */
export const oneAtATimeWords = (name: string, step: ImportStep): string =>
  `One import at a time: ${name} is still ${step.kind === 'maps' ? 'saving its maps' : 'being saved'}.`;

const KIND_LEADS: Record<string, string> = { Adventure: 'An adventure', Setting: 'Setting rules', Homebrew: 'Homebrew', Overlay: 'An overlay' };

/** What came in, one line by kind (B30; 72-H2): "An adventure: 14 places, 22 people, 9 tables and 5 maps." */
export function cameInLine(pack: Pick<ReadPack, 'meta' | 'counts'>): string {
  const lead = KIND_LEADS[packKindLabel(pack.meta)] ?? 'The pack';
  const parts = (Object.keys(KIND_WORDS) as EntryKind[]).filter((kind) => pack.counts[kind]).map((kind) => `${pack.counts[kind]} ${KIND_WORDS[kind][pack.counts[kind] === 1 ? 0 : 1]}`);
  return parts.length === 0 ? `${lead}, with nothing in it yet.` : `${lead}: ${listWords(parts)}.`;
}

/** The fold's head (72-H2): "3 things the pack didn't say clearly". */
export const unclearHead = (count: number): string => `${count === 1 ? '1 thing' : `${count} things`} the pack didn't say clearly`;

/** The fold's lines (72-H3): the importer's own notes, the expected ones left out (they are no fault; expectedNotes.ts). */
export const unclearNotes = (pack: Pick<ReadPack, 'warnings'>): string[] => groupImportNotes(pack.warnings).real;
