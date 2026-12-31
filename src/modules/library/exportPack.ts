// Export as a pack file (07; a homebrew's ⋯ since 2026-10-24, every pack's ⋯ in the Rules library since lr-3,
// 2026-11-02): a `tabletop-pack` file with the pack's details and its entries, part by part. Pure; the caller
// downloads it. No campaign state goes in it.
import type { Db } from '../../core/supabase.ts';
import { loadPackEntries } from './library.ts';
import { withoutArtWords } from './packArt.ts';
import { PACK_PARTS, type PackEntry, type PackKind } from './packFile.ts';
import { placesInNewWords } from './placeWords.ts';
import { sheetPictures, withoutSheetFiles } from './printedSheet.ts';
import { inOptionOrder, STORED_DOWNTIME, STORED_GROUPS, STORED_LISTS, STORED_PARTS, storedOptionOrder } from './storedLists.ts';

export interface ExportMeta {
  name: string;
  version: string;
  kind: PackKind;
  source?: string;
  notes?: string;
  /** What else the file said about itself (its id, description, requires, author…), written back as it was. */
  extra?: Record<string, unknown>;
  /**
   * The version the stored entries are written in (`packs.format_version`), which says how a place's `type` reads
   * (lb-18, `placeTypeOf`). Absent: 2, the version an export wrote before version 4.
   */
  formatVersion?: number;
}

/** The version an export writes a pack with no places in (as before place-words). */
const EXPORT_VERSION = 2;

/** "Marsh Homebrew" → "marsh-homebrew": a pack id from its name, for a pack that has none. */
export function idFromName(name: string, fallback = 'pack'): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback;
}

/**
 * An entry's data without what the importer added to it (a hook's `giver`, `order` and empty `pays`; a person's or a level's `order`; a
 * stat block's, a person's or a patron's `imageAlt` and `imageTitle`, which are the image's own, PF6; a place's `bookPictures`, #2046;
 * a printed sheet's page's `file`, PRS2).
 * A hook's giver the pack named in words (PF7, no `giverNpcId`) goes back as the pack wrote it: `{ name, role?, placeId? }`.
 */
function withoutImported(kind: string, data: Record<string, unknown>): Record<string, unknown> {
  const level = kind === 'location' && isLevel(data);
  if (kind === 'fieldTemplate') return withoutSheetFiles(data);
  const own = withoutArtWords(kind, data);
  if (kind !== 'adventureHook' && kind !== 'npc' && !level) return own;
  const rest = { ...own };
  if (kind === 'adventureHook') {
    const giver = rest.giver;
    delete rest.giver;
    // The importer keeps a hook with no `pays` as empty words: the file goes back without it, as the pack had it (#2418).
    if (rest.pays === '') delete rest.pays;
    const text = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : '');
    if (!rest.giverNpcId && typeof giver === 'object' && giver !== null) {
      const { name, role, placeId } = giver as Record<string, unknown>;
      if (text(name)) rest.giver = { name: text(name), ...(text(role) ? { role: text(role) } : {}), ...(text(placeId) ? { placeId: text(placeId) } : {}) };
    }
  }
  delete rest.order;
  return rest;
}

/** A person's or a level's place in the pack's list (the importer's `order`); none sorts last, so a file keeps the pack's order. */
const orderOf = (e: { data: Record<string, unknown> }): number => (typeof e.data.order === 'number' ? e.data.order : Number.MAX_SAFE_INTEGER);

/** A dungeon's level: a place with a `vtt` block (07, Adventure packs §2). */
const isLevel = (data: Record<string, unknown>): boolean => typeof data.vtt === 'object' && data.vtt !== null;

/**
 * The pack's places with its levels in their slots in the importer's `order` (lowest first, dmr-r1; #1417 item 6), the
 * same rule as the big map's `inLevelOrder`: a level with none comes after those with one, in the order given. Every
 * other place keeps its slot. So an exported file lists the levels in the pack's order, and importing it keeps it.
 */
