// Your library of setting rules (packs), private to your account. Importing or updating saves the pack and
// all its entries in one database step (import_pack), so nothing is ever half-saved. Library changes are
// account-level, not campaign events, so most aren't logged; attaching a pack to a campaign is (step 3). An Update is
// logged (#317, ⚑ B-2 A): each campaign using the pack gets its line, and the toast's Undo updates back to the version
// read before it (`updateWithUndo`).
import { defineCommand, failed, fromWrite, isGm, notAllowed, ok, requestIdOf, runCommand, stale, type CommandRegistry, type CommandResult, type CurrentUser, type RunMeta } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { refreshesOf } from '../expedition/refreshPlaces.ts';
import { readEntries, rowsOf } from './entryRead.ts';
import { checkEntry } from './editor.ts';
import { keepOnSave } from './keptEntries.ts';
import { packWords, requiredIds } from './libraryList.ts';
import type { EntryKind, PackEntry, PackKind, ReadPack } from './packFile.ts';
import { placesInNewWords } from './placeWords.ts';
import { packWasUpdated } from './packUpdated.ts';
import { lostSave, noteSave, sameContents, type BeforeUpdate } from './lostSave.ts';
import { saveFailed } from './saveFailed.ts';
import { saveOnce, sendSave } from './sendSave.ts';
import { optionOrderOf, storedOptionOrder, withStoredLists } from './storedLists.ts';
import { packDeleteSentence, packUpdateSentence } from './libraryLog.ts';

export interface LibraryPack {
  id: string;
  ownerUserId: string;
  name: string;
  version: string;
  kind: PackKind;
  formatVersion: number;
  source: string;
  importedAt: string;
  counts: Partial<Record<EntryKind, number>>;
  /** What else the file said about itself (author, licence…). */
  extraMeta: Record<string, unknown>;
  /** The pack's own one-line description (`meta.description`), '' without one. */
  description: string;
  /** The `meta.id`s of the packs it needs (`meta.requires`). */
  requires: string[];
  /** The pack's words for its kinds, where its creation guide names them ("kindreds"; lr-2). */
  words: Partial<Record<EntryKind, [string, string]>>;
  /** The campaigns using it (that this person can see), by name. */
  usedBy: string[];
}

/**
 * Your packs, newest first, with how many entries of each kind they hold, their words for kinds (from each rules
 * set's creation guide) and the campaigns using them. Null if they couldn't be loaded.
 */
export async function loadLibrary(db: Db, userId: string): Promise<LibraryPack[] | null> {
  // Only your own: the database also sends packs of campaigns you play in, which aren't in your library.
  const packs = await db
    .from('packs')
    .select('id, owner_user_id, name, version, kind, format_version, source, updated_at, extra_meta')
    .eq('owner_user_id', userId)
    .is('campaign_id', null);
  if (packs.error) return null;
  const ids = packs.data.map((pack) => pack.id);
  const [entryRead, guideRead, uses] = await Promise.all([
    // A kept entry (#316: removed from the pack, kept while something uses it) isn't counted: it is in no list.
    readEntries(db, { packIds: ids, removed: false, fields: [] , order: 'id' }),
    // Only the creation guide of each rules set, not the whole set: its step titles are the pack's words for kinds.
    readEntries(db, { packIds: ids, kinds: ['rulesSet'], fields: ['creationGuide'], order: 'id', hidden: true }),
    db.from('campaign_packs').select('pack_id, campaigns(name)').in('pack_id', ids),
  ]);
  const entries = rowsOf(entryRead);
  const guides = rowsOf(guideRead);
  if (!entries || !guides || uses.error) return null;
  return packs.data
    .map((pack) => {
      const counts: Partial<Record<EntryKind, number>> = {};
      for (const entry of entries) {
        if (entry.packId === pack.id) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
      }
      const extraMeta = (pack.extra_meta ?? {}) as Record<string, unknown>;
      const guide = guides.find((row) => row.packId === pack.id)?.data.creationGuide;
      return {
        id: pack.id,
        ownerUserId: userId, // the query reads only this account's own library packs
        name: pack.name,
        version: pack.version,
        kind: pack.kind as PackKind,
        formatVersion: pack.format_version,
        source: pack.source,
        importedAt: pack.updated_at,
        counts,
        extraMeta,
        description: typeof extraMeta.description === 'string' ? extraMeta.description.trim() : '',
        requires: requiredIds(extraMeta.requires),
        words: packWords(guide),
        usedBy: uses.data
          .filter((use) => use.pack_id === pack.id)
          .map((use) => use.campaigns?.name ?? 'A campaign')
          .sort((a, b) => a.localeCompare(b)),
      };
    })
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt));
}

