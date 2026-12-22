// M2 of the Scene build (#1665; migration 20261223120000_m2_1665_magic_rows_shown.sql): a magic item shown row by row.
// The rules a player and a GM meet through the app are the shared scenarios'
// (magicRows.scenario.ts and magicRowsWhere.scenario.ts in src/testing/scenarios, run on this database by
// scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes either store directly: not a player, not the GM (whose words must come from the pack), and no inner
//      function can be called by a signed-in person.
//   2. A line another person wrote to look like a tied one reads nothing: only the GM's own record ties a line.
//   3. Two devices of the GM's showing one row at once make one record and one line in the log.
//   4. A show and a send at once: whichever lands first, the thing sent reads what is shown.
//   5. A show ticks the campaign's signal, so every device reads again.
//   6. Undo from the log takes back a hide (the players read the row again) and then its show (the record is marked
//      undone, not hidden).
//   7. A row of a place's book text stored without its magic names (before the migration) is read as it was.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { undoChange } from '../../src/core/undo.ts';
import { hideMagicRow, loadShownMagicRows, showMagicRow } from '../../src/modules/expedition/magicItemRows.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let place = '';
let pack = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const FACE = 'A green glass dagger';

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const row = (rowId: string, entry = 0) => ({ campaignId: world.campaignId, placeId: place, itemKey: `${entry}:thing`, rowId });
const send = (entry: number, name: string) =>
  ok(world.gm, giveFind, { campaignId: world.campaignId, to: world.wrenId, placeId: place, things: [{ name, qty: 1 }], coins: {}, rows: [`${entry}:thing`] });
