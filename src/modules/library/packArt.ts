// A creature's, a person's or a patron's picture (PF6 of spec pack-format-for-the-scene, G-312; 07 §9, `imageId`; a
// patron's since #1738): a stat block's, a person's or a patron's `imageId` names one of the pack's `images` of `type: "art"` and `visibility: "revealable"`, with its `file`
// and `alt`. The import keeps that picture with the pack, as it keeps a map's (packImport.ts, savePackPictures: made
// smaller, art up to 1600 px, in `pack-files` at <pack id>/<image id>), and keeps the image's `alt` and `title` on the
// entry beside `imageId` (`imageAlt`, `imageTitle`), so the sheet needs no second entry. Art that nothing names is not
// kept. A person's `gm.portrait` stays unread (G-287). Showing the picture to players is the Scene build's.
//
// A place's book text may hold pictures too (#2046; 07 §2, "A picture in a place's text"): a block
// `{ "picture": "<image id>" }` names an image of type `art`, revealable, or a `crop`, which is the GM's alone. The
// import keeps those pictures the same way, and their id, type, alt and title on the place's entry (`bookPictures`).
// A crop is kept in the same folder as art, so it never gives a stat block or a person a picture (hard rule 5).
//
// Pure, shared by the app's importer (packFile.ts) and the pack checker (scripts/pack-pf6-pictures.mjs prints `notes`).
import { packPicturePath } from '../../core/files.ts';
import { ID } from './entryId.ts';
import type { PackEntry } from './packFile.ts';
import { BLOCK_MARKERS, isRuleTextBlocks, PICTURE_MARKER } from './ruleText.ts';
import { plainTrimmed } from './linkMarks.ts';

/** One picture a stat block, a person or a place's text names, as the import keeps it. */
export interface PackArt {
  /** The image's id: its name in `pack-files`, under the pack's id. */
  id: string;
  /** What it is: art the GM may show, or a crop, which stays the GM's. */
  type: (typeof BOOK_PICTURE_TYPES)[number];
  /** The file's path in the bundle, from the pack file's folder ("art/bog-lurker.webp"). */
  file: string;
  alt: string;
  /** Its title; empty when the pack gives none. */
  title: string;
}

/** The parts whose entries may name a picture, and the word for one of them. */
const NAMING_PARTS = { statBlocks: 'statBlock', npcs: 'npc', patrons: 'patron' } as const;
const NAMING_KINDS: readonly string[] = Object.values(NAMING_PARTS);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** The pack's images by id; the first of a repeated id. */
function imagesOf(file: Record<string, unknown>): Map<string, Record<string, unknown>> {
  const images = new Map<string, Record<string, unknown>>();
  for (const raw of listOf(file.images)) if (isObject(raw) && words(raw.id) && !images.has(words(raw.id))) images.set(words(raw.id), raw);
  return images;
}

/** Why an image the pack holds can't be kept as one of these types, in words that follow its name; empty when it can. */
function whyNotKept(image: Record<string, unknown>, types: readonly string[]): string {
  const type = words(image.type);
  if (!types.includes(type)) return `which is of type "${type || '(none)'}", not ${types.join(' or ')}`;
  // A crop is always the GM's (07 §9), whatever it writes; art is kept only where the players may see it.
  if (type === 'art' && words(image.visibility) !== 'revealable') return `which isn't revealable (visibility "${words(image.visibility) || '(none)'}"), so the players may never see it`;
  if (!words(image.file)) return 'which has no file';
  if (!words(image.alt)) return "which has no alt (words for someone who can't see the picture)";
  return ID.test(words(image.id)) ? '' : "which isn't a valid id (lowercase letters, digits and dashes)";
}

const asArt = (image: Record<string, unknown>): PackArt => ({ id: words(image.id), type: words(image.type) as PackArt['type'], file: words(image.file), alt: words(image.alt), title: words(image.title) });

/**
 * The pictures the pack's stat blocks, people and patrons name, each once, in the images' order; and what was off, one line each
 * in the checker's words (`statBlocks: "<id>": imageId …`). Only an image of type art, revealable, with a file and an
 * alt is kept. Never throws on odd input.
 */
