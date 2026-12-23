// The GM's exceptions a player reads follow the entry (public.campaign_exceptions; A4, ruled 2026-10-29; hard rule 5;
// migration 20261225170000_audit_82_exceptions_follow_the_entry.sql). Tests on what the database sends. Invented names:
// two packs hold the same things, so the GM can prefer one pack's copy of each.
//
// Purposes, each a test below:
//   As a player, not allowed: the exception for an item that starts unidentified, known to the party, holds no true name;
//     its key is there, so the device picks the same copy.
//   As a player, not allowed: the exception for a condition with a secret part is not there at all, by id or by name.
//   As a player, allowed: the exceptions for a plain item and a plain condition, with the names players read.
//   As a player, not allowed: the words stored with an exception are never sent; the entry's own name is.
//   As the GM, allowed: the GM reads every exception as stored. An outsider reads none.
//   The app picks the same copy of the unidentified item on the player's device as on the GM's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries, loadCampaignPacks, preferEntry } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { resolveStack } from '../../src/modules/library/stack.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let lower = '';
let upper = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function asGm<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), await userOf(world.gm), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const packNamed = (name: string) => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name },
      rulesSets: [{ id: 'fen-rules', name: 'Fen rules', itemCategories: [{ id: 'band', name: 'Bands', singular: 'Band', unidentified: true }] }],
      items: [
        { id: 'item-07', name: 'Ring of the ember heron', category: 'band', appearsAs: 'Plain ring' },
        { id: 'reed-rope', name: 'Reed rope', category: 'gear' },
      ],
      conditions: [
        { id: 'marsh-rot', name: 'Marsh rot', appearsAs: 'Pale', notes: 'It spreads by touch.', gmOnly: ['name', 'notes'] },
        { id: 'soaked', name: 'Soaked', notes: 'Wet through.' },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

const PREFERRED: [string, string][] = [
  ['item:item-07', 'Ring of the ember heron'],
  ['item:reed-rope', 'An old name of the rope'],
  ['condition:marsh-rot', 'Marsh rot'],
  ['condition:soaked', 'Soaked'],
];

const exceptionsOf = async (person: Person) =>
  Object.assign({}, ...(must(await person.db.rpc('campaign_exceptions', { campaign: world.campaignId })) as { overrides: Record<string, string> }[]).map((row) => row.overrides)) as Record<string, string>;

beforeAll(async () => {
  world = await buildWorld();
  lower = await asGm(importPack, { pack: packNamed('Fen Goods') });
  upper = await asGm(importPack, { pack: packNamed('River Goods') });
  await asGm(attachPack, { campaignId: world.campaignId, packId: lower });
  await asGm(attachPack, { campaignId: world.campaignId, packId: upper });
  // The pack that loses by the stack's order is the one the GM prefers.
  const packs = (await loadCampaignPacks(asDb(world.gm), world.campaignId))!;
  const last = [...packs].filter((p) => p.packId === lower || p.packId === upper).sort((a, b) => a.priority - b.priority)[0]!;
  for (const [key, name] of PREFERRED) await asGm(preferEntry, { campaignId: world.campaignId, key, name, campaignPackId: last.id });
  const ring = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', last.packId).eq('pack_entry_id', 'item-07').single());
  const carrier: CarrierRef = { campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false };
  await asGm(addItem, { carrier, item: { libraryEntryId: ring.id as string, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("a player's exceptions follow the entry", () => {
  it('an item that starts unidentified: the key, and no true name', async () => {
    for (const person of [world.playerA, world.playerB]) {
      const seen = await exceptionsOf(person);
      expect(seen['item:item-07']).toBe('');
      expect(JSON.stringify(seen)).not.toContain('ember heron');
    }
  });

  it('a condition with a secret part: no key and no name', async () => {
    for (const person of [world.playerA, world.playerB]) {
      expect(JSON.stringify(await exceptionsOf(person))).not.toMatch(/marsh-rot|Marsh rot/);
    }
  });

  it('a plain item and a plain condition: their keys, with the names players read, not the words stored', async () => {
    const seen = await exceptionsOf(world.playerB);
    expect(seen).toEqual({ 'item:item-07': '', 'item:reed-rope': 'Reed rope', 'condition:soaked': 'Soaked' });
  });

  it('the GM reads every exception as stored; an outsider none', async () => {
    expect(await exceptionsOf(world.gm)).toEqual(Object.fromEntries(PREFERRED));
    expect(await exceptionsOf(world.outsider)).toEqual({});
  });

  it("the player's device picks the same copy of the item as the GM's", async () => {
    const winner = async (person: Person) => {
      const packs = (await loadCampaignPacks(asDb(person), world.campaignId))!;
      const entries = (await loadCampaignEntries(asDb(person), world.campaignId))!;
      return resolveStack(entries, packs).find((e) => e.kind === 'item' && e.packEntryId === 'item-07')?.packId;
    };
    const gms = await winner(world.gm);
    expect(gms).toBeDefined();
    expect(await winner(world.playerA)).toBe(gms);
  });
});
