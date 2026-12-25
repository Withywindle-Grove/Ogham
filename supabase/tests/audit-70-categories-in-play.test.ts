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
//   As a player, not allowed: a category that a patch in play marks, by the category's id, by its name, or by adding it
//     (the wax, the ink, the moss and the salt); with the patch not in play, it is not marked. A category added with no
//     mark of its own (the reed) is not marked.
//   As a player, not allowed: a category marked in a list that has choices of its own (the bone); one whose open list a
//     patch takes away (the horn), or whose whole choice it takes away (the hemp); one marked by a name that another patch gave it, found by its id (the dye) or by its
//     older names, one after the other (the tar); one under a key of two choices that the pack and the campaign answer
//     differently (the silt).
//   As a player, allowed: a category whose mark an option in play takes off, while a patch changes another section under
//     the same choice (the quill); an item with no category, beside patches that name categories (the flat stone).
//   As a player, not allowed: a category under a key on another pack's option, while the rules set's own pack holds an
//     old choice that says otherwise (the Tide shell); with no such old choice, the key decides.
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
let tidePackId = '';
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
  { id: 'tide-shell', name: 'Tide shell', category: 'shell', appearsAs: 'Grey shell', description: 'It hums before a flood.' },
  { id: 'crane-wax', name: 'Crane wax', category: 'wax', appearsAs: 'Yellow lump', description: 'It keeps feathers dry.' },
  { id: 'eel-ink', name: 'Eel ink', category: 'ink', appearsAs: 'Black vial', description: 'It fades at dawn.' },
  { id: 'lamp-moss', name: 'Lamp moss', category: 'moss', appearsAs: 'Damp tuft', description: 'It glows near gold.' },
  { id: 'cut-reed', name: 'Cut reed', category: 'reed', appearsAs: 'Dry stalk', description: 'It floats.' },
  { id: 'marsh-salt', name: 'Marsh salt', category: 'salt', appearsAs: 'White dust', description: 'It keeps leeches away.' },
  { id: 'heron-bone', name: 'Heron bone', category: 'bone', appearsAs: 'Thin stick', description: 'It points north.' },
  { id: 'elk-horn', name: 'Elk horn', category: 'horn', appearsAs: 'Curved thing', description: 'It calls the ferry.' },
  { id: 'red-dye', name: 'Red dye', category: 'dye', appearsAs: 'Stained rag', description: 'It never washes out.' },
  { id: 'old-silt', name: 'Old silt', category: 'silt', appearsAs: 'Brown jar', description: 'It sets like stone.' },
  { id: 'pine-tar', name: 'Pine tar', category: 'tar', appearsAs: 'Dark pot', description: 'It seals a hull.' },
  { id: 'goose-quill', name: 'Goose quill', category: 'quill', appearsAs: 'Plain feather', description: 'It writes in rain.' },
  { id: 'long-hemp', name: 'Long hemp', category: 'hemp', appearsAs: 'Coiled thing', description: 'It holds a barge.' },
  { id: 'flat-stone',name: 'Flat stone', appearsAs: 'Grey thing', description: 'It skips five times.' },
];
const RESIN_TRUTH = /Fen resin|burns under water/;
const DRAUGHT_TRUTH = /Mire draught|walks on mud/;
const SALVE_TRUTH = /Glass salve|closes a cut/;
const CHARM_TRUTH = /Heron charm|deep water/;

