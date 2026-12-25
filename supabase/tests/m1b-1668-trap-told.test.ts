// #1668 (migration 20261226021559_m1b_1668_trap_told.sql): a trap's answer is told only to the group that was shown the
// trap's row. The rules a player and a GM meet through the app are the shared scenarios'
// (src/testing/scenarios/trapTold.scenario.ts, run on this database by scenarios.test.ts). Here: what only the real
// database can answer, and what the older shows (place.showPiece) still tell. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes which row an answer is about, not even the GM, and no player reads it.
//   2. An answer with a row is not told by an older show of the hazard's look, however it is named.
//   3. An answer with no row is told by an older show of a look that stands, and not of one that no longer does.
//   4. Of two answers that share a key and a name, one with a row and one without, neither is told until each may be.
//   5. A hazard's `row` that is not a row's id is left out, and never stops an answer.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let place = '';
let visit = '';
let entry = '';

const PIT = { name: 'The mud pit', trigger: 'Stepped on', row: 'flagstone' };
const hazards = async (listed: unknown) => must(await world.admin.from('library_entries').update({ data: { hazards: listed } }).eq('id', entry).select('id'));

/** The GM's answer to hazard `n`, open to players at once but for its trap. */
async function answer(n: number, name = 'The mud pit in 3'): Promise<string> {
  const { data, error } = await world.gm.db.rpc('record_check', { campaign: world.campaignId, check_key: `trap:${visit}:hazard-${n}`, name, source: 'location', outcome: 'hit', secret: false });
  if (error) throw error;
  return (data as unknown as Row).id as string;
}
const keptRow = async (id: string) => (must(await world.admin.from('trap_answer_rows').select('row_id').eq('check_result_id', id)) as Row[]).map((r) => r.row_id);
const told = async (person: Person, id: string) => must(await person.db.from('check_results').select('id').eq('id', id)).length === 1;
const showRow = async () => must(await world.admin.from('place_row_shows').insert({ campaign_id: world.campaignId, place_id: place, group_number: 1, row_id: 'flagstone', words: { blocks: [{ p: 'One flagstone sits low.' }] }, book_order: 1 }).select('id'));
/** The hazard's look, as a place made from a pack holds it, shown to the party. */
async function lookShown(name = 'The mud pit'): Promise<string> {
  const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: world.campaignId, place_id: place, kind: 'hazard', body: 'A low flagstone', position: 1, gm_value: name }).select('id').single()).id as string;
  must(await world.admin.from('piece_shows').insert({ campaign_id: world.campaignId, group_place_id: visit, piece_id: piece, group_number: 1 }).select('id'));
  return piece;
}

beforeAll(async () => {
  world = await buildWorld();
  const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Reed Chapel', version: '1.0.0' }).select('id').single()).id as string;
  entry = must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'location', pack_entry_id: 'chapel', name: 'The Reed Chapel', data: { hazards: [PIT] } }).select('id').single()).id as string;
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Reed Chapel', pack_id: pack, pack_entry_id: 'chapel', pack_key: '3' }).select('id').single()).id as string;
  visit = must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, place_id: place, group_number: 1 }).select('id').single()).id as string;
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** No answer and no show yet, and the pit alone in the pack. */
async function afresh() {
  for (const table of ['place_row_shows', 'piece_shows', 'place_pieces', 'check_results'] as const) must(await world.admin.from(table).delete().eq('campaign_id', world.campaignId).select('id'));
  await hazards([PIT]);
}

