// Which copy of an item decides whether it is for sale, and so open to the players, when two packs hold it (ticket
// #2066; supabase/migrations/20261226020110_fix_2066_live_copy_opens.sql): a copy its pack no longer has (#316) gives
// way to a live one, whatever the order and whatever the GM's exception, as the app picks it (stack.ts, resolveStack).
// Tests on what the database sends a player, by a plain select and by the campaign's library. Invented names.
//
// Purposes, each a test below:
//   As a player, not allowed: an item whose removed higher copy was for sale and whose live copy is not (the lantern).
//   As a player, allowed: an item whose removed higher copy was not for sale and whose live copy is (the net).
//   The same for both when the GM's exception names the removed copy.
//   As a player, allowed: an item with only a removed copy that was for sale is still read by name (the keg).
//   As a player: with both copies live, the higher one decides (the bell).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let high = '';
let low = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function asGm<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  const done = await runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

async function makePack(name: string, priority: number, sold: Record<string, boolean>) {
  const items = Object.entries(sold).map(([id, forSale]) => ({ id, name: id, category: 'gear', forSale }));
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version: '1' }, items }));
  if (!read.ok) throw new Error(read.message);
  const packId = await asGm(importPack, { pack: read.pack });
  await asGm(attachPack, { campaignId: world.campaignId, packId });
  must(await world.admin.from('campaign_packs').update({ priority }).eq('campaign_id', world.campaignId).eq('pack_id', packId).select('id').single());
  return packId;
}

/** The items a player's device gets, by each of its two reads. */
async function playerReads() {
  const plain = must(await world.playerA.db.from('library_entries').select('pack_entry_id').in('pack_id', [high, low]).eq('kind', 'item')).map((e) => e.pack_entry_id as string);
  const library = ((await loadCampaignEntries(asDb(world.playerA), world.campaignId, [high, low])) ?? []).filter((e) => e.kind === 'item').map((e) => e.packEntryId);
  return [plain, library].map((ids) => [...new Set(ids)].sort());
}
const setException = async (names: string[]) => {
  const attached = must(await world.admin.from('campaign_packs').select('id').eq('campaign_id', world.campaignId).eq('pack_id', high).single());
  must(await world.admin.from('campaign_pack_secrets').upsert({ id: attached.id, campaign_id: world.campaignId, overrides: Object.fromEntries(names.map((n) => [`item:${n}`, true])) }).select('id'));
};

beforeAll(async () => {
  world = await buildWorld();
  low = await makePack('Lower sundries', 1000, { 'fen-lantern': false, 'cast-net': true, 'eel-bell': false });
  high = await makePack('Higher sundries', 1001, { 'fen-lantern': true, 'cast-net': false, 'eel-bell': true, 'old-keg': true });
  must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', high).in('pack_entry_id', ['fen-lantern', 'cast-net', 'old-keg']).select('id'));
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().in('id', [high, low]);
  await tearDownWorld(world);
}, 60_000);

describe('which copy of an item in two packs opens it to the players', () => {
  // The keg has one copy alone, removed; the bell's copies are both live.
  it.each([
    ["by the packs' order", []],
    ["with the GM's exception on the removed copies", ['fen-lantern', 'cast-net']],
  ])('is the live one, %s: a player reads the net, the bell and the keg, never the lantern', async (_how, exceptions) => {
    await setException(exceptions);
    expect(await playerReads()).toEqual([
      ['cast-net', 'eel-bell', 'old-keg'],
      ['cast-net', 'eel-bell', 'old-keg'],
    ]);
  });
});