const carrier = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const choose = async (sealed: 'on' | 'strict' | 'off', more: Record<string, string> = {}) =>
  must(await world.admin.from('campaign_packs').update({ option_choices: { 'sealed-goods': sealed, ...more } }).eq('campaign_id', world.campaignId).eq('pack_id', packId).select('pack_id'));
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
      options: [{ id: 'sealed-goods', name: 'Sealed goods', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'strict', name: 'Strict' }, { id: 'off', name: 'Off' }] },
        { id: 'fen-lock', name: 'Fen lock', default: 'open', choices: [{ id: 'open', name: 'Open' }, { id: 'shut', name: 'Shut' }], requires: { 'sealed-goods': 'off' } },
      ],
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
        // Its option is another pack's: this pack holds an old choice for it, which the app reads first for its own rules set.
        {
          id: 'shell-rules',
          name: 'Shell rules',
          itemCategories: [{ id: 'shell', name: 'Shells', singular: 'Shell', unidentified: true }],
          byOption: { 'fen-tide=high': { itemCategories: [{ id: 'shell', name: 'Shells', singular: 'Shell' }] } },
        },
        {
          id: 'wax-rules',
          name: 'Wax rules',
          itemCategories: [{ id: 'twine', name: 'Twines', singular: 'Twine' }],
          byOption: { 'sealed-goods=on': { itemCategories: [{ id: 'wax', name: 'Waxes', singular: 'Wax' }, { id: 'ink', name: 'Inks', singular: 'Ink' }, { id: 'dye', name: 'Colours', singular: 'Colour' }, { id: 'tar', name: 'Tars', singular: 'Tar' }] } },
        },
        // Its mark is taken off by the option, and a patch takes the whole choice away again.
        {
          id: 'hemp-rules',
          name: 'Hemp rules',
          itemCategories: [{ id: 'hemp', name: 'Hemps', singular: 'Hemp', unidentified: true }],
          byOption: { 'sealed-goods = on': { itemCategories: [{ id: 'hemp', name: 'Hemps', singular: 'Hemp' }] } },
        },
        // Its mark is taken off by the option; a patch changes another section under the same choice.
        {
          id: 'quill-rules',
          name: 'Quill rules',
          itemCategories: [{ id: 'quill', name: 'Quills', singular: 'Quill', unidentified: true }],
          byOption: { 'sealed-goods=on': { itemCategories: [{ id: 'quill', name: 'Quills', singular: 'Quill' }], encumbrance: { mode: 'slots' } } },
        },
        // Its mark is taken off by the option, and a patch takes that list away again.
        {
          id: 'horn-rules',
          name: 'Horn rules',
          itemCategories: [{ id: 'horn', name: 'Horns', singular: 'Horn', unidentified: true }],
          byOption: { 'sealed-goods:on': { itemCategories: [{ id: 'horn', name: 'Horns', singular: 'Horn' }] } },
        },
        // A key of two choices: this pack's option, which has an old choice and a need that is not met, and another pack's.
        {
          id: 'silt-rules',
          name: 'Silt rules',
          itemCategories: [{ id: 'silt', name: 'Silts', singular: 'Silt', unidentified: true }],
          byOption: { 'fen-lock=shut,fen-tide=high': { itemCategories: [{ id: 'silt', name: 'Silts', singular: 'Silt' }] } },
        },
        // A list written as a section with choices of its own (07: byOption may sit inside any section).
        {
          id: 'bone-rules',
          name: 'Bone rules',
          itemCategories: {
            default: [{ id: 'bone', name: 'Bones', singular: 'Bone' }],
            byOption: { 'sealed-goods=on': [{ id: 'bone', name: 'Bones', singular: 'Bone', unidentified: true }] },
          },
        },
        { id: 'token-rules', name: 'Token rules', option: 'sealed-goods', itemCategories: [{ id: 'token', name: 'Tokens', singular: 'Token', unidentified: true }] },
        { id: 'kept-rules', name: 'Kept rules', itemCategories: [{ id: 'salve', name: 'Salves', singular: 'Salve', unidentified: true }], gmOnly: ['itemCategories'] },
      ],
      patches: [
        { id: 'wax-shut', name: 'Shut waxes', byOption: 'sealed-goods=on', match: { kind: 'rulesSet' }, change: { 'byOption.sealed-goods=on.itemCategories[id=wax].unidentified': true } },
        { id: 'ink-shut', name: 'Shut inks', byOption: 'sealed-goods=on', match: { kind: 'rulesSet' }, change: { 'byOption.sealed-goods=on.itemCategories[name=Inks] .unidentified': true } },
        { id: 'moss-shut', name: 'Shut mosses', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { 'byOption.sealed-goods=on.itemCategories': { append: [{ id: 'moss', name: 'Mosses', singular: 'Moss', unidentified: true }, { id: 'reed', name: 'Reeds', singular: 'Reed' }] } } },
        { id: 'horn-shut', name: 'Shut horns', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['horn-rules'] }, change: { 'byOption.sealed-goods:on.itemCategories': null } },
        { id: 'dye-named', name: 'Named dyes', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { 'byOption.sealed-goods=on.itemCategories[id=dye].name': 'Dyes' } },
        { id: 'dye-shut', name: 'Shut dyes', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { 'byOption.sealed-goods=on.itemCategories[name=Dyes].unidentified': true } },
        { id: 'hemp-shut', name: 'Shut hemps', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['hemp-rules'] }, change: { 'byOption.sealed-goods = on': null } },
        { id: 'tar-named',name: 'Named tars', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { 'byOption.sealed-goods=on.itemCategories[name=Tars].name': 'Pitches' } },
        { id: 'tar-named-again', name: 'Tars named again', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { 'byOption.sealed-goods=on.itemCategories[name=Pitches].name': 'Gums' } },
        { id: 'tar-shut', name: 'Shut tars', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { 'byOption.sealed-goods=on.itemCategories[name=Gums].unidentified': true } },
        { id: 'quill-load', name: 'Quill load', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['quill-rules'] }, change: { 'byOption.sealed-goods=on.encumbrance.mode': 'coins' } },
        { id: 'salt-shut',name: 'Shut salts', byOption: 'sealed-goods=on', match: { kind: 'rulesSet', ids: ['wax-rules'] }, change: { itemCategories: { append: [{ id: 'salt', name: 'Salts', singular: 'Salt', unidentified: true }] } } },
      ],
      items: ITEMS,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await asGm(importPack, { pack: read.pack });
  await asGm(attachPack, { campaignId: world.campaignId, packId });
  const tide = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Mirefen Tides' },
      options: [{ id: 'fen-tide', name: 'Fen tide', default: 'high', choices: [{ id: 'high', name: 'High' }, { id: 'low', name: 'Low' }] }],
    }),
  );
  if (!tide.ok) throw new Error(tide.message);
  tidePackId = await asGm(importPack, { pack: tide.pack });
  await asGm(attachPack, { campaignId: world.campaignId, packId: tidePackId });
  for (const e of must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item'))) {
    entries[e.pack_entry_id as string] = e.id as string;
  }
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().in('id', [packId, tidePackId]);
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
    expect(library.filter((e) => e.kind === 'item').map((e) => e.name).sort()).toEqual([
      'Crane wax', 'Cut reed', 'Eel ink', 'Elk horn', 'Fen resin', 'Ferry token', 'Flat stone', 'Glass salve', 'Goose quill', 'Heron bone', 'Heron charm', 'Lamp moss',
      'Long hemp', 'Marsh salt', 'Mire draught', 'Old silt', 'Pine tar', 'Red dye', 'Tide shell',
    ]);
  });

  it.each([
    ['crane-wax', 'Yellow lump', /Crane wax|feathers dry/, 'Crane wax'],
    ['eel-ink', 'Black vial', /Eel ink|fades at dawn/, 'Eel ink'],
    ['lamp-moss', 'Damp tuft', /Lamp moss|near gold/, 'Lamp moss'],
    ['marsh-salt', 'White dust', /Marsh salt|leeches away/, 'Marsh salt'],
  ])('a category a patch in play marks (%s): a player reads the face only, and the name once the patch is not in play', async (key, face, truth, name) => {
    await choose('on');
    const shut = await playerReads(world.playerB, key, (await handOut(key)).id);
    expect(shut.line).toMatchObject({ name: face, identified: false });
    expect(shut.all).not.toMatch(truth);
    await choose('off');
    expect((await playerReads(world.playerB, key, (await handOut(key)).id)).line).toMatchObject({ name, identified: true });
  });

  it.each([
    ['whose open list a patch takes away', 'elk-horn', 'Curved thing', /Elk horn|calls the ferry/],
    ['whose opening choice a patch takes away', 'long-hemp', 'Coiled thing', /Long hemp|holds a barge/],
    ['that a patch marks by the name another patch gave it', 'red-dye', 'Stained rag', /Red dye|washes out/],
    ['that a patch marks by its third name, each given by its older name', 'pine-tar', 'Dark pot', /Pine tar|seals a hull/],
  ])('a category %s: a player reads the face only', async (_how, key, face, truth) => {
    await choose('on');
    const shut = await playerReads(world.playerB, key, (await handOut(key)).id);
    expect(shut.line).toMatchObject({ name: face, identified: false });
    expect(shut.all).not.toMatch(truth);
  });

  it('a key of two choices that the two readings answer differently, each for one: a player reads the face only', async () => {
    await choose('on', { 'fen-lock': 'shut', 'fen-tide': 'low' });
    const shut = await playerReads(world.playerB, 'old-silt', (await handOut('old-silt')).id);
    expect(shut.line).toMatchObject({ name: 'Brown jar', identified: false });
    expect(shut.all).not.toMatch(/Old silt|like stone/);
  });

  it('a category that a patch adds beside a marked one, with no mark of its own: the item is stored identified', async () => {
    await choose('on');
    expect((await playerReads(world.playerA, 'cut-reed', (await handOut('cut-reed')).id)).line).toMatchObject({ name: 'Cut reed', identified: true });
  });

  it.each([
    ['whose category an option opens, while a patch changes another section under that choice', 'goose-quill', 'Goose quill'],
    ['with no category, beside patches that name categories', 'flat-stone', 'Flat stone'],
  ])('an item %s: it is stored identified', async (_how, key, name) => {
    await choose('on');
    expect((await playerReads(world.playerA, key, (await handOut(key)).id)).line).toMatchObject({ name, identified: true });
  });

  it('a category marked in a list that has choices of its own: a player reads the face only', async () => {
    await choose('on');
    const shut = await playerReads(world.playerB, 'heron-bone', (await handOut('heron-bone')).id);
    expect(shut.line).toMatchObject({ name: 'Thin stick', identified: false });
    expect(shut.all).not.toMatch(/Heron bone|points north/);
  });

  it("a key on another pack's option, where this pack holds an old choice of its own: a player reads the face only", async () => {
    await choose('on', { 'fen-tide': 'low' });
    const shut = await playerReads(world.playerB, 'tide-shell', (await handOut('tide-shell')).id);
    expect(shut.line).toMatchObject({ name: 'Grey shell', identified: false });
    expect(shut.all).not.toMatch(/Tide shell|before a flood/);
    await choose('on');
    expect((await playerReads(world.playerB, 'tide-shell', (await handOut('tide-shell')).id)).line).toMatchObject({ name: 'Tide shell', identified: true });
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
