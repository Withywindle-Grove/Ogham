// The stand-in keeps a trap's Sprung / Not sprung answer as the database does (#1193, private.trap_revealed in
// supabase/migrations/20261222131000_fix_1193_trap_answer_hidden.sql; supabase/tests/fix-1193-trap-answer-hidden.test.ts
// checks the real one). Invented content.
//   Purpose:
//   1. After Downtime a player reads no answer, no log line and no note of a trap the GM never showed.
//   2. The same for a trap whose show the GM undid.
//   3. After Downtime a player reads all three for a trap that was shown, then hidden again; the GM reads them always.
//   4. After Downtime a player reads none of them for a trap shown by a look that no longer stands (#1668).
//   5. The same for a trap whose answer is about a row of the book's text: an older show of its look tells nothing (#1668;
//      src/testing/scenarios/trapTold.scenario.ts has what a show of the row tells).
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';

const CAMPAIGN = 'camp-1';

/** A campaign in Downtime after the pit in 3 was answered Not sprung and the GM noted its line; `show` is the pit's show. */
function trapWorld(show: { shown: boolean; undone: boolean } | null, { lookUndone = false, row = null as string | null } = {}) {
  const world = createFakeDb();
  const gm = world.addPerson('gm@reedmouth.test');
  const player = world.addPerson('player@reedmouth.test');
  const add = (table: keyof typeof world.tables, ...rows: Record<string, unknown>[]) => (world.tables[table] as Record<string, unknown>[]).push(...rows);
  add('members', { campaign_id: CAMPAIGN, user_id: gm, base_role: 'gm' }, { campaign_id: CAMPAIGN, user_id: player, base_role: 'player' });
  add('places', { id: 'crypt', campaign_id: CAMPAIGN, name: 'Flooded crypt', pack_key: '3' });
  add('group_places', { id: 'visit-1', campaign_id: CAMPAIGN, place_id: 'crypt', group_number: 1, undone: false });
  add('place_pieces', { id: 'pit', campaign_id: CAMPAIGN, place_id: 'crypt', kind: 'hazard', body: 'Loose flagstones', gm_value: 'The pit', undone: lookUndone });
  if (row) add('trap_answer_rows', { check_result_id: 'answer', campaign_id: CAMPAIGN, row_id: row });
  if (show) add('piece_shows', { id: 'show-1', campaign_id: CAMPAIGN, group_place_id: 'visit-1', piece_id: 'pit', group_number: 1, ...show });
  add('check_results', { id: 'answer', campaign_id: CAMPAIGN, check_key: 'trap:visit-1:hazard-0', name: 'The pit in 3', revealed: true, undone: false });
  add(
    'events',
    { id: 'line', campaign_id: CAMPAIGN, seq: 1, type: 'check.record', target_table: 'check_results', target_id: 'answer', audience: 'all', reveal_at: 'downtime', before: null, after: {} },
    { id: 'rest', campaign_id: CAMPAIGN, seq: 2, type: 'mode.set', target_table: 'campaigns', target_id: CAMPAIGN, audience: 'all', reveal_at: 'now', before: null, after: { mode: 'downtime' } },
  );
  add('notes', { id: 'note', campaign_id: CAMPAIGN, text: 'They never looked down.', annotates_event_id: 'line', audience: 'all', created_by: gm });
  const reads = async (who: string) => {
    world.signInAs(who);
    const ids = async (table: 'check_results' | 'events' | 'notes') => (((await world.db.from(table).select('id').eq('campaign_id', CAMPAIGN)).data ?? []) as { id: string }[]).map((r) => r.id);
    return { answers: await ids('check_results'), lines: await ids('events'), notes: await ids('notes') };
  };
  return { gm, player, reads };
}

describe("a trap's answer in the stand-in", () => {
  it('stays from a player after Downtime when the GM never showed the trap', async () => {
    const t = trapWorld(null);
    expect(await t.reads(t.player)).toEqual({ answers: [], lines: ['rest'], notes: [] });
  });

  it('stays from a player after Downtime when the GM undid the show', async () => {
    const t = trapWorld({ shown: true, undone: true });
    expect(await t.reads(t.player)).toEqual({ answers: [], lines: ['rest'], notes: [] });
  });

  it('reaches a player after Downtime when the trap was shown, then hidden again, and the GM always', async () => {
    const all = { answers: ['answer'], lines: ['line', 'rest'], notes: ['note'] };
    const shown = trapWorld({ shown: false, undone: false });
    expect(await shown.reads(shown.player)).toEqual(all);
    const unshown = trapWorld(null);
    expect(await unshown.reads(unshown.gm)).toEqual(all);
  });

  it('stays from a player after Downtime when the look that was shown no longer stands', async () => {
    const t = trapWorld({ shown: true, undone: false }, { lookUndone: true });
    expect(await t.reads(t.player)).toEqual({ answers: [], lines: ['rest'], notes: [] });
  });

  it("stays from a player after Downtime when it is about a row of the book's text and only the look was shown", async () => {
    const t = trapWorld({ shown: true, undone: false }, { row: 'flagstone' });
    expect(await t.reads(t.player)).toEqual({ answers: [], lines: ['rest'], notes: [] });
  });
});
