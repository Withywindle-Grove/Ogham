// The in-app editor's saving (docs/07-content-packs.md, In-app editor, Homebrew): the GM makes and changes
// entries in the campaign's own homebrew pack, which starts on the first save. An entry with the same kind and
// id as one in other setting rules is a homebrew version of it, and wins (homebrew sits on top); deleting it
// brings the other back. Every change is logged in the campaign by the database.
import { defineCommand, failed, fromWrite, isGm, ok, type CommandResult } from '../../core/commands.ts';
import type { Json } from '../../core/database.types.ts';
import type { Db } from '../../core/supabase.ts';
import { placeTypeIn, placeTypeOf } from '../expedition/placeTree.ts';
import { startHomebrew } from './campaignPacks.ts';
import { checkEntry } from './editor.ts';
import { readEntry } from './entryRead.ts';
import type { EntryKind } from './packFile.ts';
import { homebrewDeleteSentence, homebrewSaveSentence } from './libraryLog.ts';

/**
 * A place given in the new words (E-D2), written in the words of the homebrew's own format version (E-D4): a homebrew
 * starts as version 2, where an Area is `site` and a Location `area`. Null if the homebrew couldn't be read.
 */
async function inHomebrewWords(db: Db, packId: string, data: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const pack = await db.from('packs').select('format_version').eq('id', packId).maybeSingle();
  if (pack.error || !pack.data) return null;
  const type = placeTypeOf(data.type, 4);
  return type === '' ? data : { ...data, type: placeTypeIn(type, pack.data.format_version) };
}

/** The GM saves an entry (new or changed) into the campaign's homebrew. Returns its id. A place is given in the new words. */
export const saveHomebrewEntry = defineCommand({
  name: 'homebrew.save',
  describe: homebrewSaveSentence,
  target: (input: { campaignId: string; campaignName: string; kind: EntryKind; data: Record<string, unknown> }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, user, input): Promise<CommandResult<string>> => {
    const problems = checkEntry(input.kind, input.data);
    if (problems.length > 0) return failed(problems.join(' '));
    const home = await startHomebrew.run(db, user, { campaignId: input.campaignId, campaignName: input.campaignName });
    if (!home.ok) return home;
    const placed = input.kind === 'location' ? await inHomebrewWords(db, home.value, input.data) : input.data;
    if (!placed) return failed("Couldn't read the campaign's homebrew. Try again.");
    const id = String(placed.id);
    // Treasure types, hooks and sheet layouts may have no name of their own: the letter or id stands in.
    const named = typeof placed.name === 'string' && placed.name.trim() !== '' ? placed.name.trim() : null;
    const name = named ?? String(placed.letter ?? id);
    const data = (named ? { ...placed, name: named } : placed) as Json;
    const existing = await readEntry(db, { packId: home.value, kind: input.kind, entryId: id, fields: [] });
    if (existing.kind === 'couldNotRead') return failed("Couldn't read the campaign's homebrew. Try again.");
    const saved = existing.kind === 'found'
      ? fromWrite(await db.from('library_entries').update({ name, data }).eq('id', existing.row.id).select('id'))
      : fromWrite(await db.from('library_entries').insert({ pack_id: home.value, kind: input.kind, pack_entry_id: id, name, data }).select('id'));
    return saved.ok ? ok(id) : saved;
  },
});

/** The GM deletes an entry from the campaign's homebrew (another pack's version of it, if any, applies again). */
export const deleteHomebrewEntry = defineCommand({
  name: 'homebrew.delete',
  describe: homebrewDeleteSentence,
  target: (input: { campaignId: string; kind: EntryKind; packEntryId: string }) => ({ campaignId: input.campaignId }),
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db, _user, input): Promise<CommandResult<{ id: string }>> => {
    const home = await db.from('packs').select('id').eq('campaign_id', input.campaignId).maybeSingle();
    if (home.error) return failed("Couldn't read the campaign's homebrew. Try again.");
    if (!home.data) return failed('That isn’t in the campaign’s homebrew.');
    return fromWrite(
      await db.from('library_entries').delete().eq('pack_id', home.data.id).eq('kind', input.kind).eq('pack_entry_id', input.packEntryId).select('id'),
    );
  },
});

/** The row id of an item in the campaign's homebrew (after saving it), or null. */
export async function findHomebrewItem(db: Db, campaignId: string, packEntryId: string): Promise<string | null> {
  const home = await db.from('packs').select('id').eq('campaign_id', campaignId).maybeSingle();
  if (!home.data) return null;
  const entry = await readEntry(db, { packId: home.data.id, kind: 'item', entryId: packEntryId, fields: [] });
  return entry.kind === 'found' ? entry.row.id : null;
}
