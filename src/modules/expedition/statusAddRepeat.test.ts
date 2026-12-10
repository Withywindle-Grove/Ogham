// A repeat of + Status answers what its first run answered (FX3 review round 2; the review's Important 1). add_status
// answers a repeat (the same request id, a network retry) with the statuses the first run put on or changed; the
// command must keep them, and still leave out a status a character had from an earlier request and kept unchanged.
// Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { rowWorld, type RowWorld } from '../../testing/answeredRows.ts';
import { addStatus, type NewStatus } from './statusPlay.ts';

const soaked: NewStatus = { name: 'Soaked', condition: null, timer: null, secret: false };

/** Wren, as + Status's target names her. */
const wren = (w: RowWorld) => ({ id: w.wrenId, campaignId: w.campaignId, ownerUserId: w.player.id });

/** Runs + Status as the GM, under this request id. */
async function add(w: RowWorld, characters: { id: string; campaignId: string; ownerUserId: string }[], status: NewStatus, requestId: string) {
  const result = await runCommand(createAppRegistry(), w.fake.db, w.gm, addStatus, { target: { campaignId: w.campaignId, characters, secret: false }, status }, { requestId });
  if (!result.ok) throw new Error(result.message);
  return result.value.map((s) => s.id);
}

describe('+ Status, sent again with the same request id', () => {
  // Purpose: a retried + Status answers the status its first run put on, so the toast's Undo still has its row.
  it.fails('answers the status the first run put on', async () => {
    const w = rowWorld();
    w.fake.signInAs(w.gm.id);
    const requestId = crypto.randomUUID();
    const first = await add(w, [wren(w)], soaked, requestId);
    expect(first).toHaveLength(1);
    expect(await add(w, [wren(w)], soaked, requestId)).toEqual(first);
    expect(w.fake.tables.character_statuses).toHaveLength(1);
  });

  // Purpose: a retried add that stacked onto a running status answers that status, as its first run did, and adds
  // nothing more.
  it.fails('answers the status the first run stacked onto', async () => {
    const w = rowWorld();
    w.fake.signInAs(w.gm.id);
    const stacking: NewStatus = { ...soaked, stacks: true };
    await add(w, [wren(w)], stacking, crypto.randomUUID());
    const requestId = crypto.randomUUID();
    const first = await add(w, [wren(w)], stacking, requestId);
    expect(await add(w, [wren(w)], stacking, requestId)).toEqual(first);
    expect(w.fake.tables.character_statuses[0]).toMatchObject({ stacks: 2 });
  });

  // Purpose: on a retry too, a status a character had from an earlier request, left as it was, stays out of the
  // answer: only the other character's new one comes back.
  it.fails("leaves out a status kept from before, on the first run and the repeat", async () => {
    const w = rowWorld();
    w.fake.signInAs(w.gm.id);
    await add(w, [wren(w)], soaked, crypto.randomUUID());
    const kept = w.fake.tables.character_statuses[0]!.id as string;
    const moss = w.fake.addCharacter(w.campaignId, 'Moss', { ownerId: w.player.id });
    const both = [wren(w), { id: moss, campaignId: w.campaignId, ownerUserId: w.player.id }];
    const requestId = crypto.randomUUID();
    const first = await add(w, both, soaked, requestId);
    expect(first).toHaveLength(1);
    expect(first).not.toContain(kept);
    expect(await add(w, both, soaked, requestId)).toEqual(first);
  });
});
