// An entry's provenance is the GM's (F14, sp-16; docs/specs/supplement-format.md, Seam 2; ticket #309). The pack
// reader files `provenance` with the entry's hidden fields (src/modules/library/packFile.ts), so the database's split
// as built keeps it from players: no migration of its own (A-3 A). TEST project only; invented content.
// Not run by the cloud session that wrote it (no database there): CI's database job runs it.
//   Purpose: as a player, an entry's provenance is not readable by any way of asking (the table, the campaign's
//   library, the secrets table); as the GM, it is.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

const WHO = 'Written up by a friend of the table';
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Supplement', version: '1' },
  classes: [{ id: 'reed-stalker', name: 'Reed Stalker', blurb: 'Moves unseen in the reeds.', provenance: WHO }],
  // A calendar marked "gmOnly": true that every member still reads, through the campaign's calendars (#596 item 23 review).
  calendars: [{ id: 'fen-reckoning', name: 'Fen reckoning', months: [{ name: 'Thawmonth', days: 28 }], gmOnly: true, provenance: WHO }],
  // One entry of each of the six GM-whole kinds, marked "gmOnly": true, with a provenance: kinds the database keeps from
  // players whole. This guards the reader's GM_WHOLE_KINDS list: if a later migration opens one of them to players (7c-18
  // means to open GM reference panels), the case below fails.
  gmReference: [{ id: 'reed-lore', title: 'Reed lore', entries: [{ heading: 'Crossing', text: 'Keep to the pale reeds.' }], gmOnly: true, provenance: WHO }],
  tables: [{ id: 'fen-sounds', name: 'Fen sounds', dice: 'd6', rows: [{ roll: 1, text: 'A distant croak.' }], gmOnly: true, provenance: WHO }],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '2d8', gmOnly: true, provenance: WHO }],
  treasureTypes: [{ id: 'fen-hoard', name: 'Fen hoard', entries: [], gmOnly: true, provenance: WHO }],
  npcs: [{ id: 'marda-weir', name: 'Marda the weir-keeper', gmOnly: true, provenance: WHO }],
  shops: [{ id: 'eel-stall', name: 'The Eel Stall', gmOnly: true, provenance: WHO }],
});

let packId = '';
beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  const made = await as(world.gm, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("who reads an entry's provenance", () => {
  it('a player reads the class without its provenance, by the table and by the campaign library', async () => {
    const [row] = must(await world.playerA.db.from('library_entries').select('data').eq('pack_id', packId).eq('pack_entry_id', 'reed-stalker'));
    const data = row!.data as Record<string, unknown>;
    expect(data.blurb).toBe('Moves unseen in the reeds.');
    expect(data.provenance).toBeUndefined();
    expect(data.gmOnly).toBeUndefined();
    const library = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { pack_entry_id: string; data: Record<string, unknown> }[];
    const fromLibrary = library.find((e) => e.pack_entry_id === 'reed-stalker');
    expect(fromLibrary?.data.blurb).toBe('Moves unseen in the reeds.');
    expect(JSON.stringify(library)).not.toContain(WHO);
    expect(must(await world.playerA.db.from('library_entry_secrets').select('id').eq('pack_id', packId))).toEqual([]);
  });

  it('a player reads a calendar marked "gmOnly": true without its provenance, through the campaign\'s calendars', async () => {
    // Purpose: a calendar every member reads keeps its provenance hidden even when the pack marks it "gmOnly": true.
    const calendars = must(await world.playerA.db.rpc('campaign_calendars', { campaign: world.campaignId })) as { pack_entry_id: string; data: Record<string, unknown> }[];
    const calendar = calendars.find((c) => c.pack_entry_id === 'fen-reckoning');
    expect(calendar?.data.months).toEqual([{ name: 'Thawmonth', days: 28 }]);
    expect(calendar?.data.provenance).toBeUndefined();
    expect(JSON.stringify(calendars)).not.toContain(WHO);
  });

  it('a player reads nothing of an entry of any of the six GM-whole kinds marked "gmOnly": true, and the GM reads each whole', async () => {
    // Purpose: the kinds in GM_WHOLE_KINDS stay hidden whole from players, provenance included; the GM sees them whole.
    const ids = ['reed-lore', 'fen-sounds', 'bog-lurker', 'fen-hoard', 'marda-weir', 'eel-stall'];
    expect(must(await world.playerA.db.from('library_entries').select('id').eq('pack_id', packId).in('pack_entry_id', ids))).toEqual([]);
    const library = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { pack_entry_id: string }[];
    expect(library.filter((e) => ids.includes(e.pack_entry_id))).toEqual([]);
    expect(JSON.stringify(library)).not.toContain(WHO);
    const mine = must(await world.gm.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', packId).in('pack_entry_id', ids));
    expect(mine.map((r) => r.pack_entry_id).sort()).toEqual(ids.slice().sort());
    for (const row of mine) expect((row.data as Record<string, unknown>).provenance).toBe(WHO);
  });

  it('the GM reads the provenance, through the hidden part', async () => {
    const [secret] = must(await world.gm.db.from('library_entry_secrets').select('data').eq('pack_id', packId));
    expect((secret!.data as Record<string, unknown>).provenance).toBe(WHO);
  });
});
