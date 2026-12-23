// A magic item's real name stays covered (#1960; the early review of the Scene build, A3, A4, B4; hard rule 5).
// The same rules, as a player and a GM meet them through the app, are the shared scenarios of
// magicRowsNamed.scenario.ts (src/testing/scenarios, run on this database by scenarios.test.ts). Here: each fault once,
// asked of the database's own reads, and what only the real database can answer. A local stack or the TEST project;
// invented names.
//   Purpose:
//   1. A shown property that says its item's name gives players the plain name, in its lead and its words, for a place's
//      treasure, a person's held thing and a table's treasure, until the name row is shown.
//   2. The old name in words copied before a pack update stays covered after the update renames the item.
//   3. After an update renames a place, what a person there holds is still named by its plain name in the book text.
//   4. A line named by `itemRef` alone is tied to its item: its holder reads what the GM showed.
//   5. The names kept for the covering reach no player, by a read of the table or by the live channel.
//   6. Undo of a show, and Undo of a hide, still work beside the trigger that keeps the names, and change no name kept.
//   7. An item on record from before the names were kept is covered by the one name it has.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { hideMagicRow, showMagicRow, tableKey } from '../../src/modules/expedition/magicItemRows.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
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

const CROOK = 'Crook of the Sedge King';
const crook = (name: string, properties: Row[]): Row => ({ text: 'A bent staff', magicItem: { name, properties } });
const HUM = { id: 'sl-hum', lead: 'The crook of the sedge  king', text: `${CROOK} hums at dusk.` };
const BEND = { id: 'sl-bend', text: 'It never breaks.' };

const entry = async (kind: string, id: string, data: Row) =>
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind, pack_entry_id: id, name: String(data.name), data: { id, ...data } as never }).select('id').single()).id as string;
const change = async (id: string, more: Row) => must(await world.admin.from('library_entries').update(more as never).eq('id', id).select('id'));

/** A place of the pack with this treasure and book text, made in the campaign, and the party's first group there. */
async function placeOf(id: string, treasure: Row[], blocks: Row[] = []) {
  const data = { name: id, treasure, gm: { text: { blocks } } };
  const entryId = await entry('location', id, data);
  const place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: id, pack_id: pack, pack_entry_id: id }).select('id').single()).id as string;
  const [open] = must(await world.admin.from('expeditions').select('id').eq('campaign_id', world.campaignId).limit(1));
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: open!.id, group_number: 1, place_id: place }).select('id'));
  return { place, entryId, data };
}