function levelsInOrder<Entry extends { data: Record<string, unknown> }>(places: readonly Entry[]): Entry[] {
  const levels = places
    .filter((e) => isLevel(e.data))
    .map((e, read) => ({ e, read }))
    .sort((a, b) => orderOf(a.e) - orderOf(b.e) || a.read - b.read)
    .map(({ e }) => e);
  let next = 0;
  return places.map((e) => (isLevel(e.data) ? (levels[next++] ?? e) : e));
}

/** The file to download and its name: "<id>.pack.json". */
export function packFile(meta: ExportMeta, given: readonly Pick<PackEntry, 'kind' | 'packEntryId' | 'name' | 'data'>[]): { fileName: string; file: Record<string, unknown> } {
  const { formatVersion, entries } = placesInNewWords(given, meta.formatVersion ?? EXPORT_VERSION, EXPORT_VERSION);
  const optionOrder = storedOptionOrder(meta.extra);
  const parts: Record<string, Record<string, unknown>[]> = {};
  for (const [part, kind] of Object.entries(PACK_PARTS)) {
    // A GM reference panel and a map are named by their `title` and a route by its places (07), so none gets a `name` added.
    // A hook's `giver` and `order` are the importer's, never the file's: they aren't written back.
    const inPart = entries.filter((e) => e.kind === kind);
    // The optional rules go back in the order the file had them (#462).
    const ofKind = (kind === 'location' ? levelsInOrder(inPart) : inOptionOrder(inPart, optionOrder))
      .sort((a, b) => (kind === 'npc' ? orderOf(a) - orderOf(b) : 0))
      .map((e) => (kind === 'gmReferencePanel' || kind === 'route' || kind === 'map' ? { ...e.data, id: e.packEntryId } : { ...withoutImported(kind, e.data), id: e.packEntryId, name: e.name }));
    if (ofKind.length > 0) parts[part] = ofKind;
  }
  // The printed sheet's pages (PRS2) go back among the images, from the layout that prints on them.
  const pages = sheetPictures(entries).map(({ id, file }) => ({ id, type: 'sheet', file }));
  if (pages.length > 0) parts.images = [...(parts.images ?? []), ...pages];
  // The pack's parts, groups and downtime, stored in its extra meta under the app's own keys (storedLists.ts), go back to the
  // file's top level, as written; the meta keeps only what the file said about itself.
  const stored = meta.extra ?? {};
  const lists = { ...(stored[STORED_PARTS] !== undefined ? { parts: stored[STORED_PARTS] } : {}), ...(stored[STORED_GROUPS] !== undefined ? { groups: stored[STORED_GROUPS] } : {}), ...(stored[STORED_DOWNTIME] !== undefined ? { downtime: stored[STORED_DOWNTIME] } : {}) };
  const extra = Object.fromEntries(Object.entries(stored).filter(([key]) => !STORED_LISTS.includes(key)));
  const id = typeof extra.id === 'string' && extra.id.trim() ? extra.id.trim() : idFromName(meta.name, meta.kind === 'homebrew' ? 'homebrew' : 'pack');
  const fileMeta: Record<string, unknown> = { ...extra, name: meta.name, id, kind: meta.kind, version: meta.version || '1' };
  if (meta.source) fileMeta.source = meta.source;
  if (meta.notes) fileMeta.notes = meta.notes;
  return { fileName: `${id}.pack.json`, file: { format: 'tabletop-pack', formatVersion, meta: fileMeta, ...lists, ...parts } };
}

/** One of your library's packs as a file, hidden fields included (it's your own). Null if it couldn't be read. */
export async function loadPackFile(db: Db, packId: string): Promise<ReturnType<typeof packFile> | null> {
  const [pack, entries] = await Promise.all([
    db.from('packs').select('name, version, kind, format_version, source, notes, extra_meta').eq('id', packId).maybeSingle(),
    loadPackEntries(db, packId),
  ]);
  if (pack.error || !pack.data || !entries) return null;
  const { name, version, kind, format_version, source, notes, extra_meta } = pack.data;
  return packFile({ name, version, kind: kind as PackKind, source, notes, extra: (extra_meta ?? {}) as Record<string, unknown>, formatVersion: format_version }, entries);
}
