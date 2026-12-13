// Spec magic-tab-read-and-cast, ticket #988 (RC-10, the database part; sitting B, B2; hard rule 5): an item's abilities
// with uses (`abilities`) stay off the face of an item that starts unidentified or cursed until the GM tells them, one by
// one. Tests on what the database sends, never on what a screen draws.
// TEST project or a local slot only; invented names (the Horn of the Fen Warden, a Dented horn, a Reed lantern).
//
// Purposes, each a test below:
//   As a player, not allowed: neither the holder's nor another player's read of an unidentified horn (its line, the
//     campaign library's face of its entry, and the log's lines of it) carries its abilities.
//   As the GM, allowed: the GM's library read of the horn carries both abilities whole.
//   The GM's Reveal of one ability ("ability:1") lays that one ability, and no other, onto the told line; another line of
//     the same horn, on another character, still carries none.
//   An item whose only magic is its abilities, in a plain category (the horn), is magic (Francis's ⚑, 2026-12-13):
//     telling one of its abilities tells "That it's magic" too.
//   As a player, allowed: an identified item's line and library entry keep their abilities, for its holder, so the test
//     can't pass on a pack whose abilities never arrived.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, tellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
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

const MIST = { name: 'Call the mist', note: 'A fog bank rolls out thirty paces.', uses: { count: 1, per: 'day' } };
const REEDS = { name: 'Still the reeds', note: 'Nothing in the reeds stirs for a turn.', uses: { count: 2, per: 'day' } };
const GLOW = { name: 'Kindle the wick', note: 'Lights without flint.', uses: { count: 3, per: 'day' } };
const HORN_SECRETS = /Call the mist|fog bank|Still the reeds|reeds stirs|Fen Warden/;

let packId = '';
const lineIds = new Map<string, string>();
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const libraryOf = async (person: Person) => (await loadCampaignEntries(asDb(person), world.campaignId)) ?? [];

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Stillwater horns' },
      rulesSets: [
        {
          id: 'fen-horn-rules',
          name: 'Fen horn rules',
          itemCategories: [
            { id: 'horn', name: 'Horns', singular: 'Horn', unidentified: true },
            { id: 'gear', name: 'Gear' },
          ],
        },
      ],
      items: [
        { id: 'horn-04', name: 'Horn of the Fen Warden', category: 'horn', appearsAs: 'Dented horn', abilities: [MIST, REEDS] },
        { id: 'reed-lantern', name: 'Reed lantern', category: 'gear', abilities: [GLOW] },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const entryOf = async (item: string) => must(await world.gm.db.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', item))[0]!.id as string;
  for (const [key, item, carrier] of [['wren-horn', 'horn-04', wren], ['ash-horn', 'horn-04', ash], ['wren-lantern', 'reed-lantern', wren]] as const) {
    const line = await ok(
      as(world.gm, addItem, {
        carrier: carrier(),
        item: { libraryEntryId: await entryOf(item), name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
        qty: 1,
        howGot: 'found',
      }),
    );
    lineIds.set(key, line.id);
  }
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('RC-10: an unidentified item’s abilities stay off its face until told', () => {
  it('as a player, not allowed: neither the holder nor another player reads the horn’s abilities on its line, its library face or its log lines', async () => {
    for (const person of [world.playerA, world.playerB]) {
      for (const key of ['wren-horn', 'ash-horn']) {
        const line = await lineRow(person, lineIds.get(key)!);
        expect(line).toMatchObject({ identified: false, name: 'Dented horn' });
        expect(line.item_data).not.toHaveProperty('abilities');
        const events = must(await person.db.from('events').select('before, after').eq('target_id', lineIds.get(key)!));
        expect(JSON.stringify(events)).not.toMatch(HORN_SECRETS);
      }
      const entry = (await libraryOf(person)).find((e) => e.packEntryId === 'horn-04');
      expect(entry).toMatchObject({ name: 'Dented horn' });
      expect(entry!.data).not.toHaveProperty('abilities');
      expect(JSON.stringify(await libraryOf(person))).not.toMatch(HORN_SECRETS);
    }
  });

  it('as the GM, allowed: the GM’s library entry of the horn carries both abilities whole', async () => {
    const entry = (await libraryOf(world.gm)).find((e) => e.packEntryId === 'horn-04');
    expect(entry?.data).toMatchObject({ abilities: [MIST, REEDS] });
  });

  it('the GM’s Reveal of one ability lays that one, and no other, on the told line only', async () => {
    const carried = await lineRow(world.gm, lineIds.get('wren-horn')!);
    await ok(as(world.gm, tellItem, { line: { id: carried.id as string, carrier: wren() }, fact: 'ability:1' }));
    const told = await lineRow(world.playerA, lineIds.get('wren-horn')!);
    expect(told.item_data).toMatchObject({ abilities: [REEDS] });
    expect(told.revealed_fields).toContain('ability:1');
    expect(told).toMatchObject({ identified: false, name: 'Dented horn' });
    expect(JSON.stringify(told)).not.toMatch(/Call the mist|fog bank|Fen Warden/);
    for (const person of [world.playerA, world.playerB]) {
      const other = await lineRow(person, lineIds.get('ash-horn')!);
      expect(other.item_data).not.toHaveProperty('abilities');
      expect(JSON.stringify(other)).not.toMatch(HORN_SECRETS);
    }
  });

  it.fails('an item whose only magic is its abilities, in a plain category, is magic: telling an ability tells "That it’s magic" too', async () => {
    const carried = await lineRow(world.gm, lineIds.get('ash-horn')!);
    expect(carried.revealed_fields).toEqual([]);
    await ok(as(world.gm, tellItem, { line: { id: carried.id as string, carrier: ash() }, fact: 'ability:0' }));
    const told = await lineRow(world.playerB, lineIds.get('ash-horn')!);
    expect(told.revealed_fields).toEqual(['magic', 'ability:0']);
    expect(told.item_data).toMatchObject({ abilities: [MIST] });
    expect(told).toMatchObject({ identified: false, name: 'Dented horn' });
  });

  it('as a player, allowed: an identified lantern keeps its abilities on its holder’s line and in the library', async () => {
    const line = await lineRow(world.playerA, lineIds.get('wren-lantern')!);
    expect(line).toMatchObject({ identified: true, name: 'Reed lantern' });
    expect(line.item_data).toMatchObject({ abilities: [GLOW] });
    const entry = (await libraryOf(world.playerA)).find((e) => e.packEntryId === 'reed-lantern');
    expect(entry?.data).toMatchObject({ abilities: [GLOW] });
  });
});