export function readNamedArt(file: unknown): { art: PackArt[]; notes: string[] } {
  const notes: string[] = [];
  if (!isObject(file)) return { art: [], notes };
  const images = imagesOf(file);
  const kept = new Set<string>();
  for (const part of Object.keys(NAMING_PARTS)) {
    for (const raw of listOf(file[part])) {
      if (!isObject(raw) || raw.imageId === undefined || raw.imageId === null) continue;
      const where = `${part}: "${words(raw.id) || words(raw.name) || '(no id)'}"`;
      const id = words(raw.imageId);
      if (!id) {
        notes.push(`${where}: imageId should be the id of one of the pack's images; no picture is kept.`);
        continue;
      }
      const image = images.get(id);
      const problem = image ? whyNotKept(image, ['art']) : "which isn't one of this pack's images";
      if (problem) notes.push(`${where}: imageId names "${id}", ${problem}; no picture is kept.`);
      else kept.add(id);
    }
  }
  return { art: [...images.values()].filter((image) => kept.has(words(image.id))).map(asArt), notes };
}

/** The types of a picture in a place's text: art the GM may show, and a crop, which stays the GM's. */
const BOOK_PICTURE_TYPES = ['art', 'crop'] as const;

/** A picture a place's text names, as the import keeps it on the place's entry (`bookPictures`). */
export interface BookPicture {
  id: string;
  type: (typeof BOOK_PICTURE_TYPES)[number];
  alt: string;
  /** Empty when the pack gives none. */
  title: string;
}

export interface BookPicturesRead {
  /** Each picture once, in the images' order: what the import keeps with the pack. */
  art: PackArt[];
  /** Each place's pictures by the place's id, in the text's order, each once. */
  byPlace: ReadonlyMap<string, BookPicture[]>;
  /** A block that names an image the pack doesn't hold, one line each (`locations: "<id>": gm.text block 3: …`). */
  missing: string[];
  /** A block whose image can't be kept, one line each. */
  notes: string[];
}

/** The image a block of a place's text names (#2046); empty for any other block, and for one that holds words too. */
const pictureOfBlock = (block: unknown): string => (isObject(block) && !BLOCK_MARKERS.some((m) => m in block) ? words(block[PICTURE_MARKER]) : '');

/**
 * The picture a block of a place's text names, for the GM's card (#2043): as the import kept it on the entry
 * (`bookPictures`), or `kept: null` where the import kept none (the pack has lost it, or it can't be kept). Null for a
 * block that is no picture. An id that isn't in the pattern of one is not kept: its path stays in the pack's folder.
 */
export function bookPictureAt(place: Record<string, unknown>, block: unknown): { id: string; kept: BookPicture | null } | null {
  const id = pictureOfBlock(block);
  if (!id) return null;
  const kept = listOf(place.bookPictures).filter(isObject).find((p) => p.id === id);
  const type = BOOK_PICTURE_TYPES.find((one) => one === kept?.type);
  const alt = plainTrimmed(kept?.alt);
  return { id, kept: type && alt && ID.test(id) ? { id, type, alt, title: words(kept?.title) } : null };
}

/** The pictures the text of the pack's places holds, and what was off. Never throws on odd input. */
export function readBookPictures(file: unknown): BookPicturesRead {
  const byPlace = new Map<string, BookPicture[]>();
  const missing: string[] = [];
  const notes: string[] = [];
  if (!isObject(file)) return { art: [], byPlace, missing, notes };
  const images = imagesOf(file);
  for (const place of listOf(file.locations)) {
    const text = isObject(place) && isObject(place.gm) ? place.gm.text : null;
    if (!isObject(place) || !isRuleTextBlocks(text)) continue;
    const found = new Map<string, BookPicture>();
    text.blocks.forEach((block, i) => {
      const id = pictureOfBlock(block);
      if (!id) return;
      const where = `locations: "${words(place.id) || words(place.name) || '(no id)'}": gm.text block ${i + 1}: picture names "${id}"`;
      const image = images.get(id);
      if (!image) return void missing.push(`${where}, which isn't one of this pack's images.`);
      const problem = whyNotKept(image, BOOK_PICTURE_TYPES);
      if (problem) return void notes.push(`${where}, ${problem}; no picture is kept.`);
      found.set(id, { id, type: words(image.type) as BookPicture['type'], alt: words(image.alt), title: words(image.title) });
    });
    if (found.size > 0 && words(place.id)) byPlace.set(words(place.id), [...found.values()]);
  }
  const kept = new Set([...byPlace.values()].flatMap((pictures) => pictures.map((p) => p.id)));
  return { art: [...images.values()].filter((image) => kept.has(words(image.id))).map(asArt), byPlace, missing, notes };
}

/**
 * The arrival pictures the pack's settlements name (`settlement.arrival`, #2242): art the players may see, with a file and
 * an alt; and what was off, one line each. A map is never one: it would show the town's places.
 */
