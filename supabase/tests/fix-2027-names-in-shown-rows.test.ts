// A magic item's name is covered in every shown row, by one rule (#2027), and a line with `itemRef` alone has its plain
// name (#2028; hard rule 5). The same rules, as a player and a GM meet them through the app, are the shared scenarios of
// magicRowsElsewhere.scenario.ts (src/testing/scenarios, run on this database by scenarios.test.ts). Here: each fault
// once, asked of the database's own reads, and what only the real database can answer. A local stack or the TEST
// project; invented names.
//   Purpose:
//   1. A shown property that names another magic item of the pack gives players that item's plain name, for a place's
//      treasure, a person's held thing and a table's treasure, until that item's name is shown.
//   2. A shown row of a place's book text does the same for an item that is somewhere else, and puts nothing on record.
//   3. Of an item's own name and another's that holds it, the longer is covered whole.
//   4. The names kept beside a property reach no player, by a read of the table.
//   5. Undo of a show and of a hide, after an update of the pack, puts the words back with the names they were kept with.
//   6. A name an item had before an update, in any capitals, reads as written once the item's name is shown.
//   7. A line with `itemRef` alone and no words goes by the item's name in the pack it names; by its look when the item
//      keeps its name for the GM, in any pack with that meta.id; and as "an item" when no campaign plays that pack beside
//      this one.
//   8. A row that a new group started with stays covered, as it is carried and as the GM shows it again there.
//   9. The first, quick look for the names of every pack finds each name the full search finds: with another apostrophe,
//      other spaces and capitals, a letter whose capital is another letter's, quotation marks, a link in the name, and a
//      mark in the words.
//  10. A name that two other packs have goes by the plain name in the pack with the higher priority.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { hideBookRow, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { hideMagicRow, showMagicRow, tableKey } from '../../src/modules/expedition/magicItemRows.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const magic = (text: string | undefined, name: string, properties: Row[], more: Row = {}): Row => ({ text, ...more, magicItem: { name, properties } });
const BEND = { id: 'nr-bend', text: 'It never breaks.' };

const newPack = async (name: string, meta: Row = {}, attached = true) => {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, kind: 'adventure', extra_meta: meta as never }).select('id').single()).id as string;
  if (attached) must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, option_choices: {}, priority: 50 }).select('id'));
  return id;
};
const entry = async (kind: string, id: string, data: Row, inPack = pack) =>
  must(await world.admin.from('library_entries').insert({ pack_id: inPack, kind, pack_entry_id: id, name: String(data.name), data: { id, ...data } as never }).select('id').single()).id as string;

/** A place of the pack with this treasure and book text, made in the campaign, and the party's first group there. */
async function placeOf(id: string, treasure: Row[], blocks: Row[] = []) {
  const data = { name: id, treasure, gm: { text: { blocks } } };
  const entryId = await entry('location', id, data);
  const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: id, pack_id: pack, pack_entry_id: id }).select('id').single()).id as string;
  const [open] = must(await world.admin.from('expeditions').select('id').eq('campaign_id', world.campaignId).limit(1));
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: open!.id, group_number: 1, place_id: place }).select('id'));
  return { place, entryId, data };
}

const lineOf = async (name: string) =>
  must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name, qty: 1, how_got: 'found' }).select('id').single()).id as string;
/** What a player is sent of one line's properties. */
const sentOf = async (line: string) => ((await world.playerA.db.rpc('magic_rows_shown', { campaign: world.campaignId })).data as Row[] | null)?.find((r) => r.line_id === line)?.properties;
/** What a player reads of a place's shown book rows. */
const bookOf = async (place: string) =>
  (must(await world.playerA.db.rpc('scene_place_rows', { campaign: world.campaignId })) as unknown as { place_id: string; words: Row }[]).filter((r) => r.place_id === place).map((r) => r.words);

