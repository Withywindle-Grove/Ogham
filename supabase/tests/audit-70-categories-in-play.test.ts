// Which item categories start unidentified (07, itemCategories; hard rule 5; migration
// 20261225160000_audit_70_categories_in_play.sql): the database reads the campaign's rules sets as the campaign plays
// them, as the GM's screens do. Tests on what the database stores and sends, never on what a screen draws. Invented
// names (the Mire draught, the Glass salve, the Heron charm).
//
// Purposes, each a test below:
//   As a player, not allowed: a category marked by an option in play. The GM hands the draught out: the line, the
//     campaign's library and the log hold its face and nothing of its truth.
//   As a player, not allowed: a category marked in a list the rules set keeps for the GM. The same for the salve.
//   As a player, allowed: a category whose mark an option in play takes off. The charm is stored identified, under its
//     own name.
//   As the GM, allowed: the GM's library reads every true name.
//   As a player, not allowed: a category marked under a key of several choices, while any one of them is in play (the
//     Fen resin); with none of them, it is not marked.
//   A rules set that needs an option marks its category (the Ferry token's) only while that option is on.
//   With the option off, the marks are the other way round: the draught is stored identified, the charm as its face.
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
let packId = '';
const entries: Record<string, string> = {};
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;

async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const asGm = async <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => ok(runCommand(registry, asDb(world.gm), await userOf(world.gm), command, input));

const ITEMS = [
  { id: 'mire-draught', name: 'Mire draught', category: 'draught', appearsAs: 'Cloudy bottle', description: 'Whoever drinks it walks on mud.' },
  { id: 'glass-salve', name: 'Glass salve', category: 'salve', appearsAs: 'Jar of grease', description: 'It closes a cut in one night.' },
  { id: 'heron-charm', name: 'Heron charm', category: 'charm', appearsAs: 'Bent feather', description: 'It warns of deep water.' },
  { id: 'ferry-token', name: 'Ferry token', category: 'token', appearsAs: 'Clay disc', description: 'It pays for one crossing.' },
  { id: 'fen-resin', name: 'Fen resin', category: 'resin', appearsAs: 'Sticky lump', description: 'It burns under water.' },
];
const RESIN_TRUTH = /Fen resin|burns under water/;
const DRAUGHT_TRUTH = /Mire draught|walks on mud/;
const SALVE_TRUTH = /Glass salve|closes a cut/;
const CHARM_TRUTH = /Heron charm|deep water/;

const carrier = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const choose = async (sealed: 'on' | 'strict' | 'off') =>
  must(await world.admin.from('campaign_packs').update({ option_choices: { 'sealed-goods': sealed } }).eq('campaign_id', world.campaignId).eq('pack_id', packId).select('pack_id'));
const handOut = async (key: string) =>
  asGm(addItem, {
    carrier: carrier(),
    item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });

/** What a player's device can get of one line and its entry: the line, the campaign's library, a plain select, the log. */
async function playerReads(person: Person, key: string, lineId: string) {
  const line = must(await person.db.from('inventory_lines').select('*').eq('id', lineId))[0]!;
  const library = ((await loadCampaignEntries(asDb(person), world.campaignId, [packId])) ?? []).filter((e) => e.packEntryId === key);
  const plain = must(await person.db.from('library_entries').select('*').eq('id', entries[key]!));
  const log = must(await person.db.from('events').select('*').eq('target_id', lineId));
  return { line, all: JSON.stringify({ line, library, plain, log }) };
}

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Mirefen Sundries' },
      options: [{ id: 'sealed-goods', name: 'Sealed goods', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'strict', name: 'Strict' }, { id: 'off', name: 'Off' }] }],
      rulesSets: [
        {
          id: 'sundries-rules',
          name: 'Sundries rules',
          itemCategories: [
            { id: 'draught', name: 'Draughts', singular: 'Draught' },
            { id: 'charm', name: 'Charms', singular: 'Charm', unidentified: true },
          ],
          byOption: {
            'sealed-goods=on': {
              itemCategories: [
                { id: 'draught', name: 'Draughts', singular: 'Draught', unidentified: true },
                { id: 'charm', name: 'Charms', singular: 'Charm' },
              ],
            },
          },
        },
        {
          id: 'resin-rules',
          name: 'Resin rules',
          itemCategories: [{ id: 'resin', name: 'Resins', singular: 'Resin' }],
          byOption: { 'sealed-goods=strict, sealed-goods=on': { itemCategories: [{ id: 'resin', name: 'Resins', singular: 'Resin', unidentified: true }] } },
        },
        { id: 'token-rules', name: 'Token rules', option: 'sealed-goods', itemCategories: [{ id: 'token', name: 'Tokens', singular: 'Token', unidentified: true }] },
        { id: 'kept-rules', name: 'Kept rules', itemCategories: [{ id: 'salve', name: 'Salves', singular: 'Salve', unidentified: true }], gmOnly: ['itemCategories'] },
      ],
      items: ITEMS,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await asGm(importPack, { pack: read.pack });
  await asGm(attachPack, { campaignId: world.campaignId, packId });
  for (const e of must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item'))) {
    entries[e.pack_entry_id as string] = e.id as string;
  }
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the categories that start unidentified, as the campaign plays its rules sets', () => {
  it('a category marked by an option in play: a player reads the face only', async () => {
    await choose('on');
    const line = await handOut('mire-draught');
    for (const person of [world.playerA, world.playerB]) {
      const reads = await playerReads(person, 'mire-draught', line.id);
      expect(reads.line).toMatchObject({ name: 'Cloudy bottle', identified: false });
      expect(reads.all).not.toMatch(DRAUGHT_TRUTH);
    }
  });

  it('a category marked in a list the rules set keeps for the GM: a player reads the face only', async () => {
    await choose('on');
    const line = await handOut('glass-salve');
    for (const person of [world.playerA, world.playerB]) {
      const reads = await playerReads(person, 'glass-salve', line.id);
      expect(reads.line).toMatchObject({ name: 'Jar of grease', identified: false });
      expect(reads.all).not.toMatch(SALVE_TRUTH);
    }
  });

  it('a category whose mark an option in play takes off: the item is stored identified', async () => {
    await choose('on');
    const line = await handOut('heron-charm');
    const reads = await playerReads(world.playerA, 'heron-charm', line.id);
    expect(reads.line).toMatchObject({ name: 'Heron charm', identified: true });
    expect(reads.all).toMatch(CHARM_TRUTH);
  });

  it('the GM reads every true name', async () => {
    await choose('on');
    const library = (await loadCampaignEntries(asDb(world.gm), world.campaignId, [packId])) ?? [];
    expect(library.filter((e) => e.kind === 'item').map((e) => e.name).sort()).toEqual(['Fen resin', 'Ferry token','Glass salve', 'Heron charm', 'Mire draught']);
  });

  it.each(['on', 'strict'] as const)('a category marked under a key of several choices, with %s in play: a player reads the face only', async (choice) => {
    await choose(choice);
    const line = await handOut('fen-resin');
    const reads = await playerReads(world.playerB, 'fen-resin', line.id);
    expect(reads.line).toMatchObject({ name: 'Sticky lump', identified: false });
    expect(reads.all).not.toMatch(RESIN_TRUTH);
  });

  it('with none of the choices its key names, the category is not marked', async () => {
    await choose('off');
    const line = await handOut('fen-resin');
    expect((await playerReads(world.playerA, 'fen-resin', line.id)).line).toMatchObject({ name: 'Fen resin', identified: true });
  });

  it('a rules set that needs an option marks its category only while that option is on', async () => {
    await choose('on');
    const shut = await handOut('ferry-token');
    expect((await playerReads(world.playerA, 'ferry-token', shut.id)).line).toMatchObject({ name: 'Clay disc', identified: false });
    await choose('off');
    const open = await handOut('ferry-token');
    expect((await playerReads(world.playerA, 'ferry-token', open.id)).line).toMatchObject({ name: 'Ferry token', identified: true });
  });

  it('with the option off, the marks are the other way round', async () => {
    await choose('off');
    const draught = await handOut('mire-draught');
    expect((await playerReads(world.playerA, 'mire-draught', draught.id)).line).toMatchObject({ name: 'Mire draught', identified: true });
    const charm = await handOut('heron-charm');
    const reads = await playerReads(world.playerB, 'heron-charm', charm.id);
    expect(reads.line).toMatchObject({ name: 'Bent feather', identified: false });
    expect(reads.all).not.toMatch(CHARM_TRUTH);
  });
});
