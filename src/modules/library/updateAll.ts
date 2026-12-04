// Update all from several files (spec supplement-import, B4, ticket #319; I2, p58-1, p58-3). The library owner picks
// several pack files; this file says the order they run in, which library pack each updates, and what can't run and
// why, then runs them. Data and logic only: the screen (the order step, each preview in turn, the one toast) waits for
// page 58's approval (B-3 A).
//
// The order comes from each pack's `meta.requires`, never from file names (story 19). A need is met by another file of
// the run (which then goes first) or by the library; a pack's old ids (`meta.replaces`) answer for it (07, Update's
// table). Packs that need nothing of each other run setting, adventure, homebrew, then by name, so the files' order
// never decides. A cycle, a missing need, an unreadable file, a file with no `meta.id`, two files of one pack and a
// file two library packs answer to are each named and skipped; a pack that needs a skipped one is skipped too. The rest run.
//
// The run saves each pack by the same command as a single Update (or Import, for a pack not in the library), in
// order, and stops at the first failure with what was done (what is saved stays: each save is whole on its own).
import { runCommand, type CommandRegistry, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { importPack, updatePack, type LibraryPack } from './library.ts';
import { requiredIds } from './libraryList.ts';
import type { PackKind, ReadPack } from './packFile.ts';
import { writtenMetaId } from './packMeta.ts';

/** One picked file as it was read: its pack, or the reader's reason it couldn't be read (a ChosenPack fits). */
export interface ReadFile {
  file: string;
  read: { ok: true; pack: ReadPack } | { ok: false; message: string };
}

/** The library pack a file updates, as loadLibrary gives it; only these fields are read. */
export type LibraryTarget = Pick<LibraryPack, 'id' | 'name' | 'extraMeta'>;

/** A file that will run: its pack, and the library pack it updates, or null when it is new (an Import). */
export interface PlannedPack<T = LibraryTarget> {
  file: string;
  pack: ReadPack;
  target: T | null;
}

/** A file that won't run, and why, in words for the library owner. `name` is the pack's, null when it couldn't be read. */
export interface SkippedFile {
  file: string;
  name: string | null;
  reason: string;
}

export interface UpdateAllPlan<T = LibraryTarget> {
  /** In the order they run. */
  run: PlannedPack<T>[];
  skipped: SkippedFile[];
}

const KIND_ORDER: Record<PackKind, number> = { setting: 0, adventure: 1, homebrew: 2 };

/** A pack's old ids, `meta.replaces` (kept in its extra meta). */
function oldIds(extra: unknown): string[] {
  const list = extra && typeof extra === 'object' && !Array.isArray(extra) ? (extra as { replaces?: unknown }).replaces : undefined;
  return Array.isArray(list) ? list.flatMap((id) => (typeof id === 'string' && id.trim() ? [id.trim()] : [])) : [];
}

/** Every id a pack answers to: its `meta.id` and its old ids. */
const answersTo = (extra: unknown): string[] => [...(writtenMetaId(extra) ? [writtenMetaId(extra)!] : []), ...oldIds(extra)];

/** "A", "A and B", "A, B and C". */
const listed = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** The order the picked files run in, the library pack each updates, and what is skipped and why. Pure. */
export function planUpdateAll<T extends LibraryTarget>(files: readonly ReadFile[], library: readonly T[]): UpdateAllPlan<T> {
  const skipped = new Map<number, string>();
  const read = files.flatMap((f, at) => (f.read.ok ? [{ at, file: f.file, pack: f.read.pack }] : []));
  const nameOf = (at: number) => files[at]!.read.ok ? (files[at]!.read as { pack: ReadPack }).pack.meta.name : null;

  // A file with no `meta.id` can't say which pack it is: it is skipped, never imported as new nor matched by name (#464).
  for (const r of read) if (!writtenMetaId(r.pack.meta.extra)) skipped.set(r.at, "It has no pack id, so it can't say which pack it is.");

  // Two files of one pack (one id they both answer to: a `meta.id`, or an old id one's `meta.replaces` names): neither
  // file's order may pick, so both are skipped.
  const byId = new Map<string, number[]>();
  for (const r of read) {
    if (skipped.has(r.at)) continue;
    for (const id of new Set(answersTo(r.pack.meta.extra))) byId.set(id, [...(byId.get(id) ?? []), r.at]);
  }
  for (const ats of byId.values()) {
    if (ats.length < 2) continue;
    const reason = `${ats.length === 2 ? 'Two' : String(ats.length)} files are the same pack: ${listed(ats.map((at) => files[at]!.file))}.`;
    for (const at of ats) skipped.set(at, reason);
  }

  // Each file's library pack: the one its `meta.id` or old ids name; two that answer is a guess, so it is skipped.
  const targets = new Map<number, T | null>();
  for (const r of read) {
    if (skipped.has(r.at)) continue;
    const ids = answersTo(r.pack.meta.extra);
    const found = library.filter((lib) => {
      const libId = writtenMetaId(lib.extraMeta);
      return libId !== null && ids.includes(libId);
    });
    if (found.length > 1) skipped.set(r.at, `It matches ${found.length === 2 ? 'two' : String(found.length)} packs in your library: ${listed(found.map((lib) => lib.name))}.`);
    else targets.set(r.at, found[0] ?? null);
  }

  // Each id to the file of this run that answers to it, and the ids the library holds.
  const inRun = new Map<string, number>();
  for (const r of read) if (!skipped.has(r.at)) for (const id of answersTo(r.pack.meta.extra)) inRun.set(id, r.at);
  const inLibrary = new Set(library.flatMap((lib) => answersTo(lib.extraMeta)));
  // The ids a file of this run answers to that is already skipped: a need it would meet is named as skipped.
  const skippedRun = new Map<string, number>();
  for (const r of read) if (skipped.has(r.at)) for (const id of answersTo(r.pack.meta.extra)) skippedRun.set(id, r.at);

  // What each file waits on in this run; a need in neither the run nor the library is missing.
  const needs = new Map<number, number[]>();
  for (const r of read) {
    if (skipped.has(r.at)) continue;
    const waits: number[] = [];
    for (const id of requiredIds(r.pack.meta.extra.requires)) {
      const at = inRun.get(id);
      if (at !== undefined) waits.push(at);
      else if (!inLibrary.has(id) && !skipped.has(r.at)) {
        const other = skippedRun.get(id);
        skipped.set(r.at, other !== undefined ? `It needs ${nameOf(other)}, which is skipped.` : `It needs "${id}", which is in neither your library nor these files.`);
      }
    }
    needs.set(r.at, waits);
  }

  // A cycle: the files that can reach themselves through their needs.
  const reaches = (from: number, to: number) => {
    const seen = new Set<number>();
    const stack = [...(needs.get(from) ?? [])];
    while (stack.length > 0) {
      const at = stack.pop()!;
      if (at === to) return true;
      if (seen.has(at)) continue;
      seen.add(at);
      stack.push(...(needs.get(at) ?? []));
    }
    return false;
  };
  for (const at of needs.keys()) {
    if (skipped.has(at) || !reaches(at, at)) continue;
    const ring = [...needs.keys()].filter((other) => reaches(at, other) && reaches(other, at)).sort((a, b) => a - b);
    const names = ring.map((other) => nameOf(other)!);
    skipped.set(at, ring.length === 1 ? `${names[0]} needs itself, so it can never go first.` : `${listed(names)} need each other, so neither can go first.`);
  }

  // The order: a file runs once every file it waits on has run. A file that waits on a skipped one is skipped too.
  const ready = (a: number, b: number) => {
    const pa = nameOf(a)!;
    const pb = nameOf(b)!;
    const ka = KIND_ORDER[(files[a]!.read as { pack: ReadPack }).pack.meta.kind];
    const kb = KIND_ORDER[(files[b]!.read as { pack: ReadPack }).pack.meta.kind];
    return ka - kb || pa.localeCompare(pb);
  };
  const run: PlannedPack<T>[] = [];
  const done = new Set<number>();
  let left = [...needs.keys()].filter((at) => !skipped.has(at));
  for (;;) {
    for (const at of left) {
      const waitingOn = (needs.get(at) ?? []).find((other) => skipped.has(other));
      if (waitingOn !== undefined) skipped.set(at, `It needs ${nameOf(waitingOn)}, which is skipped.`);
    }
    left = left.filter((at) => !skipped.has(at));
    const next = left.filter((at) => (needs.get(at) ?? []).every((other) => done.has(other))).sort(ready)[0];
    if (next === undefined) break;
    done.add(next);
    left = left.filter((at) => at !== next);
    run.push({ file: files[next]!.file, pack: (files[next]!.read as { pack: ReadPack }).pack, target: targets.get(next) ?? null });
  }

  for (const [at, f] of files.entries()) if (!f.read.ok) skipped.set(at, f.read.message);
  return {
    run,
    skipped: [...skipped.entries()].sort(([a], [b]) => a - b).map(([at, reason]) => ({ file: files[at]!.file, name: nameOf(at), reason })),
  };
}

/** A pack the run saved: its library id, its name, and whether it was an Update (else an Import). */
export interface SavedInRun {
  file: string;
  name: string;
  packId: string;
  updated: boolean;
}

export interface UpdateAllResult {
  /** What was saved, in order; it stays saved whatever came after. */
  done: SavedInRun[];
  /** The pack whose save failed, with the command's own words; null when none failed. */
  failed: { file: string; name: string; message: string } | null;
  /** True when the run was ended before its last pack (✕, p58-3). */
  ended: boolean;
}

/**
 * Saves each planned pack in order, by the same commands as a single Update and Import, and stops at the first
 * failure. `goOn` is asked before each pack (its preview shown in turn, p58-3); false ends the run there.
 */
export async function runUpdateAll(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  run: readonly PlannedPack<Pick<LibraryPack, 'id' | 'ownerUserId'>>[],
  goOn: (next: PlannedPack<Pick<LibraryPack, 'id' | 'ownerUserId'>>) => Promise<boolean> = async () => true,
): Promise<UpdateAllResult> {
  const done: SavedInRun[] = [];
  for (const planned of run) {
    if (!(await goOn(planned))) return { done, failed: null, ended: true };
    const { target, pack } = planned;
    const saved = target
      ? await runCommand(registry, db, user, updatePack, { packId: target.id, ownerUserId: target.ownerUserId, pack })
      : await runCommand(registry, db, user, importPack, { pack });
    if (!saved.ok) return { done, failed: { file: planned.file, name: pack.meta.name, message: saved.message }, ended: false };
    done.push({ file: planned.file, name: pack.meta.name, packId: typeof saved.value === 'string' ? saved.value : saved.value.packId, updated: target !== null });
  }
  return { done, failed: null, ended: false };
}