beforeAll(async () => {
  world = await buildWorld();
  pack = await newPack('The Heron Stair');
  must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a magic item's real name stays covered in every shown row, in the database", () => {
  it("gives players another item's plain name in a shown property, until that item's name is shown", async () => {
    const lamp = await placeOf('stair-lamp', [magic('A cracked lamp', 'Lamp of the Drowned Bell', [BEND])]);
    await entry('npc', 'nr-ivo', { name: 'Ivo', holds: [magic('A tin cup', 'Cup of Nine Mornings', [BEND])] });
    await entry('table', 'nr-heap', { name: 'The heap', rows: [{ treasure: [magic('A grey cord', 'Cord of the Long Pull', [BEND])] }] });
    const said = { id: 'nr-kin', lead: 'Kin to the lamp  of the drowned bell', text: 'It hums near the Cup of Nine Mornings and the Cord of the Long Pull. No bell drowned here.' };
    const { place } = await placeOf('stair-staff', [magic('A bent staff', 'Staff of the Heron Stair', [said])]);
    const line = await lineOf('A bent staff');
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', lineId: line, rowId: said.id });
    expect(await sentOf(line)).toEqual([{ lead: 'Kin to the A cracked lamp', text: 'It hums near the A tin cup and the A grey cord. No bell drowned here.' }]);
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: lamp.place, itemKey: '0:thing', rowId: '' });
    expect(await sentOf(line), 'the lamp named').toEqual([{ lead: said.lead, text: 'It hums near the A tin cup and the A grey cord. No bell drowned here.' }]);
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: 'held:nr-ivo:holds-1', rowId: '' });
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: tableKey('nr-heap', 0, 0), rowId: '' });
    expect(await sentOf(line), 'all named').toEqual([{ lead: said.lead, text: said.text }]);
  });

  it("gives players the plain name of an item that is somewhere else in a place's book text, and puts nothing on record", async () => {
    const far = await placeOf('stair-loft', [magic('A bone flute', 'Flute of the Ebbing Stair', [BEND])]);
    const { place } = await placeOf('stair-hall', [], [{ id: 'song', p: 'She hums the tune of the Flute of the Ebbing Stair.' }]);
    await ok(world.gm, showBookRow, { campaignId: world.campaignId, placeId: place, group: 1, rowId: 'song' });
    expect(await bookOf(place)).toEqual([{ blocks: [{ p: 'She hums the tune of the A bone flute.' }] }]);
    expect(must(await world.admin.from('magic_items').select('id').eq('campaign_id', world.campaignId).eq('name', 'Flute of the Ebbing Stair'))).toEqual([]);
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: far.place, itemKey: '0:thing', rowId: '' });
    expect(await bookOf(place), 'the flute named').toEqual([{ blocks: [{ p: 'She hums the tune of the Flute of the Ebbing Stair.' }] }]);
  });

  it("covers the whole of another item's name that holds the item's own", async () => {
    await placeOf('stair-vault', [magic('A heavy box', 'Ember Crown of the Low King', [BEND])]);
    const said = { id: 'nr-lost', text: 'The Ember Crown is a copy of the Ember Crown of the Low King.' };
    const { place } = await placeOf('stair-shelf', [magic('A copper ring', 'Ember Crown', [said])]);
    const line = await lineOf('A copper ring');
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', lineId: line, rowId: said.id });
    expect(await sentOf(line)).toEqual([{ lead: '', text: 'The A copper ring is a copy of the A heavy box.' }]);
  });

  it('keeps the names found beside a property for the GM alone, and through an Undo after an update', async () => {
    const other = await placeOf('stair-well', [magic('A wet rope', 'Rope of the Patient Well', [BEND])]);
    const said = { id: 'nr-tied', text: 'It was tied with the Rope of the Patient Well.' };
    const door = await placeOf('stair-door', [magic('A cold nail', 'Nail of the Shut Door', [said])]);
    const place = door.place;
    const line = await lineOf('A cold nail');
    const row = { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', lineId: line, rowId: said.id };
    const show = await ok(world.gm, showMagicRow, row);
    const others = async () => must(await world.admin.from('magic_row_shows').select('*').eq('id', String(show)).single()) as unknown as Row;
    expect((await others()).others).toMatchObject([{ name: 'Rope of the Patient Well', face: 'A wet rope' }]);
    for (const person of [world.playerA, world.playerB, world.outsider]) expect((await person.db.from('magic_row_shows').select('*')).data).toEqual([]);

    // Hidden, renamed by an update, and shown again: the words and the names are the pack's now. Each Undo puts the words
    // back with the names they were kept with, though the pack no longer has those.
    await ok(world.gm, hideMagicRow, row);
    const rename = async (entryId: string, id: string, data: Row) => must(await world.admin.from('library_entries').update({ data: { id, ...data } as never }).eq('id', entryId).select('id'));
    await rename(other.entryId, 'stair-well', { ...other.data, treasure: [magic('A wet rope', 'Rope of the Dry Well', [BEND])] });
    await rename(door.entryId, 'stair-door', { ...door.data, treasure: [magic('A cold nail', 'Nail of the Shut Door', [{ ...said, text: 'The Rope of the Dry Well held it.' }])] });
    await ok(world.gm, showMagicRow, row);
    expect(await sentOf(line), 'shown again').toEqual([{ lead: '', text: 'The A wet rope held it.' }]);
    const undoLast = async (type: string) => {
      const [last] = must(await world.admin.from('events').select('id').eq('target_id', String(show)).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1));
      await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: last!.id, authorUserId: world.gm.id });
    };
    await undoLast('item.showRow');
    await undoLast('item.hideRow');
    expect(await sentOf(line), 'both undone').toEqual([{ lead: '', text: 'It was tied with the A wet rope.' }]);
  });

  it("gives players a name an item had before an update, once the item's name is shown", async () => {
    const other = await placeOf('stair-pond', [magic('A green bowl', 'Bowl of the Still Pond', [BEND])]);
    const said = { id: 'nr-pair', text: 'It is one of a pair with the bowl of the still pond.' };
    const { place } = await placeOf('stair-nook', [magic('A green cup', 'Cup of the Low Nook', [said])]);
    const line = await lineOf('A green cup');
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', lineId: line, rowId: said.id });
    const bowl = { campaignId: world.campaignId, placeId: other.place, itemKey: '0:thing' };
    const rename = async (name: string) => must(await world.admin.from('library_entries').update({ data: { id: 'stair-pond', ...other.data, treasure: [magic('A green bowl', name, [BEND])] } as never }).eq('id', other.entryId).select('id'));
    // The record is made with the name in other capitals than the kept one.
    await rename('Bowl Of The Still Pond');
    await ok(world.gm, showMagicRow, { ...bowl, rowId: BEND.id });
    await rename('Bowl of the Long Pond');
    expect(await sentOf(line)).toEqual([{ lead: '', text: 'It is one of a pair with the A green bowl.' }]);
    await ok(world.gm, showMagicRow, { ...bowl, rowId: '' });
    expect(await sentOf(line), 'named since').toEqual([{ lead: '', text: said.text }]);
  });

  it("gives a line with an itemRef alone the item's name in the pack it names", async () => {
    const setting = await newPack('The Fen Rules', { id: 'nr-fen-rules' });
    // Two more packs with one meta.id: the second, by its id, keeps the bell's name for the GM.
    for (const [at, id] of ['00000000-0000-4000-8000-000000002027', '00000000-0000-4000-8000-000000002028'].entries()) {
      must(await world.admin.from('packs').insert({ id, owner_user_id: world.gm.id, name: `The Marsh Rules ${at + 1}`, kind: 'adventure', extra_meta: { id: 'nr-marsh-rules' } }).select('id'));
      must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, option_choices: {}, priority: 50 }).select('id'));
      await entry('item', 'nr-bell', { name: 'Bell of the Deep Marsh', category: 'gear', ...(at === 1 && { startsUnidentified: true, appearsAs: 'A dull bell' }) }, id);
    }
    await entry('item', 'nr-horn', { name: 'Tin horn', category: 'gear' }, setting);
    await entry('item', 'nr-ring', { name: 'Ring of the Low Bridge', category: 'gear', startsUnidentified: true, appearsAs: 'A plain band' }, setting);
    const apart = await newPack('The Far Rules', { id: 'nr-far-rules' }, false);
    await entry('item', 'nr-drum', { name: 'Reed drum', category: 'gear' }, apart);
    const says = (name: string) => [{ id: 'nr-says', text: `The ${name} wakes at dusk.` }];
    const { place } = await placeOf('stair-chest', [
      magic(undefined, 'Horn of the Ebb', says('Horn of the Ebb'), { itemRef: 'nr-fen-rules:nr-horn' }),
      magic(undefined, 'Ring of Two Banks', says('Ring of Two Banks'), { itemRef: 'nr-fen-rules:nr-ring' }),
      magic(undefined, 'Drum of the Tide', says('Drum of the Tide'), { itemRef: 'nr-far-rules:nr-drum' }),
      magic(undefined, 'Bell of Two Marshes', says('Bell of Two Marshes'), { itemRef: 'nr-marsh-rules:nr-bell' }),
    ]);
    const read: unknown[] = [];
    for (const at of [0, 1, 2, 3]) {
      const line = await lineOf(`Thing ${at}`);
      await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: `${at}:thing`, lineId: line, rowId: 'nr-says' });
      read.push(((await sentOf(line)) as { text: string }[] | undefined)?.[0]?.text);
    }
    expect(read).toEqual(['The Tin horn wakes at dusk.', 'The A plain band wakes at dusk.', 'The an item wakes at dusk.', 'The A dull bell wakes at dusk.']);
  });

  it('finds a name of another pack however the words write it', async () => {
    const other = await newPack('The Far Stair');
    await entry(
      'npc',
      'nr-far',
      {
        name: 'Una',
        holds: [
          magic('A small bell', '\u00a0Keeper’s "Low"  Bell ', [BEND]),
          magic('A dented horn', '[[item:nr-horn|Horn]] of the Far Mist', [BEND]),
          magic('A flat stone', '“Stone of Ash”', [BEND]),
          magic('A blue rod', 'Rod of the Blue Eel', [BEND]),
          magic('A cap', '!!', [BEND]),
          magic('A red sword', 'Kızıl Asa', [BEND]),        ],
      },
      other,
    );
    const said = ['The KEEPER\'S\u00a0"low"\nbell rings.', 'The horn of the far mist.', 'A “Stone of Ash” lies here.', 'The [[mark:b|Rod]] of the Blue [[mark:i|Eel]] is wet.', 'No Rod of the Blue Eels.', 'The KIZIL ASA waits.'];
    const { place } = await placeOf('stair-yard', [], said.map((p, at) => ({ id: `yard-${at}`, p })));
    for (const at of said.keys()) await ok(world.gm, showBookRow, { campaignId: world.campaignId, placeId: place, group: 1, rowId: `yard-${at}` });
    const read = (await bookOf(place)).map((w) => (w.blocks as { p: string }[])[0]!.p);
    expect(read).toEqual(['The A small bell rings.', 'The A dented horn.', 'A A flat stone lies here.', 'The A blue rod is wet.', 'No Rod of the Blue Eels.', 'The A red sword waits.']);
  });

  it('gives a name that two other packs have the plain name of the pack with the higher priority, whatever their ids', async () => {
    // The higher priority has the higher id, so an order by id alone gives the other one.
    for (const [at, id] of ['00000000-0000-4000-8000-000000001520', '00000000-0000-4000-8000-000000001521'].entries()) {
      must(await world.admin.from('packs').insert({ id, owner_user_id: world.gm.id, name: `The Twin Stair ${at + 1}`, kind: 'adventure' }).select('id'));
      must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: id, option_choices: {}, priority: 60 + at }).select('id'));
      await entry('npc', 'nr-twin', { name: 'Una', holds: [magic(`Bell ${at + 1}`, 'Chime of the Twins', [BEND])] }, id);
    }
    const { place } = await placeOf('stair-gate', [], [{ id: 'twin', p: 'It is the Chime of the Twins.' }]);
    await ok(world.gm, showBookRow, { campaignId: world.campaignId, placeId: place, group: 1, rowId: 'twin' });
    expect(await bookOf(place)).toEqual([{ blocks: [{ p: 'It is the Bell 2.' }] }]);
  });

  it('covers a row that a new group started with, and covers it again when the GM shows it to that group again', async () => {
    await placeOf('stair-attic', [magic('A torn banner', 'Banner of the Last Stair', [BEND])]);
    const { place } = await placeOf('stair-court', [], [{ id: 'moth', p: 'Moths ate the Banner of the Last Stair.' }]);
    const row = { campaignId: world.campaignId, placeId: place, rowId: 'moth' };
    const covered = [{ blocks: [{ p: 'Moths ate the A torn banner.' }] }];
    await ok(world.gm, showBookRow, { ...row, group: 1 });
    const two = await ok(world.playerA, chooseGroup, { character: { id: world.wrenId, campaignId: world.campaignId, ownerUserId: world.playerA.id }, group: null });
    expect(must(await world.admin.from('place_row_shows').select('carried').eq('place_id', place).eq('group_number', two))).toEqual([{ carried: true }]);
    expect(await bookOf(place), 'carried').toEqual(covered);
    await ok(world.gm, hideBookRow, { ...row, group: two });
    expect(await bookOf(place), 'hidden').toEqual([]);
    await ok(world.gm, showBookRow, { ...row, group: two });
    expect(await bookOf(place), 'shown again').toEqual(covered);
  });
});
