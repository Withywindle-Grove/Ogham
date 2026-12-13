// One read of what a character carries (loop 9a, review fixes B on PR 1009, nit 2; cs-22), through the test database
// stand-in. Invented names only (hard rule 2): Wren carries the Thornhilt blade (a pack item with a power) and a coil of
// rope she asked for, still waiting for the GM. Purposes:
//   1. One read of the lines gives both answers: the pack items' ids (a waiting line counts, as `requires.item` reads
//      it) and the lines as their powers are read (a waiting line gives none).
//   2. A failed read says so: the answer is null, never an empty pack.
import { describe, expect, it, vi } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadCarriedLines } from './restLoad.ts';

function wrenCarries() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Reed Marches', gm);
  const wren = world.addCharacter(campaign, 'Wren');
  const ability = { name: 'Bolster courage', note: 'Casts Unmake fear', uses: { count: 1, per: 'day' } };
  world.tables.inventory_lines.push(
    { id: 'line-blade', campaign_id: campaign, actor_id: wren, name: 'Thornhilt blade', source_entry_id: 'thornhilt', item_data: { abilities: [ability] }, approval: 'approved' },
    { id: 'line-rope', campaign_id: campaign, actor_id: wren, name: 'Coil of rope', source_entry_id: 'rope', item_data: {}, approval: 'pending' },
  );
  world.signInAs(gm);
  return { world, wren, db: world.db as unknown as Db };
}

describe('one read of what a character carries', () => {
  it.fails('gives the pack items’ ids and the lines with their powers from one read', async () => {
    const t = wrenCarries();
    const from = vi.spyOn(t.db, 'from');
    const found = await loadCarriedLines(t.db, t.wren);
    expect(from.mock.calls.filter(([table]) => table === 'inventory_lines')).toHaveLength(1);
    expect(found && [...found.ids].sort()).toEqual(['rope', 'thornhilt']);
    expect(found?.held.map((h) => h.name)).toEqual(['Thornhilt blade']);
    expect(found?.held[0]?.details.abilities).toHaveLength(1);
  });

  it.fails('says a failed read is a failure (null), never an empty pack', async () => {
    const t = wrenCarries();
    t.world.failTable('inventory_lines', 'Failed to fetch');
    const failed = await loadCarriedLines(t.db, t.wren);
    t.world.failTable('inventory_lines', null);
    const read = await loadCarriedLines(t.db, t.wren);
    expect(failed).toBeNull();
    expect(read).not.toBeNull();
  });
});
