// @vitest-environment jsdom
// FB-9 (#1379; Francis, 18 Dec 2026: saved marching orders leave the app, "Remove past marching orders"): the log no
// longer shows a saved order's lines, though their events stay stored (hard rule 4). Every name invented (hard rule 2).
// Purposes, in plain words:
//   1. Using, saving or deleting a saved order, and the Undo of one, is left out of the log; any other line stays.
//   2. On the Scene's "Recently" lines, a saved order used and then undone shows no line, while a hand move still
//      shows; the events are all still stored.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { RETIRED_LOG_TYPES, shownInLog, type LogEntry, type LogEvent } from '../core/events.ts';
import { undoLatest } from '../core/undo.ts';
import { applyMarchingPreset, loadMarchingOrders, saveMarchingPreset, setMarchingOrder } from '../modules/expedition/marchingPlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { LogView } from './LogView.tsx';

afterEach(cleanup);

function event(id: string, type: string, revertsEventId: string | null = null): LogEvent {
  return {
    ...{ id, seq: 1, type, level: 'simple', actorUserId: null, targetTable: 'marching_orders', targetId: 'order-1' },
    ...{ before: {}, after: {}, fiat: false, reason: null, revertsEventId, requestId: null, createdAt: '2026-12-18T09:00:00Z' },
  };
}
const entry = (main: LogEvent): LogEntry => ({ main, events: [main] }) as LogEntry;

describe('saved marching orders are left out of the log (FB-9)', () => {
  // Purpose 1.
  it('leaves out each saved-order line and the Undo of one, and keeps any other line', () => {
    const types = new Map<string, string>([...RETIRED_LOG_TYPES].map((type, i) => [`e${i}`, type]));
    types.set('move', 'marching.set');
    for (const type of ['marching.usePreset', 'marching.savePreset', 'marching.deletePreset']) {
      expect(shownInLog(entry(event('x', type)), types)).toBe(false);
    }
    for (const id of ['e0', 'e1', 'e2']) expect(shownInLog(entry(event(`undo-${id}`, 'event.undo', id)), types)).toBe(false);
    expect(shownInLog(entry(event('m', 'marching.set')), types)).toBe(true);
    expect(shownInLog(entry(event('undo-move', 'event.undo', 'move')), types)).toBe(true);
  });

  // Purpose 2.
  it('shows no line for a saved order used and undone on the Scene, but still the hand move', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    const ash = world.addCharacter(campaign, 'Ash', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.signInAs(sam);
    const user: CurrentUser = { id: sam, roles: { [campaign]: 'player' } };
    const registry = createAppRegistry();
    const target = { campaignId: campaign, group: 1, playersReorder: true };
    const order = async () => {
      const orders = await loadMarchingOrders(world.db, campaign);
      return orders === 'error' ? null : (orders.find((o) => o.group === 1) ?? null);
    };

    expect((await runCommand(registry, world.db, user, setMarchingOrder, { target, order: await order(), rows: [[wren], [ash]] })).ok).toBe(true);
    expect((await runCommand(registry, world.db, user, saveMarchingPreset, { target, order: await order(), name: 'Ford' })).ok).toBe(true);
    expect((await runCommand(registry, world.db, user, setMarchingOrder, { target, order: await order(), rows: [[ash], [wren]] })).ok).toBe(true);
    const used = await runCommand(registry, world.db, user, applyMarchingPreset, { target, order: await order(), name: 'Ford' });
    expect(used.ok).toBe(true);
    await undoLatest(registry, world.db, user, campaign, 'marching.usePreset', used.ok ? (used.target ?? null) : null);

    render(<LogView db={world.db} user={user} campaignId={campaign} recent={10} />);
    const list = await screen.findByRole('list');
    const words = [...list.querySelectorAll('.log__line')].map((line) => line.textContent ?? '');
    expect(words.some((line) => /moved/i.test(line))).toBe(true);
    expect(words.filter((line) => /saved order|Ford|undid/i.test(line))).toEqual([]);
    for (const type of ['marching.savePreset', 'marching.usePreset', 'event.undo']) {
      expect(world.tables.events.some((e) => e.type === type)).toBe(true);
    }
  });
});
