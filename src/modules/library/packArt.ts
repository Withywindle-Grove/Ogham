// A creature's or a person's picture (PF6 of spec pack-format-for-the-scene, G-312; 07 §9, `imageId`): a stat block's or
// a person's `imageId` names one of the pack's `images` of `type: "art"` and `visibility: "revealable"`, with its `file`
// and `alt`. The import keeps that picture with the pack, as it keeps a map's (packImport.ts, savePackPictures: made
// smaller, art up to 1600 px, in `pack-files` at <pack id>/<image id>), and keeps the image's `alt` and `title` on the
// entry beside `imageId` (`imageAlt`, `imageTitle`), so the sheet needs no second entry. Art that nothing names is not
// kept. A person's `gm.portrait` stays unread (G-287). Showing the picture to players is the Scene build's.
//
// Pure, shared by the app's importer (packFile.ts) and the pack checker (scripts/pack-pf6-pictures.mjs prints `notes`).
import { packPicturePath } from '../../core/files.ts';
import { ID } from './entryId.ts';
import type { PackEntry } from './packFile.ts';

/** One picture a stat block or a person names, as the import keeps it. */
export interface PackArt {
  /** The image's id: its name in `pack-files`, under the pack's id. */
  id: string;
  /** The file's path in the bundle, from the pack file's folder ("art/bog-lurker.webp"). */
  file: string;
  alt: string;
  /** Its title; empty when the pack gives none. */
  title: string;
}

/** The parts whose entries may name a picture, and the word for one of them. */
const NAMING_PARTS = { statBlocks: 'statBlock', npcs: 'npc' } as const;
const NAMING_KINDS: readonly string[] = Object.values(NAMING_PARTS);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * The pictures the pack's stat blocks and people name, each once, in the images' order; and what was off, one line each
 * in the checker's words (`statBlocks: "<id>": imageId …`). Only an image of type art, revealable, with a file and an
 * alt is kept. Never throws on odd input.
 */
export function readNamedArt(file: unknown): { art: PackArt[]; notes: string[] } {
  const notes: string[] = [];
  if (!isObject(file)) return { art: [], notes };
  const images = new Map<string, Record<string, unknown>>();
  for (const raw of listOf(file.images)) if (isObject(raw) && words(raw.id) && !images.has(words(raw.id))) images.set(words(raw.id), raw);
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
      const problem = !image
        ? "which isn't one of this pack's images"
        : words(image.type) !== 'art'
          ? `which is of type "${words(image.type) || '(none)'}", not art`
          : words(image.visibility) !== 'revealable'
            ? `which isn't revealable (visibility "${words(image.visibility) || '(none)'}"), so the players may never see it`
            : !words(image.file)
              ? 'which has no file'
              : !words(image.alt)
                ? "which has no alt (words for someone who can't see the picture)"
                : !ID.test(id)
                  ? "which isn't a valid id (lowercase letters, digits and dashes)"
                  : '';
      if (problem) notes.push(`${where}: imageId names "${id}", ${problem}; no picture is kept.`);
      else kept.add(id);
    }
  }
  const art = [...images.values()]
    .filter((image) => kept.has(words(image.id)))
    .map((image) => ({ id: words(image.id), file: words(image.file), alt: words(image.alt), title: words(image.title) }));
  return { art, notes };
}

/** A stat block's or a person's data without the words the import adds for its picture; another kind's data as it is. */
export function withoutArtWords(kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (!NAMING_KINDS.includes(kind) || !('imageAlt' in data || 'imageTitle' in data)) return data;
  return Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'imageAlt' && key !== 'imageTitle'));
}

/**
 * The entries with each named picture's `alt` and `title` kept beside the stat block's or person's `imageId`. The words
 * are the import's alone: any the file wrote are dropped, or `pictureOf` would give a path for a picture not kept as
 * art (a GM's map, which sits in the same folder of `pack-files`; hard rule 5).
 */
export function withArtWords(entries: PackEntry[], art: readonly PackArt[]): PackEntry[] {
  const byId = new Map(art.map((a) => [a.id, a]));
  return entries.map((entry) => {
    const data = withoutArtWords(entry.kind, entry.data);
    const found = NAMING_KINDS.includes(entry.kind) ? byId.get(words(data.imageId)) : undefined;
    if (found) return { ...entry, data: { ...data, imageAlt: found.alt, imageTitle: found.title } };
    return data === entry.data ? entry : { ...entry, data };
  });
}

/** A stat block's or a person's picture: where it is kept, its alt and its title. */
export interface EntryPicture {
  /** In the bucket `pack-files`: <pack id>/<image id>. */
  path: string;
  alt: string;
  /** Empty when the image has none: the entry's name may be the GM's, so a reader that shows the picture chooses its words. */
  title: string;
}

/**
 * The picture of a stat block or a person in a pack (PF6's one reader): its path, alt and title, or null when the entry
 * names none the import kept (no `imageId`, or no `imageAlt` because the image was not art the players may see). An id that
 * isn't in the pattern of one (a slash) is none either: the path stays in the pack's folder, as the database checks it.
 */
export function pictureOf(entry: Pick<PackEntry, 'kind' | 'data'>, packId: string): EntryPicture | null {
  if (!NAMING_KINDS.includes(entry.kind) || !isObject(entry.data)) return null;
  const id = words(entry.data.imageId);
  const alt = words(entry.data.imageAlt);
  if (!ID.test(id) || !alt) return null;
  return { path: packPicturePath(packId, id), alt, title: words(entry.data.imageTitle) };
}