const shows = async (match: Row = {}) => must(await world.admin.from('magic_row_shows').select('*').match({ campaign_id: world.campaignId, ...match })) as Row[];
const linesOf = async (name: string) => (must(await world.admin.from('inventory_lines').select('id').eq('campaign_id', world.campaignId).eq('name', name)) as { id: string }[]).map((l) => l.id);

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Slate Loft', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const magic = (text: string, name: string) => ({ text, magicItem: { name, properties: [{ id: 'sl-keen', lead: 'Keen', text: `${name} never dulls.` }] } });
  const treasure = [magic(FACE, 'Sliver of the Slate Mere'), magic('A tin whistle', 'Whistle of the Weir'), magic('A bone comb', 'Comb of the Heron')];
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'location', pack_entry_id: 'slate-loft', name: 'The Slate Loft', data: { id: 'slate-loft', name: 'The Slate Loft', treasure } }).select('id'));
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Slate Loft', pack_id: pack, pack_entry_id: 'slate-loft' }).select('id').single()).id as string;
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: place }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a magic item shown row by row, in the database', () => {
  it('takes no direct write from a player or the GM, and keeps its inner functions to itself', async () => {
    const show = await ok(world.gm, showMagicRow, row('sl-keen'));
    const [item] = must(await world.admin.from('magic_items').select('*').eq('campaign_id', world.campaignId)) as Row[];
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('magic_items').insert({ campaign_id: world.campaignId, source: 'place', place_id: place, pack_id: pack, spot: 1, face: 'x', name: 'y' }).select('id')).error).not.toBeNull();
      expect((await person.db.from('magic_items').update({ line_ids: [] }).eq('id', String(item!.id)).select('id')).error).not.toBeNull();
      expect((await person.db.from('magic_row_shows').insert({ campaign_id: world.campaignId, magic_item_id: String(item!.id), row_id: '', words: 'Forged.', face: FACE, book_order: 0 }).select('id')).error).not.toBeNull();
      expect((await person.db.from('magic_row_shows').delete().eq('id', show!).select('id')).data ?? []).toEqual([]);
    }
    expect((await world.gm.db.from('magic_row_shows').update({ words: 'Forged.' }).eq('id', show!).select('id')).error).not.toBeNull();
    for (const person of [world.playerA, world.outsider]) {
      expect((await person.db.from('magic_items').select('id')).data).toEqual([]);
      expect((await person.db.from('magic_row_shows').select('id')).data).toEqual([]);
      expect((await person.db.from('magic_row_shows').update({ shown: false }).eq('id', show!).select('id')).data ?? []).toEqual([]);
      expect((await person.db.rpc('magic_item_rows', { campaign: world.campaignId, the_place: place, item_key: '0:thing' })).data).toBeNull();
      expect((await person.db.rpc('show_magic_row', { campaign: world.campaignId, magic_row: '', show_it: true, the_place: place, item_key: '0:thing' })).error?.code).toBe('42501');
    }
    expect((await world.outsider.db.rpc('magic_rows_shown', { campaign: world.campaignId })).data).toEqual([]);
    for (const inner of ['magic_rows', 'magic_list', 'magic_key', 'magic_spot', 'keep_magic_item', 'tie_magic_line', 'tie_sent_magic', 'place_words_read', 'words_masked']) {
      expect((await (world.gm.db as unknown as { rpc(name: string, args: Row): Promise<{ error: unknown }> }).rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect(await shows()).toMatchObject([{ id: show, row_id: 'sl-keen', words: 'Sliver of the Slate Mere never dulls.', shown: true, undone: false }]);
  });

  it('gives nothing to a line a player made to look like the item', async () => {
    await send(0, FACE);
    const [real] = await linesOf(FACE);
    must(await world.playerB.db.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.ashId, name: FACE, qty: 1, how_got: 'found' }).select('id'));
    await ok(world.gm, showMagicRow, row(''));
    expect([...(await loadShownMagicRows(asDb(world.playerB), world.campaignId))!.keys()]).toEqual([real]);
  });

  it('makes one record and one line in the log when two devices show the same row at once', async () => {
    const [one, two] = await Promise.all([ok(world.gm, showMagicRow, row('', 1)), ok(world.gm, showMagicRow, row('', 1))]);
    expect(two).toBe(one);
    expect(await shows({ words: 'Whistle of the Weir' })).toHaveLength(1);
    expect(must(await world.admin.from('events').select('id').eq('target_id', one!))).toHaveLength(1);
  });

  it('ties a thing sent at the same moment its row is shown', async () => {
    await Promise.all([send(2, 'A bone comb'), ok(world.gm, showMagicRow, row('', 2))]);
    const [comb] = await linesOf('A bone comb');
    expect((await loadShownMagicRows(asDb(world.playerB), world.campaignId))!.get(comb!)).toEqual({ name: 'Comb of the Heron', properties: [] });
  });

  it("ticks the campaign's signal on a show", async () => {
    const tick = async () => JSON.stringify(must(await world.admin.from('campaign_ticks').select('*').eq('campaign_id', world.campaignId)));
    const before = await tick();
    await ok(world.gm, showMagicRow, row('sl-keen', 1));
    expect(await tick()).not.toBe(before);
  });

  it('gives the players a hidden row back when the hide is undone from the log, and takes it away when the show is', async () => {
    const [comb] = await linesOf('A bone comb');
    const read = async () => (await loadShownMagicRows(asDb(world.playerA), world.campaignId))!.get(comb!)?.properties;
    const undoLatest = async (type: 'item.showRow' | 'item.hideRow') => {
      const line = must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
      await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: line, authorUserId: world.gm.id });
    };
    const show = await ok(world.gm, showMagicRow, row('sl-keen', 2));
    await ok(world.gm, hideMagicRow, row('sl-keen', 2));
    expect(await read()).toEqual([]);
    await undoLatest('item.hideRow');
    expect(await read()).toEqual([{ lead: 'Keen', text: 'Comb of the Heron never dulls.' }]);
    await undoLatest('item.showRow');
    expect(await read()).toEqual([]);
    expect(await shows({ id: show })).toMatchObject([{ shown: true, undone: true }]);
  });

  it('reads a row of book text stored with no magic names as it was stored', async () => {
    const words = { blocks: [{ p: 'Straw and slate dust.' }] };
    const stored = must(await world.admin.from('place_row_shows').insert({ campaign_id: world.campaignId, place_id: place, group_number: 1, row_id: 'dust', words, book_order: 1 }).select('words').single()) as Row;
    expect(stored.words).toEqual(words);
    expect(((await world.playerA.db.rpc('scene_place_rows', { campaign: world.campaignId })).data as Row[]).map((r) => r.words)).toEqual([words]);
  });
});
