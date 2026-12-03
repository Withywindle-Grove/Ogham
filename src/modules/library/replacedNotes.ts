// The import preview's note on an old id (spec setting-format A-D12, ticket #364; T-2 of sitting B): each reference of
// the pack being imported that names an id another pack has since renamed (its entry's `replaces`) is named, with the
// new id, so the GM knows the zine still finds the setting's entry. Walked with the one reference walk
// (packReferences.ts) and resolved with `resolveReplaced`, against the packs the file names in `requires` and
// `prefers` only. Read only: the pack's entries are never rewritten (⚑ A-1 ruled A). Pure.
import { packFile } from './exportPack.ts';
import { requiredIds } from './libraryList.ts';
import type { PackEntry, ReadPack } from './packFile.ts';
import { packReferences } from './packReferences.ts';
import { resolveReplaced } from './stack.ts';

/** A pack in the library the file may name: its name, the id other packs name it by, and its entries. */
export interface NamedPack {
  name: string;
  refId: string | null;
  entries: readonly PackEntry[];
}

/** The meta ids the file names in `requires` and `prefers`. */
export function namedIds(meta: ReadPack['meta']): string[] {
  return [...new Set([...requiredIds(meta.extra.requires), ...(meta.prefers ? [meta.prefers] : [])])];
}

/** "<where> names "<old>", which <pack> now calls "<new>"." for each reference resolved by an old id. */
export function replacedNotes(pack: Pick<ReadPack, 'meta' | 'entries'>, library: readonly NamedPack[]): string[] {
  const ids = new Set(namedIds(pack.meta));
  const named = library.filter((p) => p.refId !== null && ids.has(p.refId));
  if (named.length === 0) return [];
  const ownId = typeof pack.meta.extra.id === 'string' ? pack.meta.extra.id.trim() : '';
  const own = new Set(pack.entries.map((e) => `${e.kind}/${e.packEntryId}`));
  const { file } = packFile({ name: pack.meta.name, version: pack.meta.version, kind: pack.meta.kind, extra: pack.meta.extra }, pack.entries);
  const notes: string[] = [];
  for (const ref of packReferences(file)) {
    const toOwn = !ref.pack || ref.pack === ownId;
    if (toOwn && own.has(`${ref.kind}/${ref.id}`)) continue;
    const pool = named.filter((p) => toOwn || p.refId === ref.pack).flatMap((p) => p.entries.map((e) => ({ ...e, packName: p.name })));
    const found = resolveReplaced(pool, ref.kind, ref.id);
    if (found && found.packEntryId !== ref.id) notes.push(`${ref.at} names "${ref.id}", which ${found.packName} now calls "${found.packEntryId}".`);
  }
  return notes;
}
