// Update all from several files (spec supplement-import, B4, ticket #319; I2, p58-1, p58-3). The library owner picks
// several pack files; this file says the order they run in, which library pack each updates, and what can't run and
// why, then saves them one by one. Its screens: src/app/UpdateAllSteps.tsx (page 58, 58-2, 58-3 and 58-10; #507).
//
// The order comes from each pack's `meta.requires`, never from file names (story 19). A need is met by another file of
// the run (which then goes first) or by the library; a pack's old ids (`meta.replaces`) answer for it (07, Update's
// table). Packs that need nothing of each other run setting, adventure, homebrew, then by name, so the files' order
// never decides. A cycle, a missing need, an unreadable file, a file with no `meta.id`, two files of one pack and a
// file two library packs answer to are each named and skipped; a pack that needs a skipped one is skipped too. The rest run.
//
// The run saves each pack by the same command as a single Update (or Import, for a pack not in the library), in
// order. What is saved stays: each save is whole on its own, and carries its own Undo for the run's one Undo (p58-3).
import { failed, runCommand, type CommandRegistry, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { listWords } from '../../core/nameWords.ts';
import { deletePack, importOnce, loadPackUses, updateWithUndo, type LibraryPack, type UpdateUndo } from './library.ts';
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

/**
 * A file that won't run, and why, in words for the library owner. `name` is the pack's, null when it couldn't be read.
 * `subject` and `reason` make one sentence; files skipped for one cause (a cycle, two of one pack) carry the same one.
 */
export interface SkippedFile {
  file: string;
  name: string | null;
  subject: string;
  reason: string;
}

/** The reason of a file that holds no rules at all (58-2). */
export const NOT_RULES = 'is not a rules file.';

/** The reader's message as a reason: no rules at all, or what the reader says is wrong with them. */
const unreadable = (message: string) => (/^(That file isn't|A Markdown pack starts|That \.zip holds no pack file)/.test(message) ? NOT_RULES : `could not be read: ${message}`);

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

/** The order the picked files run in, the library pack each updates, and what is skipped and why. Pure. */
export function planUpdateAll<T extends LibraryTarget>(files: readonly ReadFile[], library: readonly T[]): UpdateAllPlan<T> {
  const skipped = new Map<number, string>();
  // The names a shared reason speaks of, in place of the file's own (a cycle's packs, the files of one pack).
  const subjects = new Map<number, string>();
  const read = files.flatMap((f, at) => (f.read.ok ? [{ at, file: f.file, pack: f.read.pack }] : []));
  const nameOf = (at: number) => files[at]!.read.ok ? (files[at]!.read as { pack: ReadPack }).pack.meta.name : null;

  // A file with no `meta.id` can't say which pack it is: it is skipped, never imported as new nor matched by name (#464).
  for (const r of read) if (!writtenMetaId(r.pack.meta.extra)) skipped.set(r.at, "has no id, so the app can't tell which rules it holds.");

  // Two files of one pack (one id they both answer to: a `meta.id`, or an old id one's `meta.replaces` names): neither
  // file's order may pick, so both are skipped.
  const byId = new Map<string, number[]>();
  for (const r of read) {
    if (skipped.has(r.at)) continue;
    for (const id of new Set(answersTo(r.pack.meta.extra))) byId.set(id, [...(byId.get(id) ?? []), r.at]);
  }
  for (const ats of byId.values()) {
    if (ats.length < 2) continue;
    const same = listWords(ats.map((at) => files[at]!.file));
    for (const at of ats) {
      skipped.set(at, "hold the same rules, so the app can't tell which to use.");
      subjects.set(at, same);
    }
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
    if (found.length > 1) skipped.set(r.at, `matches ${found.length === 2 ? 'two' : String(found.length)} in your library: ${listWords(found.map((lib) => lib.name))}.`);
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
        skipped.set(r.at, other !== undefined ? `needs ${nameOf(other)}, which is skipped.` : `needs ${id}, which is not in your library or in these files.`);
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
    subjects.set(at, listWords(ring.map((other) => nameOf(other)!)));
    skipped.set(at, ring.length === 1 ? 'needs itself, so it can never go first.' : ring.length === 2 ? 'each need the other, so neither can go first.' : 'need each other, so none can go first.');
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
      if (waitingOn !== undefined) skipped.set(at, `needs ${nameOf(waitingOn)}, which is skipped.`);
    }
    left = left.filter((at) => !skipped.has(at));
    const next = left.filter((at) => (needs.get(at) ?? []).every((other) => done.has(other))).sort(ready)[0];
    if (next === undefined) break;
    done.add(next);
    left = left.filter((at) => at !== next);
    run.push({ file: files[next]!.file, pack: (files[next]!.read as { pack: ReadPack }).pack, target: targets.get(next) ?? null });
  }

  for (const [at, f] of files.entries()) if (!f.read.ok) skipped.set(at, unreadable(f.read.message));
  return {
    run,
    skipped: [...skipped.entries()].sort(([a], [b]) => a - b).map(([at, reason]) => ({ file: files[at]!.file, name: nameOf(at), subject: subjects.get(at) ?? nameOf(at) ?? files[at]!.file, reason })),
  };
}

/** A pack the run saved: its library id, its name, and how to take it back: an Update's own Undo, or null for a new one. */
export interface SavedInRun {
  name: string;
  packId: string;
  ownerUserId: string;
  /** Null for a pack the run added to the library: its Undo takes it out again. */
  undo: UpdateUndo | null;
}

/**
 * Saves one planned pack, by the same commands as a single Update and Import. The screen calls it file by file, in the
 * plan's order, each on a tap (58-3), and stops at the first that fails.
 */
export async function saveInRun(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  { target, pack }: Pick<PlannedPack<Pick<LibraryPack, 'id' | 'ownerUserId'>>, 'target' | 'pack'>,
): Promise<CommandResult<SavedInRun>> {
  if (!target) {
    const added = await importOnce(registry, db, user, pack);
    return added.ok ? { ...added, value: { name: pack.meta.name, packId: added.value, ownerUserId: user.id, undo: null } } : added;
  }
  const updated = await updateWithUndo(registry, db, user, target, pack);
  return updated.ok ? { ...updated, value: { name: pack.meta.name, packId: target.id, ownerUserId: target.ownerUserId, undo: updated.value } } : updated;
}

/**
 * The run's one Undo (p58-3): each pack's own, the last saved first. A pack the run added leaves the library again, unless a
 * campaign uses it by now: deleting it there would take its rules from the table. One that can't be undone does not stop
 * the others; each is given back with why.
 */
export async function undoRun(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  saved: readonly SavedInRun[],
  saving: { isBusy: () => boolean; setBusy: (busy: boolean) => void },
): Promise<{ name: string; message: string }[]> {
  const left: { name: string; message: string }[] = [];
  for (const { name, packId, ownerUserId, undo } of [...saved].reverse()) {
    const result = await (undo ? undone(undo) : takeOut(packId, ownerUserId));
    if (!result.ok) left.push({ name, message: result.message });
  }
  return left;

  async function undone(undo: UpdateUndo): Promise<CommandResult<unknown>> {
    let result: CommandResult<unknown> = failed("Couldn't undo that.");
    await undo({ ...saving, onDone: (made) => (result = made) });
    return result;
  }

  async function takeOut(packId: string, ownerUserId: string): Promise<CommandResult<unknown>> {
    while (saving.isBusy()) await new Promise((next) => setTimeout(next, 100));
    saving.setBusy(true);
    const uses = await loadPackUses(db, packId);
    const result = !uses
      ? failed("Couldn't undo that. Check your connection and try again.")
      : uses.length > 0
        ? failed('A campaign uses it now.')
        : await runCommand(registry, db, user, deletePack, { packId, ownerUserId });
    saving.setBusy(false);
    return result;
  }
}
