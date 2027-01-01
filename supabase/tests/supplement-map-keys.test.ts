// A map's keys as data, the one kept from players filed with the map's hidden fields (F15, sp-16; docs/specs/
// supplement-format.md, Seam 2's key bullet; ticket #312; hard rule 5). No migration (A-3 A): the pack reader
// (src/modules/library/packMaps.ts) puts `keys` in the map's gmOnly list when a key is kept from players, so the split
// as built files the list in the hidden part; a map entry is the GM's whole by kind, so no read rule sends a player any
// part of it. TEST project only; invented content.
//   Purpose: as a player, no key of the map is readable by any way of asking (the table, the campaign's library, the
//   secrets table, the players' map); the stored readable part holds no key and the hidden part holds all three with
//   who may see each; as the GM, all three read back through the app's merged read.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadPackEntries } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { readStoredMapKeys } from '../../src/modules/library/packMaps.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

const KEYS = [
  { n: 1, x: 12, y: 30, label: 'The upper weir', players: true },
  { n: 2, x: 48, y: 22, label: 'The keeper’s hut', players: true },
  { n: 3, x: 80, y: 64, label: 'The drowned shrine of the Reedwife', players: false },
];
const PINS = [{ locationId: 'ew-weirs', x: 37.125, y: 61.875 }];
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { name: 'Eel Weirs', version: '0.1', kind: 'adventure' },
  locations: [{ id: 'ew-weirs', name: 'The eel weirs', type: 'site' }],
  images: [{ id: 'ew-map-weirs', file: 'maps/ew-weirs.webp', type: 'map', title: 'The eel weirs', alt: 'A river bend with three weirs', locationIds: ['ew-weirs'], keys: KEYS, pins: PINS }],
});
const ANY_KEY = /The upper weir|The keeper’s hut|The drowned shrine of the Reedwife/;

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

describe("who reads a map's keys", () => {
  it('a player reads no key, by the table, the campaign library, the secrets table or the players’ map', async () => {
    const fromTable = must(await world.playerA.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', packId));
    expect(fromTable.map((e) => e.pack_entry_id)).not.toContain('ew-map-weirs');
    const fromLibrary = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] }));
    const fromSecrets = must(await world.playerA.db.from('library_entry_secrets').select('data').eq('pack_id', packId));
    const fromPlayersMap = must(await world.playerA.db.rpc('map_for_players', { campaign: world.campaignId }));
    for (const read of [fromTable, fromLibrary, fromSecrets, fromPlayersMap]) expect(JSON.stringify(read)).not.toMatch(ANY_KEY);
  });

  it('the stored readable part holds no key; the hidden part holds all three, each saying who may see it', async () => {
    const [entry] = must(await world.admin.from('library_entries').select('id, data').eq('pack_id', packId).eq('pack_entry_id', 'ew-map-weirs'));
    const data = entry!.data as Record<string, unknown>;
    expect(data.keys).toBeUndefined();
    expect(data.gmOnly).toBeUndefined();
    expect(data.file).toBe('maps/ew-weirs.webp');
    const [secret] = must(await world.admin.from('library_entry_secrets').select('data').eq('id', entry!.id));
    expect((secret!.data as Record<string, unknown>).keys).toEqual(KEYS);
  });

  // Purpose: where a place stands on the GM's map is kept from players too, though the pack marks no pin as hidden (#2389).
  it("a player reads no pin by any way of asking; the hidden part holds it, and the GM's merged read gives it", async () => {
    const reads = [
      must(await world.playerA.db.from('library_entries').select('data').eq('pack_id', packId)),
      must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })),
      must(await world.playerA.db.from('library_entry_secrets').select('data').eq('pack_id', packId)),
      must(await world.playerA.db.rpc('map_for_players', { campaign: world.campaignId })),
    ];
    for (const read of reads) expect(JSON.stringify(read)).not.toMatch(/37\.125|61\.875/);
    const [entry] = must(await world.admin.from('library_entries').select('id, data').eq('pack_id', packId).eq('pack_entry_id', 'ew-map-weirs'));
    expect((entry!.data as Record<string, unknown>).pins).toBeUndefined();
    const [secret] = must(await world.admin.from('library_entry_secrets').select('data').eq('id', entry!.id));
    expect((secret!.data as Record<string, unknown>).pins).toEqual(PINS);
    const map = (await loadPackEntries(asDb(world.gm), packId))?.find((e) => e.packEntryId === 'ew-map-weirs');
    expect((map?.data as Record<string, unknown>).pins).toEqual(PINS);
  });

  it('the GM reads all three keys through the merged read, the hidden one marked', async () => {
    const entries = await loadPackEntries(asDb(world.gm), packId);
    const map = entries?.find((e) => e.kind === 'map' && e.packEntryId === 'ew-map-weirs');
    expect(readStoredMapKeys(map?.data).map((k) => [k.label, k.players])).toEqual(KEYS.map((k) => [k.label, k.players]));
  });
});
