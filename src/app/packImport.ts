import type { ChangeEvent } from 'react';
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
import { readPackFile } from '../modules/library/packMarkdown.ts';
import { packRefId } from '../modules/library/packMeta.ts';
import { readStoredMap } from '../modules/library/packMaps.ts';
import { packPictureName, type PackPicture, type PackPictureType } from '../modules/library/packPictures.ts';
import { namedIds, replacedNotes } from '../modules/library/replacedNotes.ts';
import type { SheetPicture } from '../modules/library/printedSheet.ts';
import { packKindLabel, type Preview } from './PackPreview.tsx';

// Choosing a pack file, shared by the Rules library, Campaign → Setting rules and New campaign: read it,
// say what's wrong in plain words, and (for an update) compare it with what's in the library now.
//
// A pack may arrive with its pictures in one bundled file, a .zip (B14, p2p-27; mockup december/24, IM1 and IM1b,
// approved 2026-11-18 with fixes): the pack file inside it is read as any pack file is, and once the pack is saved
// its pictures are kept with it (`savePackPictures`, importPictures.ts). A pack with no pictures imports as before.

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
  return file ? readPickedFile(file) : null;
}

/** Reads one picked file, for `readChosenPack` and for a run of several (UpdateAllSteps.tsx, #507). */
export async function readPickedFile(file: File): Promise<ChosenPack> {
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
 * own pictures, so it never leaves any behind here (a map missing from it is IM1b's; a page, `missingSheet`, 101-11).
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

/** The row after a .zip that lacks pages of the printed sheet (101-11): "1 page of the printed sheet is not in this .zip." */
export const missingPagesWords = (count: number): string => `${count === 1 ? '1 page' : `${count} pages`} of the printed sheet ${count === 1 ? 'is' : 'are'} not in this .zip.`;

/** Quiet under it: what waits for them, and what to do. */
export const missingPagesWhere = (count: number): string =>
  count === 1
    ? 'Characters can be printed when it is there. Add the page to the .zip, then import it again.'
    : 'Characters can be printed when they are there. Add the pages to the .zip, then import it again.';

/**
 * A pack file picked where its .zip was asked for (fxl-11, ⚑ C-1 B; page 67, 67-17, 67-19 A): the button it was picked
 * under, said in words that name the pack whose .zip it wants.
 */
export const packFileNotZipWords = (packName: string): string => `That's a pack file, not a .zip. Pick ${packName}'s .zip here.`;

/** What the pack says of each file it keeps, by the file's path: a map, a diagram (`crop`), art or a page of its printed sheet. */
function typesAt(pack: Pick<ReadPack, 'entries' | 'art' | 'sheet'>): Map<string, Set<PackPictureType>> {
  const types = new Map<string, Set<PackPictureType>>();
  const maps = pack.entries.filter((entry) => entry.kind === 'map').map((entry) => ({ file: readStoredMap(entry).file, type: 'map' as const }));
  const pages = (pack.sheet ?? []).map(({ file }) => ({ file, type: 'sheet' as const }));
  for (const { file, type } of [...maps, ...(pack.art ?? []), ...pages]) types.set(file, (types.get(file) ?? new Set()).add(type));
  return types;
}

/**
 * "Import the .zip…" (SB-3): reads the picked file as a bundle of the pack already imported. A pack file (JSON or
 * Markdown, any pack's) gets its own words (fxl-11); any other file that is not a .zip, or a .zip that can't be read,
 * gives the built message for it (⚑ C-2); a .zip of another pack is refused. The same pack is told by its own id
 * (`meta.id`, the id another pack names it by in `requires`), so a .zip of another version of it is taken. A file that
 * is not of the same type in both versions counts as not in the .zip (#2082; hard rule 5).
 */
export async function readPackZip(file: Blob & { name: string }, pack: Pick<ReadPack, 'meta' | 'entries' | 'art' | 'sheet'>): Promise<{ ok: true; bundle: ChosenBundle } | { ok: false; message: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isZip(bytes) && readPackFile(file.name, new TextDecoder().decode(bytes)).ok) return { ok: false, message: packFileNotZipWords(pack.meta.name) };
  const read = await readBundle(bytes);
  if (!read.ok) return read;
  const inside = readPackFile(read.bundle.fileName, read.bundle.text);
  if (!inside.ok) return { ok: false, message: inside.message };
  const same = packRefId(inside.pack.meta.extra, inside.pack.meta.name) === packRefId(pack.meta.extra, pack.meta.name);
  // A .zip of another version may hold another image at the same path: a map or a diagram never goes in as a picture or a page.
  const [wanted, held] = [typesAt(pack), typesAt(inside.pack)];
  const picture: ChosenBundle['picture'] = (path) => ([...(wanted.get(path) ?? [])].every((type) => held.get(path)?.has(type)) ? read.bundle.picture(path) : null);
  return same ? { ok: true, bundle: { name: file.name, picture } } : { ok: false, message: `That .zip holds another pack. Pick ${pack.meta.name}'s .zip.` };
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
