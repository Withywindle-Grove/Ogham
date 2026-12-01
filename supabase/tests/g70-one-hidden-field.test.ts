// G-70: hiding one custom field of an item (`gmOnly: ["fields.<label>"]`; spec supplement-format, F12; ruled
// 2026-11-02; hard rule 5). Tests on what the database sends, run as a player and as the GM. TEST project only;
// invented content. A catalogue shows to players while where a thing lies stays hidden.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadPackEntries } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

/** Where the invented book lies: the one field kept from players. */
const WHERE = 'Under the third flagstone of the drowned chapel';
const PATCHED_WHERE = 'In the reed-cutter’s hut';
let packId = '';
const ids: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Library' },
      items: [
        {
          id: 'eel-psalter',
          name: 'The eel psalter',
          category: 'gear',
          weightCoin: 30,
          fields: { Author: 'Brother Mudwick', Pages: '212', Where: WHERE },
          gmOnly: ['fields.Where'],
        },
        // A label the item's fields don't have hides nothing (the importer warns).
        { id: 'reed-hymnal', name: 'The reed hymnal', category: 'gear', weightCoin: 10, fields: { Author: 'Sister Fenna' }, gmOnly: ['fields.Where'] },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const made = await as(world.gm, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  if (!attached.ok) throw new Error(attached.message);
  for (const row of must(await world.admin.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId))) ids[row.pack_entry_id as string] = row.id as string;
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

/** The item as this person's own connection reads it. */
const readAs = async (person: Person, id: string) =>
  must(await person.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', packId).eq('pack_entry_id', id))[0] as
    | { pack_entry_id: string; data: Record<string, unknown> }
    | undefined;

describe('one hidden field of an item (G-70)', () => {
  // Purpose: as a player, an item with gmOnly ["fields.Where"] shows every custom field but Where, and its hidden
  // part (the only place Where is kept) can't be read at all.
  it('a player reads every field of the item but the hidden one, by any way of asking', async () => {
    const seen = await readAs(world.playerA, 'eel-psalter');
    expect(seen?.data.fields).toEqual({ Author: 'Brother Mudwick', Pages: '212' });
    expect(seen?.data).not.toHaveProperty('gmOnly');
    const everything = must(await world.playerA.db.from('library_entries').select('data').eq('pack_id', packId));
    expect(JSON.stringify(everything)).not.toContain(WHERE);
    const secrets = await world.playerA.db.from('library_entry_secrets').select('data').eq('pack_id', packId);
    expect(JSON.stringify(secrets.data ?? [])).not.toContain(WHERE);
  });

  // Purpose: as the GM, the same item comes back with all its fields, the hidden one included.
  it('the GM reads all of its fields', async () => {
    const entries = await loadPackEntries(asDb(world.gm), packId);
    expect(entries?.find((e) => e.packEntryId === 'eel-psalter')?.data.fields).toEqual({ Author: 'Brother Mudwick', Pages: '212', Where: WHERE });
  });

  // Purpose: a line made from the item (a player picks it up) carries every field but the hidden one.
  it("a line made from the item doesn't carry the hidden field", async () => {
    const added = await as(world.playerA, addItem, {
      carrier: wren(),
      item: { libraryEntryId: ids['eel-psalter']!, name: 'Whatever the device says', category: 'gear', weightCoin: 30, slots: null, stack: 1, details: {} },
      qty: 1,
      howGot: 'found',
    });
    if (!added.ok) throw new Error(added.message);
    const [line] = must(await world.playerA.db.from('inventory_lines').select('item_data').eq('id', added.value.id));
    expect((line!.item_data as Record<string, unknown>).fields).toEqual({ Author: 'Brother Mudwick', Pages: '212' });
    expect(JSON.stringify(line)).not.toContain(WHERE);
  });

  // Purpose: a label the item's fields don't have hides nothing: the player reads the item's fields as they are.
  it('a label the item does not have hides nothing', async () => {
    expect((await readAs(world.playerA, 'reed-hymnal'))?.data.fields).toEqual({ Author: 'Sister Fenna' });
  });

  // Purpose: a patch that changes the hidden field reaches only the GM (its value would tell players where the book
  // lies); a patch on another field of the same item reaches players.
  it("a patch on the hidden field is the GM's; one on another field is everyone's", async () => {
    const patch = (id: string, change: Record<string, unknown>) => ({
      pack_id: packId,
      kind: 'patch',
      pack_entry_id: id,
      name: id,
      data: { match: { kind: 'item', ids: ['eel-psalter'] }, change },
    });
    must(
      await world.admin
        .from('library_entries')
        .insert([patch('psalter-moved', { 'fields.Where': PATCHED_WHERE }), patch('psalter-fields', { fields: { Where: PATCHED_WHERE } }), patch('psalter-pages', { 'fields.Pages': '214' })])
        .select('id'),
    );
    const patchesAs = async (person: Person) =>
      must(await person.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('kind', 'patch'))
        .map((r) => r.pack_entry_id as string)
        .sort();
    expect(await patchesAs(world.playerA)).toEqual(['psalter-pages']);
    expect(await patchesAs(world.gm)).toEqual(['psalter-fields', 'psalter-moved', 'psalter-pages']);
  });
});
