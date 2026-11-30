// A table row's treasure and a held thing keep their hidden part for the GM, and never reach a player (F7, F1's rest;
// docs/specs/supplement-format.md, Seam 2's hidden-part bullet; ticket #308; hard rule 5). No migration (A-3 A): a
// table and a person are the GM's whole, by kind, so the read rules as built keep every row and every held line from
// players; a table opened to players (fs-1) loses its rows' magic item, worth and item id in the pack reader
// (src/modules/library/packFile.ts), since the split takes an entry's own fields only. TEST project only; invented
// content.
//   Purpose: as a player, a GM-only encounter table's treasure truth, an open table's treasure truth, worth and item,
//   and a held thing's truth are not readable by any way of asking (the table, the campaign's library, the secrets
//   table); the open table itself still is. As the GM, the GM-only table's and the held thing's truth are.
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

const DAGGER_MAKER = 'Forged by the Reedwife of the lower fen';
const OPEN_MAKER = 'Cast by the bell-founder of the drowned quay';
const KEYS_MAKER = 'Made by the lock-witch of the quay';
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { name: 'Fen Meetings', version: '0.1', kind: 'adventure' },
  items: [{ id: 'fm-iron-keys', name: 'Iron keys' }],
  locations: [{ id: 'fm-gate', name: 'The reed gate', type: 'area' }],
  tables: [
    {
      id: 'fm-meetings',
      name: 'Fen meetings',
      die: 'd6',
      rows: [{ min: 1, max: 6, result: 'A Bog lurker, gnawing a curved green dagger', treasure: [{ text: 'A curved green dagger', value: { heron: 12 }, valueOf: 'lot', magicItem: { name: 'Fang of the Reedwife', text: `${DAGGER_MAKER}; it never rusts in water.` } }] }],
    },
    {
      id: 'fm-finds',
      name: 'Fen finds',
      die: 'd4',
      gmOnly: false,
      rows: [{ min: 1, max: 4, result: 'A bell', treasure: [{ text: 'A small green bell', qty: 1, itemId: 'fm-drowned-quay-bell', value: { heron: 77 }, magicItem: { name: 'Bell of the Drowned Quay', text: `${OPEN_MAKER}; it rings under water.` } }] }],
    },
  ],
  npcs: [{ id: 'fm-guard', name: 'The gate guard', locationId: 'fm-gate', holds: [{ itemId: 'fm-iron-keys', qty: 2, note: 'On his belt', magicItem: { name: 'Keys of the Drowned Door', text: `${KEYS_MAKER}; they open any door under water.` } }] }],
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

const fromTable = async (person: Person) => must(await person.db.from('library_entries').select('kind, pack_entry_id, data').eq('pack_id', packId)) as { kind: string; pack_entry_id: string; data: Record<string, unknown> }[];
const fromLibrary = async (person: Person) => must(await person.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { kind: string; pack_entry_id: string; data: Record<string, unknown> }[];
const SECRETS = new RegExp(`${DAGGER_MAKER}|${OPEN_MAKER}|${KEYS_MAKER}|Fang of the Reedwife|Bell of the Drowned Quay|Keys of the Drowned Door|"heron"|fm-drowned-quay-bell`);

describe("who reads a row's treasure and a held thing's hidden part", () => {
  it('a player reads the open table without its truth, worth or item, and nothing of the GM-only table or the guard', async () => {
    for (const read of [await fromTable(world.playerA), await fromLibrary(world.playerA)]) {
      expect(read.map((e) => e.pack_entry_id)).not.toContain('fm-meetings');
      expect(read.map((e) => e.pack_entry_id)).not.toContain('fm-guard');
      const open = read.find((e) => e.pack_entry_id === 'fm-finds');
      expect((open?.data.rows as { treasure: unknown[] }[])[0]!.treasure).toEqual([{ text: 'A small green bell', qty: 1 }]);
      expect(JSON.stringify(read)).not.toMatch(SECRETS);
    }
    expect(JSON.stringify(must(await world.playerA.db.from('library_entry_secrets').select('data').eq('pack_id', packId)))).not.toMatch(SECRETS);
  });

  it("the GM reads the encounter row's treasure truth and the guard's held truth", async () => {
    const read = await fromTable(world.gm);
    const meetings = read.find((e) => e.pack_entry_id === 'fm-meetings')!;
    const [dagger] = (meetings.data.rows as { treasure: Record<string, unknown>[] }[])[0]!.treasure;
    expect(dagger).toMatchObject({ value: { heron: 12 }, valueOf: 'lot', magicItem: { name: 'Fang of the Reedwife' } });
    expect(JSON.stringify(dagger)).toContain(DAGGER_MAKER);
    const guard = read.find((e) => e.pack_entry_id === 'fm-guard')!;
    expect(JSON.stringify(guard.data.holds)).toContain(KEYS_MAKER);
    expect(JSON.stringify(await fromLibrary(world.gm))).toContain(KEYS_MAKER);
  });
});