const send = async (place: string, key: string, thing: Row) => {
  const sent = await ok(world.gm, giveFind, { campaignId: world.campaignId, to: world.wrenId, placeId: place, things: [thing as never], coins: {}, rows: [key] });
  const [made] = must(await world.admin.from('events').select('request_id').eq('id', sent.eventId));
  const lines = must(await world.admin.from('events').select('target_id').eq('request_id', made!.request_id!).eq('target_table', 'inventory_lines')) as { target_id: string }[];
  return lines[0]!.target_id;
};
/** What a player is sent of one line. */
const sentOf = async (line: string) => ((await world.playerA.db.rpc('magic_rows_shown', { campaign: world.campaignId })).data as Row[] | null)?.find((r) => r.line_id === line);
const keptNames = async (place: string) => must(await world.admin.from('magic_items').select('*').eq('place_id', place).single()) as unknown as Row;

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Sedge Hall', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a magic item's real name stays covered, in the database", () => {
  it.fails('gives players the plain name in a shown property, wherever the item is written, until the name row is shown', async () => {
    const { place } = await placeOf('sedge-hall', [crook(CROOK, [HUM, BEND])]);
    await entry('npc', 'sl-odo', { name: 'Odo', holds: [crook(CROOK, [HUM])] });
    await entry('table', 'sl-heap', { name: 'The heap', rows: [{ treasure: [crook(CROOK, [HUM])] }] });
    for (const itemKey of ['0:thing', 'held:sl-odo:holds-1', tableKey('sl-heap', 0, 0)]) {
      const line = must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'A bent staff', qty: 1, how_got: 'found' }).select('id').single()).id as string;
      const item = { campaignId: world.campaignId, placeId: place, itemKey, lineId: line };
      await ok(world.gm, showMagicRow, { ...item, rowId: HUM.id });
      expect(await sentOf(line), itemKey).toEqual({ line_id: line, name: null, properties: [{ lead: 'The A bent staff', text: 'A bent staff hums at dusk.' }] });
      await ok(world.gm, showMagicRow, { ...item, rowId: '' });
      expect(await sentOf(line), itemKey).toEqual({ line_id: line, name: CROOK, properties: [{ lead: HUM.lead, text: HUM.text }] });
      await ok(world.gm, hideMagicRow, { ...item, rowId: '' });
      expect((await sentOf(line))?.properties, itemKey).toEqual([{ lead: 'The A bent staff', text: 'A bent staff hums at dusk.' }]);
    }
  });

  it.fails('keeps the old name covered in words copied before a pack update renamed the item', async () => {
    const { place, entryId, data } = await placeOf('sedge-loft', [crook(CROOK, [HUM, BEND])]);
    const line = await send(place, '0:thing', { name: 'A bent staff', qty: 1 });
    const item = { campaignId: world.campaignId, placeId: place, itemKey: '0:thing' };
    await ok(world.gm, showMagicRow, { ...item, rowId: HUM.id });
    await change(entryId, { data: { id: 'sedge-loft', ...data, treasure: [crook('Rod of the Low Fen', [HUM, BEND])] } });
    await ok(world.gm, showMagicRow, { ...item, rowId: BEND.id });
    expect((await sentOf(line))?.properties).toEqual([
      { lead: 'The A bent staff', text: 'A bent staff hums at dusk.' },
      { lead: '', text: BEND.text },
    ]);
  });

  it.fails("covers the name of what a person holds in a place's book text after an update renamed the place", async () => {
    const { place, entryId, data } = await placeOf('sedge-barn', [], [{ id: 'hook', p: `The ${CROOK} hangs by the door.` }]);
    await entry('npc', 'sl-bea', { name: 'Bea', locationId: ' sedge-byre ', holds: [crook(CROOK, [BEND])] });
    await change(entryId, { pack_entry_id: 'sedge-byre', data: { ...data, id: 'sedge-byre', replaces: ['sedge-barn'] } });
    await ok(world.gm, showBookRow, { campaignId: world.campaignId, placeId: place, group: 1, rowId: 'hook' });
    const read = must(await world.playerA.db.rpc('scene_place_rows', { campaign: world.campaignId })) as unknown as { place_id: string; words: Row }[];
    expect(read.filter((r) => r.place_id === place).map((r) => r.words)).toEqual([{ blocks: [{ p: 'The A bent staff hangs by the door.' }] }]);
  });

  it.fails('ties a line that names its item by itemRef alone to that item', async () => {
    const horn = await entry('item', 'sl-horn', { name: 'Tin horn', category: 'gear' });
    const { place } = await placeOf('sedge-well', [{ itemRef: 'fen-rules:sl-horn', magicItem: { name: 'Horn of the Ebb', properties: [BEND] } }]);
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', rowId: BEND.id });
    const line = await send(place, '0:thing', { libraryEntryId: horn, qty: 1 });
    expect(await sentOf(line)).toEqual({ line_id: line, name: null, properties: [{ lead: '', text: BEND.text }] });
  });

  it.fails('keeps the names a shown property was copied under for the GM alone', async () => {
    const { place } = await placeOf('sedge-yard', [crook(CROOK, [HUM])]);
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', rowId: HUM.id });
    expect((await keptNames(place)).names).toEqual([CROOK]);
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      expect((await person.db.from('magic_items').select('*')).data).toEqual([]);
      expect((await person.db.from('magic_items').select('names' as 'name')).data).toEqual([]);
    }
    expect(JSON.parse(runSql(sqlTarget(), "select tablename from pg_publication_tables where schemaname = 'public' and tablename in ('magic_items', 'magic_row_shows')"))).toEqual([]);
  });

  it.fails('undoes a show and a hide beside the names it keeps, and changes no name kept', async () => {
    const { place } = await placeOf('sedge-gate', [crook(CROOK, [HUM, BEND])]);
    const line = await send(place, '0:thing', { name: 'A bent staff', qty: 1 });
    const item = { campaignId: world.campaignId, placeId: place, itemKey: '0:thing' };
    // The row's own newest line: the newest of the campaign may be one that is undone already.
    const undoLast = async (type: string, rowId: string) => {
      const show = must(await world.admin.from('magic_row_shows').select('id').eq('magic_item_id', (await keptNames(place)).id as string).eq('row_id', rowId).single());
      const [last] = must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', type).eq('target_id', show.id).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1));
      await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: last!.id, authorUserId: world.gm.id });
    };
    const covered = [{ lead: 'The A bent staff', text: 'A bent staff hums at dusk.' }];
    await ok(world.gm, showMagicRow, { ...item, rowId: HUM.id });
    const before = await keptNames(place);
    await ok(world.gm, hideMagicRow, { ...item, rowId: HUM.id });
    await undoLast('item.hideRow', HUM.id);
    expect((await sentOf(line))?.properties, 'the hide undone').toEqual(covered);
    await ok(world.gm, showMagicRow, { ...item, rowId: '' });
    expect((await sentOf(line))?.properties, 'the name shown').toEqual([{ lead: HUM.lead, text: HUM.text }]);
    await undoLast('item.showRow', '');
    expect(await sentOf(line), 'the name undone').toEqual({ line_id: line, name: null, properties: covered });
    await undoLast('item.showRow', HUM.id);
    expect(await sentOf(line), 'the property undone').toBeUndefined();
    expect((await keptNames(place)).names).toEqual(before.names);
  });

  it.fails('covers an item on record from before its names were kept by the name it has', async () => {
    const { place } = await placeOf('sedge-ford', [crook(CROOK, [HUM])]);
    const line = await send(place, '0:thing', { name: 'A bent staff', qty: 1 });
    await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', rowId: HUM.id });
    must(await world.admin.from('magic_items').update({ names: [] } as never).eq('place_id', place).select('id'));
    expect((await sentOf(line))?.properties).toEqual([{ lead: 'The A bent staff', text: 'A bent staff hums at dusk.' }]);
  });
});
