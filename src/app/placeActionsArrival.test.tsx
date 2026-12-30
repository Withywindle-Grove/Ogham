// @vitest-environment jsdom
// Where now?'s step after the move (#1417 item 2, a follow-up of PR 972): the marker set down on a dungeon level
// (#960) runs after the move, and a step that throws must not skip the treasure count of the arrival (LU3, lu-3).
// On the stand-in database; every place and person is invented ("The Gull Tower").
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { countTreasureOnArrival } from './partyXpFeed.ts';
import type { PickedPlace } from './PlacePicker.tsx';
import { usePlaceActions } from './placeActions.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
// The arrival's treasure count, watched: it runs as it does, and each test sees its calls.
vi.mock('./partyXpFeed.ts', async (original) => {
  const real = await original<typeof import('./partyXpFeed.ts')>();
  return { countTreasureOnArrival: vi.fn(real.countTreasureOnArrival) };
});

let world: FakeWorld;
let gmId: string;
let campaign: string;

beforeEach(() => {
  forgetCampaignSetting();
  vi.mocked(countTreasureOnArrival).mockClear();
  world = createFakeDb();
  gmId = world.addPerson('priya@gull.example', 'Priya');
  campaign = world.addCampaign('The Gull Coast', gmId);
  world.tables.places.push({ id: 'p-hall', campaign_id: campaign, name: 'Gate hall', description: '', pack_id: null, pack_entry_id: null, version: 1, undone: false });
  world.signInAs(gmId);
});
afterEach(() => vi.restoreAllMocks());

/** Where now?'s own actions for the party, on an expedition (Where now? moves only then). */
function whereNow() {
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  const user = { id: gmId, roles: { [campaign]: 'gm' } } as CurrentUser;
  const wrapper = ({ children }: { children: ReactNode }) => <ToastHost>{children}</ToastHost>;
  return renderHook(
    () =>
      usePlaceActions({
        db: world.db as unknown as Db,
        user,
        campaign: { id: campaign } as OpenCampaign,
        group: 1,
        groupLabel: null,
        onChanged: () => undefined,
        explain: () => undefined,
      }),
    { wrapper },
  );
}
const placeAt = (id: string) => ({ kind: 'place', place: { id, name: 'Gate hall' } }) as unknown as PickedPlace;

describe('Where now? and the arrival step (#1638)', () => {
  // Purpose: a slow count never holds the move: the step after the move runs, and the move ends, while the count is
  // still running; and the count had started before that step.
  it('does not wait for a slow count, which starts before the step after the move', async () => {
    vi.mocked(countTreasureOnArrival).mockImplementationOnce(() => new Promise(() => undefined));
    const { result } = whereNow();
    const countedBefore: number[] = [];
    await act(async () => {
      await result.current.move(placeAt('p-hall'), async () => {
        countedBefore.push(vi.mocked(countTreasureOnArrival).mock.calls.length);
        return null;
      });
    });
    expect(countedBefore).toEqual([1]);
    // The move has ended: the next one is not held.
    const next = vi.fn(async () => null);
    await act(async () => {
      await result.current.move(placeAt('p-hall'), next);
    });
    expect(next).toHaveBeenCalledTimes(1);
  });

  // Purpose: a refused move (a place the campaign does not have) counts nothing and runs no step after the move.
  it('counts nothing after a refused move', async () => {
    const { result } = whereNow();
    const then = vi.fn(async () => null);
    await act(async () => {
      await result.current.move(placeAt('p-gone'), then);
    });
    expect(world.tables.group_places).toEqual([]);
    expect(then).not.toHaveBeenCalled();
    expect(countTreasureOnArrival).not.toHaveBeenCalled();
  });
});

describe('Where now? with a step after the move (#1417 item 2)', () => {
  // Purpose: on an expedition (Where now? moves only then), the move stands and its treasure is counted even when the
  // step after it (the marker set down on the level) throws.
  it('counts the treasure on an expedition when the step after the move throws', async () => {
    const { result } = whereNow();
    const picked = placeAt('p-hall');
    const thrown = vi.fn(async () => {
      throw new Error('The level could not be read.');
    });
    await act(async () => {
      await result.current.move(picked, thrown).catch(() => undefined);
    });
    expect(thrown).toHaveBeenCalledTimes(1);
    expect(world.tables.group_places.filter((g) => !g.undone).map((g) => g.place_id)).toEqual(['p-hall']);
    expect(vi.mocked(countTreasureOnArrival).mock.calls.map(([, , , input]) => input)).toEqual([{ campaignId: campaign, placeId: 'p-hall', group: 1 }]);
  });
});
