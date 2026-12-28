// A group split from another keeps what its old group was shown (#1956; Francis: "a split group keeps old shows"; migration
// …_fix_1956_split_shows.sql). The party is shown rows at one place, goes to a second, and one character splits off there.
// Only the party's own visits are put in here; no test makes one for the new group. A local stack; invented names. The
// moves by command: src/testing/scenarios/splitShows.scenario.ts.
//   Purpose:
//   1. The new group's player still reads the rows of the first place, and none that was not shown.
//   2. The GM can show the new group another row of the first place; its player reads it, and the party does not.
//   3. So for a group split from that one, and for a place in a town; and not once the visit that opened the place is undone.
//   4. A place that no group of theirs has been to stays closed: the GM is refused in words.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let trip = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) =>
  runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
const made = async (table: string, row: Row) => must(await world.admin.from(table).insert(row as never).select('id').single()).id as string;
const place = (name: string, entry: string, more: Row = {}) => made('places', { campaign_id: world.campaignId, name, pack_id: pack, pack_entry_id: entry, ...more });
let clock = 0;
/** The party goes there: its newest visit. */
const visit = (at: string) => made('group_places', { campaign_id: world.campaignId, expedition_id: trip, group_number: 1, place_id: at, created_at: new Date(Date.now() - 600_000 + (clock += 1000)).toISOString() });
const show = async (at: string, rowId: string, group = 1) => {
  const done = await run(world.gm, showBookRow, { campaignId: world.campaignId, placeId: at, group, rowId });
  return done.ok ? 'shown' : done.message;
};
const ash = () => ({ id: world.ashId, campaignId: world.campaignId, ownerUserId: world.playerB.id });
/** Ash goes to a group of their own; answers its number. */
async function splitOff(): Promise<number> {
  const done = await run(world.playerB, chooseGroup, { character: ash(), group: null });
  if (!done.ok) throw new Error(done.message);
  return Number(done.value);
}
/** The words a player's Scene reads. */
const reads = async (person: Person) => (must(await person.db.rpc('scene_place_rows', { campaign: world.campaignId })) as { words: { blocks: { p: string }[] } }[]).map((r) => r.words.blocks[0]!.p).sort();

const WHEEL = 'The wheel turns against the stream.';
const BELL = 'A drowned bell rings below.';

beforeAll(async () => {
  world = await buildWorld();
  pack = await made('packs', { owner_user_id: world.gm.id, name: 'The Eel Mill', kind: 'adventure', format_version: 4 });
  await made('campaign_packs', { campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 });
  const entry = (id: string, name: string, more: Row = {}) => made('library_entries', { pack_id: pack, kind: 'location', pack_entry_id: id, name, data: { id, name, ...more } });
  const text = (...rows: [string, string][]) => ({ gm: { text: { blocks: rows.map(([id, p]) => ({ id, p })) } } });
  await entry('mill', 'The Eel Mill', { type: 'location', ...text(['wheel', WHEEL], ['bell', BELL], ['ghost', 'A pale miller waits.']) });
  await entry('weir', 'The Long Weir', { type: 'location', ...text(['eels', 'Eels in the reeds.']) });
  await entry('fenwick', 'Fenwick', { type: 'settlement' });
  await entry('chapel', 'The Lantern Chapel', { type: 'location', parentId: 'fenwick', ...text(['glass', 'Candles in green glass.']) });
}, 120_000);

beforeEach(async () => {
  // Everyone in the party, on a new expedition, and nothing shown.
  await run(world.gm, chooseGroup, { character: ash(), group: 1 });
  for (const table of ['place_row_shows', 'group_places', 'places', 'expeditions']) must(await world.admin.from(table).delete().eq('campaign_id', world.campaignId).select('id'));
  trip = await made('expeditions', { campaign_id: world.campaignId, mode: 'dungeon' });
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a group split from another', () => {
  // Purpose: the new group's player reads what the party was shown at the place they left, and nothing it was not shown.
  it('still reads the rows its old group was shown at the place before', async () => {
    const mill = await place('The Eel Mill', 'mill');
    await visit(mill);
    expect(await show(mill, 'wheel')).toBe('shown');
    await visit(await place('The Long Weir', 'weir'));
    await splitOff();
    expect([await reads(world.playerB), await reads(world.playerA)]).toEqual([[WHEEL], [WHEEL]]);
  });

  // Purpose: the GM's eye works for the new group at the old place, and for that group alone.
  it('can be shown another row there, which the party does not read', async () => {
    const mill = await place('The Eel Mill', 'mill');
    await visit(mill);
    await show(mill, 'wheel');
    await visit(await place('The Long Weir', 'weir'));
    const two = await splitOff();
    expect(await show(mill, 'bell', two)).toBe('shown');
    expect([await reads(world.playerB), await reads(world.playerA)]).toEqual([[BELL, WHEEL], [WHEEL]]);
  });

  // Purpose: the record goes on through a second split, holds for a place in a town, and closes with the visit that opened it.
  it('keeps them through a second split and in a town, until the visit behind them is undone', async () => {
    const town = await place('Fenwick', 'fenwick', { safety: 'safe', town: { 'place:chapel': { name: 'The Lantern Chapel', kind: 'other', shown: true, open: true } } });
    const chapel = await place('The Lantern Chapel', 'chapel', { pack_parent_id: 'fenwick' });
    // In a town a row is read by who was at the place itself (twn-55, #2244).
    await visit(town);
    const inTown = await visit(chapel);
    await show(chapel, 'glass');
    await visit(await place('The Long Weir', 'weir'));
    // A character of Player B's of old goes with Ash, and Ash then leaves that group too.
    const moss = await made('actors', { campaign_id: world.campaignId, kind: 'pc', name: 'Moss of the Eel Weir', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active' });
    const two = await splitOff();
    must(await world.playerB.db.rpc('choose_party_group', { actor: moss, to_group: two }));
    const three = await splitOff();
    expect(three).not.toBe(two);
    expect(await reads(world.playerB), 'one of each group').toEqual(['Candles in green glass.', 'Candles in green glass.']);
    must(await world.admin.from('group_places').update({ undone: true }).eq('id', inTown).select('id'));
    expect(await reads(world.playerB), 'the visit undone').toEqual([]);
    must(await world.admin.from('actors').delete().eq('id', moss).select('id'));
  });

  // Purpose: a place the party never went to is as closed to the new group as to any, though it now has a record elsewhere.
  it('is still refused a place that none of its groups has been to', async () => {
    const mill = await place('The Eel Mill', 'mill');
    const weir = await place('The Long Weir', 'weir');
    await visit(mill);
    await show(mill, 'wheel');
    const two = await splitOff();
    expect(await show(weir, 'eels', two)).toBe("That group hasn't been there.");
    expect(await reads(world.playerB)).toEqual([WHEEL]);
  });
});
