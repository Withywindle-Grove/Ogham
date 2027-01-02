// @vitest-environment jsdom
// An open Move on follows another group's visit (#345): a way with `opensAfter` opens when any group of the campaign
// has been at its place. The GM's whole Scene on the stand-in database, the party in two groups, invented places only.
// In plain words:
//   1. Move on is open and lists no way to the Loft. The other group arrives at the Eel Market, and the list stays as it
//      was; it arrives at the Cellar, on another device, and the list, never closed, offers the Loft.
// Move on lists the ways of the party's first group (moveOnWays.ts), so the group that goes to the Cellar is Group 2.
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openMoveOn, openScene } from '../testing/stepScene.tsx';
import { drownedMill, fenRules, stepTable, underWay } from '../testing/stepWorlds.ts';
import { travelRow } from '../testing/travel.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Purpose 1.
it('offers the way that opens after the Cellar once the other group is there, without closing the list', async () => {
  const t = stepTable(world, { split: true });
  fenRules(world, t);
  drownedMill(world, t, await underWay(world, t, 'creep'));
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-mill', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('location', 'cellar', 'The Cellar', { type: 'location', key: '6', parentId: 'mill' });
  entry('location', 'loft', 'The Loft', { type: 'location', key: '7', parentId: 'mill' });
  entry('route', 'hall-loft', 'hall-loft', { from: 'hall', to: 'loft', opensAfter: 'cellar', travel: [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }] });
  world.tables.places.push({ ...world.tables.places.find((p) => p.id === 'place-vault')!, id: 'place-cellar', name: 'The Cellar', pack_entry_id: 'cellar', pack_key: '6' });
  const s = await openScene(world, t);
  const list = await openMoveOn();
  await s.record.quiet();
  const market = () => list.getByRole('button', { name: travelRow('3. The Eel Market', 'walk, 10 minutes') });
  expect(market()).toBeTruthy();
  expect(list.queryByText(/The Loft/)).toBeNull();

  /** Group 2 arrives somewhere, as the GM's other device moves it: a request that is none of this page's own. */
  const groupTwoArrives = async (place: string) => {
    const tag = encodeEventTag({ type: 'place.set', level: 'simple', requestId: crypto.randomUUID() });
    await act(async () => {
      const { error } = await world.db.rpc('set_group_place_at' as never, { campaign: t.campaign, group_no: 2, place } as never).setHeader('x-grimoire-command', tag);
      expect(error).toBeNull();
    });
    await s.record.quiet();
  };
  await groupTwoArrives('place-market');
  expect(market()).toBeTruthy();
  expect(list.queryByText(/The Loft/)).toBeNull();
  await groupTwoArrives('place-cellar');
  // `list` is bound to the dialog opened above, so a list closed and opened again would not pass.
  await waitFor(() => expect(list.getByRole('button', { name: travelRow('7. The Loft', 'walk, 10 minutes') })).toBeTruthy());
}, 30000);
