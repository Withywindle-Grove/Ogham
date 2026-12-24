// The ways the GM's Hidden here keeps though a part is switched off, and what it reads (#2086's second review). A way
// the GM has shown stays there: the players still have it (`campaign_ways_on`), and its eye is the one place to take it
// back (hard rule 5). What the pack keeps for the GM alone counts too: a part, and that a way is hidden. A number kept
// so is in the GM's words, never in the label that the reveal stores. Invented pack and places; the stand-in database.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { loadHiddenHere } from './hiddenHere.ts';

let world: FakeWorld;
let campaign: string;

/** An entry of the pack; `kept` is its part that only the GM reads. */
const entry = (kind: string, id: string, name: string, data: Record<string, unknown>, kept?: Record<string, unknown>) => {
  world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
  if (kept) world.tables.library_entry_secrets.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', data: { ...kept, gmOnly: Object.keys(kept) } });
};
/** A way from the road, a turn long. */
const way = (to: string, data: Record<string, unknown>, kept?: Record<string, unknown>) => entry('route', `road-${to}`, `road-${to}`, { from: 'road', to, travel: { value: 1, unit: 'turn' }, ...data }, kept);
const reveal = (shown: boolean) => {
  world.tables.way_reveals = [{ id: 'reveal-crypt', campaign_id: campaign, pack_id: 'pack-fen', route_entry_id: 'road-crypt', label: 'Crypt', shown, undone: false }];
};
/** The ways Hidden here lists on the road: where each leads, and whether the players have it. */
const hidden = async () => {
  const read = await loadHiddenHere(world.db as unknown as Db, campaign, { id: 'place-road', packId: 'pack-fen', entryId: 'road' });
  return read!.routes.map((r) => ({ label: r.label, detail: r.detail, shown: r.shown }));
};

beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Marches', version: '1', kind: 'supplement', format_version: 4, source: '', notes: '', updated_at: '2026-12-23T00:00:00Z', extra_meta: { $parts: [{ id: 'chapel', name: 'The Sunken Chapel', kind: 'adventure' }] } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Marches', option_choices: {}, overrides: {}, priority: 1 });
  entry('location', 'road', 'Fen Road', {});
  world.signInAs(gm);
});

describe('Hidden here', () => {
  // Purpose: the leak itself. The GM showed the way to the crypt, then switched the chapel off: the way stays, marked shown, until the GM hides it again.
  it.fails('keeps a way the players have, though its part is off, until it is hidden again', async () => {
    entry('location', 'crypt', 'Crypt', { part: 'chapel' });
    way('crypt', { hidden: true, part: 'chapel' });
    reveal(true);
    expect(await hidden()).toEqual([{ label: 'Crypt', detail: 'to Crypt', shown: true }]);
    reveal(false);
    expect(await hidden()).toEqual([]);
  });

  // Purpose: that a way is hidden, and a number, may be the GM's alone in the pack. The way is listed; the label the reveal stores has no such number.
  it.fails('lists a way whose secret the pack keeps for the GM, and keeps the GM’s number out of its label', async () => {
    entry('location', 'cellar', 'Cellar', {}, { key: '7' });
    way('cellar', {}, { hidden: true });
    expect(await hidden()).toEqual([{ label: 'Cellar', detail: 'to 7. Cellar', shown: false }]);
  });

  // Purpose: a part that the pack keeps for the GM switches its places too: of two hidden ways, the one to the chapel's crypt is left out.
  it.fails('reads a part that the pack keeps for the GM', async () => {
    entry('location', 'crypt', 'Crypt', {}, { part: 'chapel' });
    entry('location', 'cellar', 'Cellar', {});
    way('crypt', { hidden: true });
    way('cellar', { hidden: true });
    expect((await hidden()).map((r) => r.label)).toEqual(['Cellar']);
  });
});