describe('which row an answer is about', () => {
  it("is written by the database alone, and read by the GM alone, also once the player reads the answer", async () => {
    await afresh();
    const id = await answer(0);
    await showRow();
    expect(await told(world.playerA, id)).toBe(true);
    expect(must(await world.gm.db.from('trap_answer_rows').select('row_id').eq('check_result_id', id))).toEqual([{ row_id: 'flagstone' }]);
    expect(must(await world.playerA.db.from('trap_answer_rows').select('row_id'))).toEqual([]);
    for (const person of [world.gm, world.playerA]) {
      expect((await person.db.from('trap_answer_rows').insert({ check_result_id: id, campaign_id: world.campaignId, row_id: 'net' }).select('row_id')).error?.code).toBe('42501');
      expect((await person.db.from('trap_answer_rows').update({ row_id: 'net' }).eq('check_result_id', id).select('row_id')).error?.code).toBe('42501');
      expect((await person.db.from('trap_answer_rows').delete().eq('check_result_id', id).select('row_id')).error?.code).toBe('42501');
    }
  });

  it("is left out when the pack's `row` is no row's id, and the answer is recorded all the same", async () => {
    await afresh();
    for (const listed of [[{ ...PIT, row: 7 }], [{ ...PIT, row: 'Not a row!' }], [{ ...PIT, row: '' }], 'nonsense', null]) {
      await hazards(listed);
      expect(await keptRow(await answer(0)), JSON.stringify(listed)).toEqual([]);
    }
    // Words that are no hazard, then the pit named by its trigger alone, its row padded.
    await hazards(['a word', { row: 'net' }, { trigger: ' Stepped on ', row: ' flagstone ' }]);
    expect(await keptRow(await answer(0, 'Stepped on in 3'))).toEqual(['flagstone']);
  });
});

describe('what an older show still tells', () => {
  it('nothing of an answer that has a row: only that row does', async () => {
    await afresh();
    const id = await answer(0);
    await lookShown();
    expect(await told(world.playerA, id)).toBe(false);
    await showRow();
    expect(await told(world.playerA, id)).toBe(true);
  });

  it('an answer with no row, while the look it showed still stands', async () => {
    await afresh();
    await hazards([{ name: PIT.name }]);
    const id = await answer(0);
    expect(await told(world.playerA, id)).toBe(false);
    const piece = await lookShown();
    expect([await told(world.playerA, id), await told(world.playerB, id)]).toEqual([true, true]);
    must(await world.admin.from('place_pieces').update({ undone: true }).eq('id', piece).select('id'));
    expect([await told(world.playerA, id), await told(world.gm, id)]).toEqual([false, true]);
  });

  // Purpose (#2070): with the place's number kept for the GM, the answer is recorded under the trap's name alone, and the
  // look shown there still tells it.
  it("an answer with no row at a place whose number the pack keeps for the GM, by the trap's name alone", async () => {
    await afresh();
    await hazards([{ name: PIT.name }]);
    const [entry] = must(await world.admin.from('places').select('pack_id, pack_entry_id').eq('id', place)) as Row[];
    const { id: entryId } = must(await world.admin.from('library_entries').select('id').eq('pack_id', String(entry!.pack_id)).eq('pack_entry_id', String(entry!.pack_entry_id)).eq('kind', 'location').single());
    must(await world.admin.from('library_entry_secrets').insert({ id: entryId, pack_id: String(entry!.pack_id), data: { key: '3' } }).select('id'));
    try {
      const id = await answer(0);
      expect(must(await world.gm.db.from('check_results').select('name').eq('id', id))).toEqual([{ name: PIT.name }]);
      expect(await told(world.playerA, id)).toBe(false);
      await lookShown();
      expect(await told(world.playerA, id)).toBe(true);
    } finally {
      must(await world.admin.from('library_entry_secrets').delete().eq('id', entryId).select('id'));
    }
  });

  it('neither of two answers that share a key and a name, one with a row and one without, until each may be told', async () => {
    await afresh();
    await hazards([{ name: PIT.name }]);
    const older = await answer(0);
    await hazards([PIT]);
    const newer = await answer(0);
    await showRow();
    expect([await told(world.playerA, older), await told(world.playerA, newer)]).toEqual([false, false]);
    await lookShown();
    expect([await told(world.playerA, older), await told(world.playerA, newer)]).toEqual([true, true]);
  });
});