/**
 * A pack's entries (what the database lets this person see). An entry kept, marked removed (#316), is left out: it is
 * no longer one of the pack's entries (the library's list, the preview's compare, an export, an entry edit and a copy
 * never see it); the campaigns using the pack still read it by name.
 */
export async function loadPackEntries(db: Db, packId: string): Promise<PackEntry[] | null> {
  const rows = rowsOf(await readEntries(db, { packIds: [packId], removed: false, order: 'id', hidden: true }));
  return rows && rows.map((row) => ({ kind: row.kind, packEntryId: row.packEntryId, name: row.name, data: row.data }));
}

/**
 * A stored pack as a file would read: its details as stored and its entries (`loadPackEntries`: hidden fields put back
 * for its owner, the entries kept, marked removed, left out). An entry edit saves over it, and an Update's Undo saves it
 * back with the kept entries (#317, `loadBeforeUpdate`). 'missing' when this person can't read the pack; null if it couldn't be read.
 */
export async function loadStoredPack(db: Db, packId: string): Promise<ReadPack | 'missing' | null> {
  const pack = await db.from('packs').select('name, version, kind, format_version, source, notes, extra_meta').eq('id', packId).maybeSingle();
  if (pack.error) return null;
  if (!pack.data) return 'missing';
  const entries = await loadPackEntries(db, packId);
  if (!entries) return null;
  const meta = pack.data;
  return {
    meta: {
      name: meta.name,
      version: meta.version,
      kind: meta.kind as PackKind,
      // As stored (1 to 4; place-words #357 widened the check to 4): a version 4 pack kept as 2 would read its Areas as Locations.
      formatVersion: meta.format_version === 1 || meta.format_version === 3 || meta.format_version === 4 ? meta.format_version : 2,
      source: meta.source,
      notes: meta.notes,
      // Its parts and groups are already in it (storedLists.ts): saved back as they are.
      extra: (meta.extra_meta ?? {}) as Record<string, unknown>,
    },
    entries,
    counts: {},
    warnings: [],
    problems: [],
  };
}

/**
 * A pack's entries kept, marked removed (#316), whole: hidden fields put back for its owner. What an Update's Undo
 * writes back as they were (spec review, finding 3). Null if they couldn't be read.
 */
export async function loadKeptEntries(db: Db, packId: string): Promise<PackEntry[] | null> {
  const rows = rowsOf(await readEntries(db, { packIds: [packId], removed: true, order: 'id', hidden: true }));
  return rows && rows.map((row) => ({ kind: row.kind, packEntryId: row.packEntryId, name: row.name, data: row.data }));
}

/**
 * What an Update's Undo saves back (#317; spec review, finding 3), read just before the Update: the stored pack
 * (`loadStoredPack`) and its entries kept, marked removed (`loadKeptEntries`). An Update may bring a kept entry back,
 * writing over its name, data and hidden fields, or drop it; the Undo writes each back as it was, marked removed again.
 * 'missing' when this person can't read the pack; null if it couldn't be read.
 */
export async function loadBeforeUpdate(db: Db, packId: string): Promise<BeforeUpdate | 'missing' | null> {
  const [pack, kept] = await Promise.all([loadStoredPack(db, packId), loadKeptEntries(db, packId)]);
  if (pack === 'missing') return 'missing';
  if (!pack || !kept) return null;
  return { pack, kept };
}

/**
 * What import_pack takes: the pack's details and its entries; on a save over a stored pack, `keep`: the entries the file
 * leaves out that something still uses, which the database keeps, marked removed (#316, `keepOnSave`); on an Update's
 * Undo, `kept`: entries written back as they were and marked removed (`meta.restore_kept`; finding 3); and `places`:
 * the made places the Update refreshes, or the Update whose refresh the Undo puts back (#382).
 */
