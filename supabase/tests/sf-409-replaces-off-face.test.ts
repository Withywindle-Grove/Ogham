// Spec setting-format A-D12a (#409; ruling lb-28, hard rule 5): while an item is hidden (unidentified or cursed, not
// yet revealed) a player's copy of it carries no `replaces`, so the old id it lists, which can name its truth, never
// reaches a player's device. Tests on what the database sends, never on what a screen draws.
// TEST project only; invented names (the Ring of the Reedwife, a Bronze ring, a Grey edge, a reed lamp).
//
// Purposes, each a test below:
//   As a player, not allowed: neither the holder's nor another player's read of an unidentified ring or a cursed blade
//     (its line, and the campaign library's face of its entry) carries `replaces`.
//   As a player, allowed: a plain item's line and library entry keep their `replaces`, so the test can't pass on a pack
//     whose `replaces` never arrived.
//   As the GM, allowed: the GM's library read of the hidden ring and the cursed blade carries `replaces`.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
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
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

let packId = '';
const entryIds = new Map<string, string>();
const lineIds = new Map<string, string>();
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const libraryOf = async (person: Person) => (await loadCampaignEntries(asDb(person), world.campaignId)) ?? [];
const ITEMS = ['ring-07', 'weapon-03', 'reed-lamp'] as const;

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Stillwater' },
      rulesSets: [
        {
          id: 'fen-rules',
          name: 'Fen rules',
          itemCategories: [
            { id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true },
            { id: 'weapon', name: 'Weapons' },
            { id: 'gear', name: 'Gear' },
          ],
        },
      ],
      items: [
        { id: 'ring-07', name: 'Ring of the Reedwife', category: 'ring', appearsAs: 'Bronze ring', replaces: ['ring-of-the-reedwife'] },
        { id: 'weapon-03', name: 'Sorrow blade', category: 'weapon', appearsAs: 'Grey edge', cursed: true, replaces: ['sorrow-blade'] },
        { id: 'reed-lamp', name: 'Reed lamp', category: 'gear', replaces: ['old-reed-lamp'] },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  for (const item of ITEMS) {
    const entryId = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', item))[0]!.id as string;
    entryIds.set(item, entryId);
    const line = await ok(
      as(world.gm, addItem, {
        carrier: wren(),
        item: { libraryEntryId: entryId, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
        qty: 1,
        howGot: 'found',
      }),
    );
    lineIds.set(item, line.id);
  }
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('A-D12a: replaces stays off a hidden item’s player copy', () => {
  it('as a player, not allowed: neither the holder nor another player reads replaces on a hidden item’s line or library face', async () => {
    for (const person of [world.playerA, world.playerB]) {
      const library = await libraryOf(person);
      for (const [item, face] of [['ring-07', 'Bronze ring'], ['weapon-03', 'Grey edge']] as const) {
        const line = await lineRow(person, lineIds.get(item)!);
        expect(line).toMatchObject({ identified: false, name: face });
        expect(line.item_data).not.toHaveProperty('replaces');
        const entry = library.find((e) => e.packEntryId === item);
        expect(entry).toMatchObject({ name: face });
        expect(entry!.data).not.toHaveProperty('replaces');
      }
      expect(JSON.stringify(library)).not.toMatch(/reedwife|sorrow/i);
    }
  });

  it('as a player, allowed: a plain item keeps its replaces on the line and the library entry', async () => {
    for (const person of [world.playerA, world.playerB]) {
      const line = await lineRow(person, lineIds.get('reed-lamp')!);
      expect(line.item_data).toMatchObject({ replaces: ['old-reed-lamp'] });
      const entry = (await libraryOf(person)).find((e) => e.packEntryId === 'reed-lamp');
      expect(entry?.data).toMatchObject({ replaces: ['old-reed-lamp'] });
    }
  });

  it('as the GM, allowed: the GM’s library entries of the hidden ring and the cursed blade carry replaces', async () => {
    const library = await libraryOf(world.gm);
    expect(library.find((e) => e.packEntryId === 'ring-07')?.data).toMatchObject({ replaces: ['ring-of-the-reedwife'] });
    expect(library.find((e) => e.packEntryId === 'weapon-03')?.data).toMatchObject({ replaces: ['sorrow-blade'] });
  });
});
