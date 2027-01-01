// Adventure format B4 (#375; docs/specs/adventure-format.md, "An item that starts unidentified by itself", Testing
// Decisions seam 2; ⚑ B-3 ruled A at sitting B, 2026-12-01; hard rule 5): an item's own `startsUnidentified` decides
// over its category, a curse decides over both, and a player never reads the field. Tests on what the database sends,
// never on what a screen draws. TEST project only; invented names (the Ash-glass lens, the Reed whistle, the Bog-iron
// ring).
//
// Purposes, each a test below:
//   As a player, not allowed: the "Ash-glass lens", `startsUnidentified: true` in a plain category, reaches a player
//     only as its face ("Smoky lens"): its line, the campaign library and a plain select hold none of its true name or
//     words, and no `startsUnidentified`.
//   As a player, allowed: the "Reed whistle", `startsUnidentified: false` in a category marked unidentified, arrives
//     named, with its own words; neither its line nor the library nor a plain select carries `startsUnidentified`.
//   As a player, not allowed: the cursed "Bog-iron ring", `startsUnidentified: false`, is still its face.
//   As the GM, allowed: the GM's library reads each item's true name and its `startsUnidentified`.
//   A patch through a category follows each item's own value: one through the plain category of the lens (changing
//     what its face hides) is the GM's alone; one through the unidentified category of the whistle reaches players.
//   As a player, not allowed: a patch that changes an item's `startsUnidentified` is the GM's alone.
//   As a player, not allowed (#453): a patch through the plain category of the cursed "Peat-black brooch" is the GM's
//     alone; it follows the item's own hidden state. So is one through the plain category of the "Fen-rot awl", which a
//     negative magic bonus hides.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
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

const ITEMS = [
  {
    id: 'lens-01',
    name: 'Ash-glass lens',
    category: 'trinket',
    appearsAs: 'Smoky lens',
    description: 'Through it the ash-ghosts of the burned mill can be seen.',
    startsUnidentified: true,
  },
  {
    id: 'whistle-01',
    name: 'Reed whistle',
    category: 'curio',
    appearsAs: 'Hollow reed',
    description: 'Calls the marsh herons to its player.',
    startsUnidentified: false,
  },
  {
    id: 'band-01',
    name: 'Bog-iron ring',
    category: 'band',
    appearsAs: 'Dark ring',
    description: 'Tightens when its wearer lies.',
    cursed: true,
    startsUnidentified: false,
    gmOnly: ['cursed'],
  },
  // #453: a cursed item alone in a plain category, with no startsUnidentified of its own: masked by its curse.
  {
    id: 'brooch-01',
    name: 'Peat-black brooch',
    category: 'pin',
    appearsAs: 'Dull brooch',
    description: 'Its wearer cannot leave the fen.',
    cursed: true,
    gmOnly: ['cursed'],
  },
  // #453: as the brooch, but masked by its negative magic bonus, with no `cursed` of its own.
  {
    id: 'awl-01',
    name: 'Fen-rot awl',
    category: 'awl',
    appearsAs: 'Dull awl',
    description: 'It turns in the hand.',
    weapon: { damage: '1d4', magicBonus: -1 },
  },
];
const LENS_TRUTH = /Ash-glass|ash-ghosts/;
const RING_TRUTH = /Bog-iron|Tightens/;