const toArgs = (
  pack: ReadPack,
  keep?: { kind: string; pack_entry_id: string }[],
  kept: readonly PackEntry[] = [],
  places: { places?: Json[]; undo_places_of?: string } = {},
): { meta: Json; entries: Json } => ({
  meta: {
    ...places,
    ...(keep ? { keep } : {}),
    ...(kept.length > 0 ? { restore_kept: kept.map((entry) => ({ kind: entry.kind, pack_entry_id: entry.packEntryId })) } : {}),
    name: pack.meta.name,
    version: pack.meta.version,
    kind: pack.meta.kind,
    // Stored as the file says it (1 to 4): public.packs' check takes 1 to 3 since #311's database half, and 4 since place-words #357.
    format_version: pack.meta.formatVersion,
    source: pack.meta.source,
    notes: pack.meta.notes,
    // The pack's parts, groups and downtime ride in its extra meta under the app's own keys (storedLists.ts; review R2), so spec C
    // reads them for a stored pack and an export writes them back. An entry edit passes the stored extra back as it is.
    // The order of its optional rules goes with them (#462): the one a stored pack already has, else the file's.
    extra: withStoredLists(pack.meta.extra, { ...pack, optionOrder: storedOptionOrder(pack.meta.extra) ?? optionOrderOf(pack.entries) }) as Json,
  },
  entries: [...pack.entries, ...kept].map((entry) => ({
    kind: entry.kind,
    pack_entry_id: entry.packEntryId,
    name: entry.name,
    data: entry.data as Json,
  })),
});

/** Anyone signed in may import into their own library. Returns the new pack's id. */
export const importPack = defineCommand({
  name: 'library.import',
  log: 'none',
  target: () => ({}),
  allowed: () => true,
  run: async (db, _user, input: { pack: ReadPack }, meta?: RunMeta): Promise<CommandResult<string>> => {
    const { data, error, status } = await sendSave(saveOnce(db, 'library.import', meta), toArgs(input.pack));
    if (error) return saveFailed(error, status, input.pack.entries, "Couldn't save the setting rules. Nothing was saved; try again.");
    return ok(data);
  },
});

/** `importPack`, for every screen that imports a file: after a save with no answer, the same pack goes as the same request (lostSave.ts). */
export const importOnce = async (registry: CommandRegistry, db: Db, user: CurrentUser, pack: ReadPack): Promise<CommandResult<string>> =>
  noteSave(pack, 'new', await runCommand(registry, db, user, importPack, { pack }, { requestId: lostSave(pack, 'new')?.requestId }));

/**
 * Copies a campaign's homebrew to the GM's Rules library as an independent homebrew pack, "<name> (copy)" (ruled
 * 2026-10-25): a new pack with its own entries (hidden fields too), so later edits to either don't touch the other.
 * The campaign's homebrew stays with its campaign. Returns the new pack's id. Offered to the GM only; the
 * database lets a player copy only what they can already read, into their own library, so it doesn't stop that.
 */
