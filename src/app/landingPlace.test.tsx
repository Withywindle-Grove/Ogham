// @vitest-environment jsdom
// No way back to a landing place (FX3-2, #812, fx3-1; page 77, 77-D1): once the party has left an Area's arrival place,
// the GM's Where to? and Move on (one list, `MoveOnWiring`, which the place page draws) no longer list it. Clicked
// against the stand-in database. Invented places. The tests, purpose first:
//   - After the party has stood at the arrival place and moved on, the list has no row for it; its other ways stay.
//   - Before the party has ever reached the arrival place, it is listed as it was.
//   - In an Area with no arrival place, a place the party has left is listed as it was.
//   - Only the group's own landing counts: another group that stood there and moved on leaves it listed (story 9).
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MoveOnWiring } from './MoveOn.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
});
afterEach(() => cleanup());

/**
 * The Area "The Reed Harbour" (arrival "1. The Jetty" when `arrival`), with "2. The Islet" and "3. The Sea Cave". The
 * party stands at the Islet; when `left`, it stood at the Jetty earlier in the expedition and moved on (group `leftBy`:
 * 1, the party's group here, unless another group did).
 */
async function table({ arrival, left, leftBy = 1 }: { arrival: boolean; left: boolean; leftBy?: number }) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const pack = (id: string, name: string, kind: string) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  };
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  pack('pack-fen', 'Fen Rules', 'setting');
  entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', {
    exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {} }] },
  });
  pack('pack-mere', 'Mere Tower', 'adventure');
  entry('pack-mere', 'location', 'harbour', 'The Reed Harbour', { type: 'area', mode: 'pointToPoint', ...(arrival ? { arrivalId: 'jetty' } : {}) });
  entry('pack-mere', 'location', 'jetty', 'The Jetty', { key: '1', type: 'location', parentId: 'harbour' });
  entry('pack-mere', 'location', 'islet', 'The Islet', { key: '2', type: 'location', parentId: 'harbour' });
  entry('pack-mere', 'location', 'cave', 'The Sea Cave', { key: '3', type: 'location', parentId: 'harbour' });
  entry('pack-mere', 'route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] });
  entry('pack-mere', 'route', 'islet-cave', 'islet-cave', { from: 'islet', to: 'cave', travel: [{ by: 'walk', name: 'Walking', value: 2, unit: 'turn' }] });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  const place = (id: string, entryId: string, name: string) =>
    world.tables.places.push({
      id, campaign_id: campaign, name, description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mere', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-09T00:00:00Z', updated_at: '2026-12-09T00:00:00Z',
    });
  place('place-islet', 'islet', 'The Islet');
  const visit = (id: string, placeId: string, minutesAgo: number, movedOn: boolean, group = 1) =>
    world.tables.group_places.push({ id, campaign_id: campaign, expedition_id: expedition, group_number: group, place_id: placeId, shown: true, created_at: new Date(Date.now() - minutesAgo * 60000).toISOString(), undone: false, moved_on: movedOn });
  if (left) {
    place('place-jetty', 'jetty', 'The Jetty');
    visit('visit-jetty', 'place-jetty', 10, true, leftBy);
  }
  visit('visit-islet', 'place-islet', 1, false);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { campaign, expedition, user };
}

/** The GM's list of ways on from where the party stands, as the place page draws it. */
async function waysOn(t: Awaited<ReturnType<typeof table>>) {
  render(
    <ToastHost>
      <SceneMoveProvider>
        <MoveOnWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} onClose={() => undefined} onElsewhere={() => undefined} onBlocked={() => undefined} />
      </SceneMoveProvider>
    </ToastHost>,
  );
  const list = within(await screen.findByRole('dialog'));
  await list.findByRole('button', { name: 'Walking, 2 turns, to 3. The Sea Cave' });
  return list;
}

describe('No way back to a landing place (FX3-2)', () => {
  // Purpose: once the party has left the Area's arrival place, Where to? and Move on no longer offer the way back to it.
  it('leaves out the arrival place the party has left, and keeps the other ways', async () => {
    const list = await waysOn(await table({ arrival: true, left: true }));
    expect(list.queryByRole('button', { name: 'Rowing, 1 turn, to 1. The Jetty' })).toBeNull();
    expect(list.queryByText(/The Jetty/)).toBeNull();
    // The GM's "Somewhere else…" still stands, the way back for the rare case (story 8).
    expect(list.getByRole('button', { name: /Somewhere else/ })).toBeTruthy();
  });

  // Purpose: before the party has ever reached the arrival place, it is offered as it was.
  it('lists the arrival place before the party first reaches it', async () => {
    const list = await waysOn(await table({ arrival: true, left: false }));
    expect(list.getByRole('button', { name: 'Rowing, 1 turn, to 1. The Jetty' })).toBeTruthy();
  });

  // Purpose: in an Area whose pack names no arrival place, a place the party has left is offered as it was.
  it('lists a place left in an Area with no arrival place', async () => {
    const list = await waysOn(await table({ arrival: false, left: true }));
    expect(list.getByRole('button', { name: 'Rowing, 1 turn, to 1. The Jetty' })).toBeTruthy();
  });

  // Purpose (story 9): in a split party, a group that never landed keeps its way in, though another group has left
  // the arrival place.
  it('lists the arrival place another group has left', async () => {
    const list = await waysOn(await table({ arrival: true, left: true, leftBy: 2 }));
    expect(list.getByRole('button', { name: 'Rowing, 1 turn, to 1. The Jetty' })).toBeTruthy();
  });
});
