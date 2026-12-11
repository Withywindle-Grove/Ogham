// The familiar mark of a group's turn (DT1 of docs/specs/dungeon-turn.md; DT-A's `turn_states`): the read the GM's turn
// tile makes to know whether the familiar formula applies. Invented campaign and people.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { loadTurnFamiliar } from './turnFamiliar.ts';

function lampCellar() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Lamp Cellar', gm);
  world.signInAs(gm);
  const db = world.db as unknown as Db;
  const mark = async (group: number, familiar: boolean) => {
    const { error } = await db.rpc('set_turn_familiar', { campaign, party_group: group, familiar });
    expect(error).toBeNull();
  };
  return { world, campaign, db, mark };
}

describe("a group's familiar mark (DT1)", () => {
  // Purpose: a turn nobody has marked is not familiar ground.
  it('reads false with no mark', async () => {
    const c = lampCellar();
    expect(await loadTurnFamiliar(c.db, c.campaign, 1)).toBe(false);
  });

  // Purpose: the GM's switch marks only that group's turn; another group keeps its ordinary rate.
  it("reads the group's own live mark", async () => {
    const c = lampCellar();
    await c.mark(2, true);
    expect(await loadTurnFamiliar(c.db, c.campaign, 2)).toBe(true);
    expect(await loadTurnFamiliar(c.db, c.campaign, 1)).toBe(false);
  });

  // Purpose: switching the mark off reads as not familiar.
  it('reads false once the GM switches it off', async () => {
    const c = lampCellar();
    await c.mark(1, true);
    await c.mark(1, false);
    expect(await loadTurnFamiliar(c.db, c.campaign, 1)).toBe(false);
  });

  // Purpose: Next turn closes the mark, so the next turn starts at the ordinary rate.
  it('reads false once the turn is closed', async () => {
    const c = lampCellar();
    await c.mark(1, true);
    for (const row of c.world.tables.turn_states) row.closed = true;
    expect(await loadTurnFamiliar(c.db, c.campaign, 1)).toBe(false);
  });

  // Purpose: a mark taken back with Undo no longer counts.
  it('reads false for an undone mark', async () => {
    const c = lampCellar();
    await c.mark(1, true);
    for (const row of c.world.tables.turn_states) row.undone = true;
    expect(await loadTurnFamiliar(c.db, c.campaign, 1)).toBe(false);
  });
});