export const copyHomebrewToLibrary = defineCommand({
  name: 'library.copyHomebrew',
  log: 'none',
  target: (input: { campaignId: string; packId: string; name: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input, meta?: RunMeta): Promise<CommandResult<string>> => {
    const pack = await db.from('packs').select('id, format_version').eq('id', input.packId);
    if (pack.error) return failed("Couldn't read the homebrew. Nothing was copied; try again.");
    const row = pack.data[0];
    if (!row) return notAllowed();
    const stored = await loadPackEntries(db, input.packId);
    if (!stored) return failed("Couldn't read the homebrew. Nothing was copied; try again.");
    if (stored.length === 0) return failed("There's nothing in it to copy yet.");
    // A homebrew holding places is copied as version 4, its places in the new words (E-D4); else as version 2, as before.
    const { formatVersion, entries } = placesInNewWords(stored, row.format_version, 2);
    const copy: ReadPack = {
      meta: { name: `${input.name} (copy)`, version: '1', kind: 'homebrew', formatVersion, source: '', notes: '', extra: {} },
      entries,
      counts: {},
      warnings: [],
      problems: [],
    };
    const { data, error, status } = await sendSave(saveOnce(db, 'library.copyHomebrew', meta), toArgs(copy));
    if (error) return saveFailed(error, status, entries, "Couldn't copy the homebrew. Nothing was saved; try again.");
    return ok(data);
  },
});

/**
 * Edits one entry of your own pack from the Rules library ("Edit pack" on a homebrew pack, ruled 2026-10-25).
 * Saved the way an update from a file is (import_pack), so every campaign using the pack logs the change; the
 * screen says first how many campaigns use it. The entry keeps its kind and id.
 */
export const editPackEntry = defineCommand({
  name: 'library.editEntry',
  log: 'none',
  target: (input: { packId: string; ownerUserId: string; kind: EntryKind; packEntryId: string; data: Record<string, unknown> }) => ({
    ownerUserId: input.ownerUserId,
  }),
  allowed: (user, target) => target.ownerUserId === user.id,
  run: async (db, user, input, meta?: RunMeta): Promise<CommandResult<string>> => {
    const data: Record<string, unknown> = { ...input.data, id: input.packEntryId };
    const problems = checkEntry(input.kind, data);
    if (problems.length > 0) return failed(problems.join(' '));
    const stored = await loadStoredPack(db, input.packId);
    if (stored === 'missing') return notAllowed();
    if (!stored) return failed("Couldn't read the pack. Nothing was changed; try again.");
    const entries = stored.entries;
    const at = entries.findIndex((e) => e.kind === input.kind && e.packEntryId === input.packEntryId);
    if (at === -1) return failed("That entry isn't in the pack any more.");
    // Treasure types, hooks and sheet layouts may have no name of their own: the letter or id stands in (as homebrew).
    const named = typeof data.name === 'string' && data.name.trim() !== '' ? data.name.trim() : null;
    entries[at] = { kind: input.kind, packEntryId: input.packEntryId, name: named ?? String(data.letter ?? input.packEntryId), data: named ? { ...data, name: named } : data };
    const updated: ReadPack = { ...stored, entries };
    const keep = await keepOnSave(db, user, input.packId, entries);
    if (!keep) return failed("Couldn't read the pack. Nothing was changed; try again.");
    const { error, status } = await sendSave(saveOnce(db, 'library.editEntry', meta), { ...toArgs(updated, keep), replace_pack_id: input.packId });
    if (error) return saveFailed(error, status, entries, "Couldn't save the change. Nothing was changed; try again.");
    packWasUpdated();
    return ok(input.packEntryId);
  },
});

/** The campaigns using a pack (that this person can see), by name. Null if they couldn't be loaded. */
export async function loadPackUses(db: Db, packId: string): Promise<{ campaignId: string; campaignName: string }[] | null> {
  const { data, error } = await db.from('campaign_packs').select('campaign_id, campaigns(name)').eq('pack_id', packId);
  if (error) return null;
  return data
    .map((row) => ({ campaignId: row.campaign_id, campaignName: row.campaigns?.name ?? 'A campaign' }))
    .sort((a, b) => a.campaignName.localeCompare(b.campaignName));
}

/**
 * Deletes one of your packs and all its entries for good. It leaves every campaign using it, and the database
 * records that in each one's log (as "library.delete", with the pack's name).
 */
export const deletePack = defineCommand({
  name: 'library.delete',
  describe: packDeleteSentence,
  target: (input: { packId: string; ownerUserId: string }) => ({ ownerUserId: input.ownerUserId }),
  allowed: (user, target) => target.ownerUserId === user.id,
  run: async (db, _user, input) => {
    const deleted = fromWrite(await db.from('packs').delete().eq('id', input.packId).select('id'));
    if (deleted.ok) packWasUpdated();
    return deleted;
  },
});

/** What an Update did: the pack, the id its Undo names it by (`undoes`), and what it left alone. */
export interface PackUpdated {
  packId: string;
  updateId: string;
  /** Campaigns using the pack whose GM is someone else: their places stay as they are. A count, never a name (2a). No screen reads it yet; kept by ruling (#766). */
  otherCampaigns: number;
}

/**
 * Replaces a pack's contents with a newer file's (entries matched by kind and id). Your own packs only. An entry the
 * file leaves out that a character, a campaign's rule choice or a place still uses is kept, marked removed (#316).
 * Logged (#317, ⚑ B-2 A): each campaign using the pack gets its "library.update" line. Its Undo is this same command
 * with the version read before it (`loadBeforeUpdate`): the entries it changed or dropped come back as they were, the
 * entries kept, marked removed, before it (`kept`) are written back whole and marked removed again (spec review,
 * finding 3), and an entry the Undo leaves out that something now uses is kept in turn.
 * In the same request, the places made from the pack in the updating GM's own campaigns take the new words where the GM
 * has not edited them (`refreshesOf`; #382). Its Undo names the Update it undoes (`undoes`), and the database puts the
 * old words back from that Update's events.
 */
export const updatePack = defineCommand({
  name: 'library.update',
  describe: packUpdateSentence,
  target: (input: { packId: string; ownerUserId: string; pack: ReadPack; kept?: readonly PackEntry[]; undoes?: string }) => ({ ownerUserId: input.ownerUserId }),
  allowed: (user, target) => target.ownerUserId === user.id,
  run: async (db, user, input, meta): Promise<CommandResult<PackUpdated>> => {
    // The entries written back as kept count as there: an entry the Undo drops that took over one of their ids
    // (`replaces`) is not kept in their place.
    const keep = await keepOnSave(db, user, input.packId, [...input.pack.entries, ...(input.kept ?? [])]);
    const [uses, places] = await Promise.all([
      db.from('campaign_packs').select('campaign_id').eq('pack_id', input.packId),
      input.undoes ? { undo_places_of: input.undoes } : refreshesOf(db, user.id, input.packId, input.pack.entries).then((list) => list && { places: list }),
    ]);
    if (!keep || uses.error || !places) return failed("Couldn't update the setting rules. Nothing was changed; try again.");
    // Tagged here again, as its first request: tried again, the reads above can be more or fewer, and the database knows a
    // request by its id and its part.
    const { data, error, status } = await sendSave(saveOnce(db, 'library.update', meta), { ...toArgs(input.pack, keep, input.kept, places), replace_pack_id: input.packId });
    if (error) return saveFailed(error, status, [...input.pack.entries, ...(input.kept ?? [])], "Couldn't update the setting rules. Nothing was changed; try again.");
    packWasUpdated();
    return ok({ packId: data, updateId: requestIdOf(meta), otherCampaigns: uses.data.filter((use) => !isGm(user, use.campaign_id)).length });
  },
});

/** An Update's Undo, told of the screen it is tapped from (which may have been left since). */
export type UpdateUndo = (from: { isBusy: () => boolean; setBusy: (busy: boolean) => void; onDone: (undone: CommandResult<string>) => void }) => Promise<void>;

/**
 * An Update with its Undo, for every screen that offers one (#504): the version it replaces is read first (not read,
 * nothing is updated), then `updatePack` saves the new one. The Undo waits for a save under way on its screen, then
 * saves the held version back by the same command, unless the pack was saved again since the Update: then it writes
 * nothing (`stale`). `packs.updated_at` tells: the database stamps it on every save of the pack or of its entries.
 * Tried again after no answer (lostSave.ts), it is the same request. If the second try wrote nothing, an earlier one was saved:
 * its Undo goes back to the version an earlier try found, or is `stale` where the pack was saved again since.
 */
export async function updateWithUndo(
  registry: CommandRegistry,
  db: Db,
  user: CurrentUser,
  target: Pick<LibraryPack, 'id' | 'ownerUserId'>,
  pack: ReadPack,
): Promise<CommandResult<UpdateUndo>> {
  const save = (input: { pack: ReadPack; kept?: readonly PackEntry[]; undoes?: string }, requestId?: string) =>
    runCommand(registry, db, user, updatePack, { packId: target.id, ownerUserId: target.ownerUserId, ...input }, { requestId });
  const savedAt = () => db.from('packs').select('updated_at').eq('id', target.id).maybeSingle();
  const first = lostSave(pack, target.id);
  const was = first && (await savedAt());
  const stored = await loadBeforeUpdate(db, target.id);
  if (was?.error || stored === null || stored === 'missing') return noteSave(pack, target.id, failed("Couldn't update the setting rules. Nothing was changed; try again."));
  const updated = noteSave(pack, target.id, await save({ pack }, first?.requestId), stored);
  if (!updated.ok) return updated;
  const wrote = await savedAt();
  const wroteNothing = first && was?.data?.updated_at === wrote.data?.updated_at;
  const before = !wroteNothing ? stored : sameContents(stored.pack, pack) ? first.before : undefined;
  const undo = async (): Promise<CommandResult<string>> => {
    const now = await savedAt();
    if (wrote.error || now.error) return failed("Couldn't undo that. Check your connection and try again.");
    if (!before || now.data?.updated_at !== wrote.data?.updated_at) return stale();
    // It names the Update it undoes, so the places that Update refreshed get their old words back (`undoes`, #382).
    const undone = await save({ ...before, undoes: updated.value.updateId });
    return undone.ok ? ok(undone.value.packId) : undone;
  };
  return ok(async (from) => {
    while (from.isBusy()) await new Promise((next) => setTimeout(next, 100));
    from.setBusy(true);
    const undone = await undo();
    from.setBusy(false);
    from.onDone(undone);
  });
}