export function readArrivalArt(file: unknown): { art: PackArt[]; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(file)) return { art: [], problems };
  const images = imagesOf(file);
  const art = listOf(file.locations).flatMap((place) => {
    if (!isObject(place) || !isObject(place.settlement) || place.settlement.arrival === undefined) return [];
    const where = `locations: "${words(place.id) || words(place.name) || '(no id)'}": settlement.arrival`;
    const id = words(place.settlement.arrival);
    const image = images.get(id);
    const problem = !id ? "should be the id of one of the pack's images" : image ? whyNotKept(image, ['art']) : "which isn't one of this pack's images";
    if (!problem) return [asArt(image!)];
    problems.push(`${where} ${id ? `names "${id}", ` : ''}${problem}; no picture is kept.`);
    return [];
  });
  return { art, problems };
}

/** Every picture beside the maps that the import keeps with the pack, each once: named art, a place's text's, an arrival's. */
export function keptPictures(file: unknown): PackArt[] {
  return [...new Map([...readNamedArt(file).art, ...readBookPictures(file).art, ...readArrivalArt(file).art].map((a) => [a.id, a])).values()];
}

/** The keys the import adds to an entry for its pictures, by kind: never the file's own, and never written back. */
const ADDED_KEYS: Readonly<Record<string, readonly string[]>> = { statBlock: ['imageAlt', 'imageTitle'], npc: ['imageAlt', 'imageTitle'], patron: ['imageAlt', 'imageTitle'], location: ['bookPictures'] };

/** An entry's data without what the import adds for its pictures; the data as it is when it has none of it. */
export function withoutArtWords(kind: string, data: Record<string, unknown>): Record<string, unknown> {
  const added = ADDED_KEYS[kind] ?? [];
  return added.some((key) => key in data) ? Object.fromEntries(Object.entries(data).filter(([key]) => !added.includes(key))) : data;
}

/** The entries with each place's `bookPictures`, the import's alone: any the file wrote are dropped, as `withArtWords` does. */
export function withBookPictures(entries: PackEntry[], { byPlace }: Pick<BookPicturesRead, 'byPlace'>): PackEntry[] {
  return entries.map((entry) => {
    if (entry.kind !== 'location') return entry;
    const data = withoutArtWords(entry.kind, entry.data);
    const pictures = byPlace.get(entry.packEntryId);
    if (pictures) return { ...entry, data: { ...data, bookPictures: pictures } };
    return data === entry.data ? entry : { ...entry, data };
  });
}

/**
 * The entries with each named picture's `alt` and `title` kept beside the stat block's, person's or patron's `imageId`. The words
 * are the import's alone: any the file wrote are dropped, or `pictureOf` would give a path for a picture not kept as
 * art (a GM's map, which sits in the same folder of `pack-files`; hard rule 5).
 */
export function withArtWords(entries: PackEntry[], art: readonly PackArt[]): PackEntry[] {
  const byId = new Map(art.map((a) => [a.id, a]));
  return entries.map((entry) => {
    if (!NAMING_KINDS.includes(entry.kind)) return entry;
    const data = withoutArtWords(entry.kind, entry.data);
    const found = byId.get(words(data.imageId));
    if (found) return { ...entry, data: { ...data, imageAlt: found.alt, imageTitle: found.title } };
    return data === entry.data ? entry : { ...entry, data };
  });
}

/** A stat block's, a person's or a patron's picture: where it is kept, its alt and its title. */
export interface EntryPicture {
  /** In the bucket `pack-files`: <pack id>/<image id>. */
  path: string;
  alt: string;
  /** Empty when the image has none: the entry's name may be the GM's, so a reader that shows the picture chooses its words. */
  title: string;
}

/**
 * The picture of a stat block, a person or a patron in a pack (PF6's one reader): its path, alt and title, or null when the entry
 * names none the import kept (no `imageId`, or no `imageAlt` because the image was not art the players may see). An id that
 * isn't in the pattern of one (a slash) is none either: the path stays in the pack's folder, as the database checks it.
 */
export function pictureOf(entry: Pick<PackEntry, 'kind' | 'data'>, packId: string): EntryPicture | null {
  if (!NAMING_KINDS.includes(entry.kind) || !isObject(entry.data)) return null;
  const id = words(entry.data.imageId);
  const alt = plainTrimmed(entry.data.imageAlt);
  if (!ID.test(id) || !alt) return null;
  return { path: packPicturePath(packId, id), alt, title: words(entry.data.imageTitle) };
}
