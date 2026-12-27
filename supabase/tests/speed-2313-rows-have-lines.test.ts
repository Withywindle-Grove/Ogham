// The GM's own tap is read once (#2313): on the GM's device a row of `group_place_signals` or `places` that comes with a
// line of the log reloads nothing, for the line does (src/app/rowsAlone.ts). What a device is sent,
// live, on a local stack or the TEST project; invented names.
//   Purpose:
//   1. The GM's eye on a row of a place moves the group's signal, and its line comes with the command's request beside
//      it: a line the GM's other device reloads for, and this one knows as its own.
//   2. A change of a place that the database makes alone brings a line with no person and no request, so it is nobody's own.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

type Row = Record<string, unknown>;
interface Heard {
  table: string;
  row: Row;
  at: number;
}
const SLOW = { timeout: 40_000, interval: 500 };
/** The app's short wait (campaignLog.tsx, SETTLE): a row and its line further apart cost the GM a second read. */
const SETTLE = 400;

let world: World;
let c = '';
let mill = '';
const made = async (table: string, row: Row) => must(await world.admin.from(table).insert(row as never).select('id').single()).id as string;

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
  const pack = await made('packs', { owner_user_id: world.gm.id, name: 'The Eel Mill', kind: 'adventure', format_version: 4 });
  await made('campaign_packs', { campaign_id: c, pack_id: pack, option_choices: {}, priority: 50 });
  const data = { id: 'mill', name: 'The Eel Mill', type: 'location', gm: { text: { blocks: [{ id: 'wheel', p: 'The wheel turns against the stream.' }] } } };
  await made('library_entries', { pack_id: pack, kind: 'location', pack_entry_id: 'mill', name: 'The Eel Mill', data });
  mill = await made('places', { campaign_id: c, name: 'The Eel Mill', pack_id: pack, pack_entry_id: 'mill' });
  const trip = must(await world.gm.db.rpc('start_expedition', { campaign: c, mode_id: 'dungeon' })) as unknown as { id: string };
  await made('group_places', { campaign_id: c, expedition_id: trip.id, group_number: 1, place_id: mill });
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** All the GM's device is sent of the log and the two tables, from the moment it is sent anything. */
async function listening(): Promise<{ heard: Heard[]; stop: () => Promise<unknown> }> {
  const heard: Heard[] = [];
  const channel = world.gm.db.channel(`lines-${crypto.randomUUID()}`);
  for (const table of ['events', 'group_place_signals', 'places']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `campaign_id=eq.${c}` }, (payload) => heard.push({ table, row: payload.new as Row, at: Date.now() }));
  }
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') resolve();
      else if (status !== 'CLOSED') reject(error ?? new Error(status));
    });
  });
  // A channel says it is in a moment before its changes are sent: the database's own small changes, until one is heard.
  let words = 0;
  await vi.waitFor(async () => {
    words += 1;
    must(await world.admin.from('places').update({ description: `Reeds, ${words}.` }).eq('id', mill).select('id'));
    expect(heard.some(({ table }) => table === 'places')).toBe(true);
    expect(heard.some(({ table }) => table === 'events')).toBe(true);
  }, SLOW);
  return { heard, stop: () => world.gm.db.removeChannel(channel) };
}

describe("the line beside a players' row, on the GM's device", () => {
  it('comes with the request of the eye that was tapped, and with none for a change by the database alone', async () => {
    const { heard, stop } = await listening();
    try {
      // Purpose 2.
      const alone = heard.find(({ table, row }) => table === 'events' && row.target_table === 'places')!;
      expect(alone.row).toMatchObject({ target_id: mill, actor_user_id: null, request_id: null });

      // Purpose 1.
      const before = heard.length;
      const db = world.gm.db as unknown as Db;
      expect(await runCommand(createAppRegistry(), db, (await loadCurrentUser(db))!, showBookRow, { campaignId: c, placeId: mill, group: 1, rowId: 'wheel' })).toMatchObject({ ok: true });
      const since = () => heard.slice(before);
      await vi.waitFor(() => {
        expect(since().some(({ table }) => table === 'group_place_signals')).toBe(true);
        expect(since().some(({ row }) => row.target_table === 'place_row_shows')).toBe(true);
      }, SLOW);
      const signal = since().find(({ table }) => table === 'group_place_signals')!;
      const line = since().find(({ row }) => row.target_table === 'place_row_shows')!;
      expect(line.row).toMatchObject({ actor_user_id: world.gm.id, request_id: expect.any(String) as string });
      expect(Math.abs(signal.at - line.at)).toBeLessThan(SETTLE);
    } finally {
      await stop();
    }
  }, 120_000);
});