let packId = '';
const entries: Record<string, string> = {};
const lines: Record<string, InventoryLine> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const libraryOf = async (person: Person) => (await loadCampaignEntries(asDb(person), world.campaignId, [packId])) ?? [];
const plainOf = async (person: Person) => must(await person.db.from('library_entries').select('*').eq('pack_id', packId));

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Mirefen Curios' },
      rulesSets: [
        {
          id: 'mirefen-rules',
          name: 'Mirefen rules',
          itemCategories: [
            { id: 'trinket', name: 'Trinkets', singular: 'Trinket' },
            { id: 'curio', name: 'Curios', singular: 'Curio', unidentified: true },
            { id: 'band', name: 'Bands', singular: 'Band', unidentified: true },
            { id: 'pin', name: 'Pins', singular: 'Pin' },
            { id: 'awl', name: 'Awls', singular: 'Awl' },
          ],
        },
      ],
      items: ITEMS,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  for (const e of must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item'))) {
    entries[e.pack_entry_id as string] = e.id as string;
  }
  // Each item handed to Wren by the GM, so every player knows it (the library and patches follow what is known).
  for (const item of ITEMS) {
    lines[item.id] = await ok(
      as(world.gm, addItem, {
        carrier: wren(),
        item: { libraryEntryId: entries[item.id]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
        qty: 1,
        howGot: 'found',
      }),
    );
  }
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('#375: an item that starts unidentified by itself', () => {
  it('as a player, not allowed: the Ash-glass lens (true, in a plain category) reaches a player only as its face', async () => {
    for (const person of [world.playerA, world.playerB]) {
      const line = await lineRow(person, lines['lens-01']!.id);
      expect(line).toMatchObject({ identified: false, name: 'Smoky lens' });
      const face = (await libraryOf(person)).find((e) => e.packEntryId === 'lens-01');
      expect(face).toMatchObject({ name: 'Smoky lens' });
      const plain = (await plainOf(person)).find((e) => e.pack_entry_id === 'lens-01');
      expect(plain).toBeUndefined();
      expect(JSON.stringify({ line, face })).not.toMatch(LENS_TRUTH);
      expect(JSON.stringify({ line, face })).not.toContain('startsUnidentified');
    }
  });

  it('as a player, allowed: the Reed whistle (false, in a category marked unidentified) arrives named, without the field', async () => {
    for (const person of [world.playerA, world.playerB]) {
      const line = await lineRow(person, lines['whistle-01']!.id);
      expect(line).toMatchObject({ identified: true, name: 'Reed whistle' });
      expect(line.item_data).toMatchObject({ description: 'Calls the marsh herons to its player.' });
      const entry = (await libraryOf(person)).find((e) => e.packEntryId === 'whistle-01');
      expect(entry).toMatchObject({ name: 'Reed whistle' });
      const plain = (await plainOf(person)).find((e) => e.pack_entry_id === 'whistle-01');
      expect(plain).toMatchObject({ name: 'Reed whistle' });
      expect(JSON.stringify({ line, entry, plain })).not.toContain('startsUnidentified');
    }
  });

  it('as a player, not allowed: the cursed Bog-iron ring (false) is still its face', async () => {
    for (const person of [world.playerA, world.playerB]) {
      const line = await lineRow(person, lines['band-01']!.id);
      expect(line).toMatchObject({ identified: false, name: 'Dark ring' });
      const face = (await libraryOf(person)).find((e) => e.packEntryId === 'band-01');
      expect(face).toMatchObject({ name: 'Dark ring' });
      expect((await plainOf(person)).find((e) => e.pack_entry_id === 'band-01')).toBeUndefined();
      expect(JSON.stringify({ line, face })).not.toMatch(RING_TRUTH);
      expect(JSON.stringify({ line, face })).not.toContain('startsUnidentified');
    }
  });

  it('as the GM, allowed: the GM reads each true name and its startsUnidentified', async () => {
    const library = await libraryOf(world.gm);
    expect(library.find((e) => e.packEntryId === 'lens-01')).toMatchObject({ name: 'Ash-glass lens', data: { startsUnidentified: true } });
    expect(library.find((e) => e.packEntryId === 'whistle-01')).toMatchObject({ name: 'Reed whistle', data: { startsUnidentified: false } });
    expect(library.find((e) => e.packEntryId === 'band-01')).toMatchObject({ name: 'Bog-iron ring', data: { startsUnidentified: false, cursed: true } });
  });

  // Purpose: a patch that targets items through a category follows each item's own value (private.is_masked): through
  // the lens's plain category it is the GM's, as no identified item of it is known (#461); through the whistle's unidentified category it reaches players; and a
  // patch that changes an item's startsUnidentified is the GM's alone.
  it('a patch through a category follows the item’s own value; a patch on startsUnidentified is the GM’s', async () => {
    must(
      await world.admin
        .from('library_entries')
        .insert([
          { pack_id: packId, kind: 'patch', pack_entry_id: 'trinkets-told', name: 'Trinkets told', data: { match: { kind: 'item', category: 'trinket' }, change: { description: 'Shows the mill as it burned.' } } },
          { pack_id: packId, kind: 'patch', pack_entry_id: 'curios-told', name: 'Curios told', data: { match: { kind: 'item', category: 'curio' }, change: { description: 'Calls every heron in earshot.' } } },
          // A path the whistle's line does not hold (it has no source), so no line has told it: only the item's own
          // `false` lets this patch reach players (before #375 the category alone made it the GM's).
          { pack_id: packId, kind: 'patch', pack_entry_id: 'curios-sourced', name: 'Curios sourced', data: { match: { kind: 'item', category: 'curio' }, change: { source: 'Mirefen, p. 3' } } },
          { pack_id: packId, kind: 'patch', pack_entry_id: 'whistle-hidden', name: 'Whistle hidden', data: { match: { kind: 'item', ids: ['whistle-01'] }, change: { startsUnidentified: { set: true } } } },
        ])
        .select('id'),
    );
    const patchesFor = async (person: Person) => {
      const library = must(await person.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { kind: string; pack_entry_id: string }[];
      const plain = must(await person.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('kind', 'patch')).map((e) => e.pack_entry_id as string);
      return { library: library.filter((e) => e.kind === 'patch').map((e) => e.pack_entry_id), plain };
    };
    for (const person of [world.playerA, world.playerB]) {
      const { library, plain } = await patchesFor(person);
      expect(library).toEqual(expect.arrayContaining(['curios-told', 'curios-sourced']));
      expect(plain).toEqual(expect.arrayContaining(['curios-told', 'curios-sourced']));
      for (const read of [library, plain]) {
        expect(read).not.toContain('trinkets-told');
        expect(read).not.toContain('whistle-hidden');
      }
    }
    const gm = await patchesFor(world.gm);
    expect(gm.library).toEqual(expect.arrayContaining(['trinkets-told', 'curios-told', 'curios-sourced', 'whistle-hidden']));
  });

  // Purpose (#453; #375 ⚑ 2, ruled at sitting C of adventure-format, 2026-12-03; hard rule 5): a cursed item in a
  // plain category, targeted by a patch through that category, follows the item's own hidden state: the patch changes
  // what the brooch's face hides, so it is the GM's alone, as a patch by the brooch's id already is. The same for the
  // awl, which a negative magic bonus hides. (No identified item of either category is known, so the patch has no item to
  // be read for: #461, patches-1788-left-over.test.ts.)
  it('as a player, not allowed: a patch through the plain category of a cursed item is the GM’s', async () => {
    must(
      await world.admin
        .from('library_entries')
        .insert([
          { pack_id: packId, kind: 'patch', pack_entry_id: 'pins-told', name: 'Pins told', data: { match: { kind: 'item', category: 'pin' }, change: { description: 'Its wearer drowns in a dry field.' } } },
          { pack_id: packId, kind: 'patch', pack_entry_id: 'awls-told', name: 'Awls told', data: { match: { kind: 'item', category: 'awl' }, change: { description: 'It hungers for its owner.' } } },
        ])
        .select('id'),
    );
    const patchesFor = async (person: Person) => {
      const library = must(await person.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { kind: string; pack_entry_id: string }[];
      const plain = must(await person.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('kind', 'patch')).map((e) => e.pack_entry_id as string);
      return { library: library.filter((e) => e.kind === 'patch').map((e) => e.pack_entry_id), plain };
    };
    for (const person of [world.playerA, world.playerB]) {
      const { library, plain } = await patchesFor(person);
      for (const read of [library, plain]) {
        expect(read).not.toContain('pins-told');
        expect(read).not.toContain('awls-told');
      }
    }
    expect((await patchesFor(world.gm)).library).toEqual(expect.arrayContaining(['pins-told', 'awls-told']));
  });
});
