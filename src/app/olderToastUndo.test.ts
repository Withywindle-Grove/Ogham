// Toasts stand side by side (std-49; docs/specs/motion.md, MOT10; #2830), so an older one's Undo is tapped while a newer
// change of the same kind stands. Against the stand-in database: each Undo reaches the change its own toast told of.
// Invented names only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import { findLatestChange, undoLatest } from '../core/undo.ts';
import { addItem, removeItem, type CarrierRef } from '../modules/inventory/inventory.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { answeredRow, whyNotUndone } from './undoWords.ts';

const registry = createAppRegistry();
let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let wren: CarrierRef;

const lineOf = (name: string) => world.tables.inventory_lines.find((l) => l.name === name);
const qtyOf = (name: string) => lineOf(name)?.qty;

async function drop(name: string, qty: number): Promise<ChangeTarget | null> {
  const line = lineOf(name)!;
  const done = await runCommand(registry, world.db, gm, removeItem, { line: { id: String(line.id), carrier: wren, version: Number(line.version) }, qty, of: Number(line.qty) });
  expect(done.ok).toBe(true);
  return answeredRow(done);
}
const undo = async (on: ChangeTarget | null) => whyNotUndone(await undoLatest(registry, world.db, gm, campaign, removeItem.name, on));

beforeEach(async () => {
  world = createFakeDb();
  const gmId = world.addPerson('gm@example.test');
  campaign = world.addCampaign('The Reed Marches', gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } };
  const actorId = world.addCharacter(campaign, 'Wren', { ownerId: gmId });
  wren = { campaignId: campaign, actorId, locationId: null, ownerUserId: gmId, archived: false };
  world.signInAs(gmId);
  for (const name of ['Reed torch', 'Eel bait']) {
    const added = await runCommand(registry, world.db, gm, addItem, { carrier: wren, item: { libraryEntryId: null, name, category: 'light', weightCoin: 1, slots: 1, stack: 5 }, qty: 10, howGot: 'found' });
    expect(added.ok).toBe(true);
  }
});

describe('the Undo of an older toast', () => {
  // Purpose: two drops of two things; the older Undo brings back the first thing and leaves the second dropped.
  it('undoes its own drop, and the newer one stays', async () => {
    const torches = await drop('Reed torch', 3);
    await drop('Eel bait', 2);
    expect(await undo(torches)).toBeNull();
    expect([qtyOf('Reed torch'), qtyOf('Eel bait')]).toEqual([10, 8]);
  });

  // Purpose: two drops from one stack; the older Undo never undoes the newer drop in its place. It is refused in the
  // log's own words, and undone newest first both come back.
  it('on the same stack is refused while the newer drop stands, and never undoes that one', async () => {
    const first = await drop('Reed torch', 1);
    const second = await drop('Reed torch', 5);
    expect(await undo(first)).toMatch(/changed since/);
    expect(qtyOf('Reed torch')).toBe(4);
    expect(await undo(second)).toBeNull();
    expect(qtyOf('Reed torch')).toBe(9);
    expect(await undo(first)).toBeNull();
    expect(qtyOf('Reed torch')).toBe(10);
  });

  // Purpose: a command whose database function logs under an id of its own still has an Undo: its newest change.
  it('falls back to the newest change where no line has its request', async () => {
    const on = (await drop('Reed torch', 1))!;
    const own = await findLatestChange(world.db, campaign, removeItem.name, gm.id, on);
    const other = await findLatestChange(world.db, campaign, removeItem.name, gm.id, { ...on, request: crypto.randomUUID() });
    expect(own.kind).toBe('found');
    expect(other).toEqual(own);
  });
});
