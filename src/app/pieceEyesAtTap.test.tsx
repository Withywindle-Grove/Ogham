// @vitest-environment jsdom
// The eye of a picture made by hand turns at the tap, before the database answers (#2315, second half), as the GM's page
// holds it: from the campaign store's one read of his Scene. On the stand-in database, the answers held back. Invented
// names only. In plain words:
//   1. The eye turns while the answer is out, and stays turned once it is in; until then nothing is shown to players.
//   2. A refused tap turns it back and says why.
//   3. Two quick taps end as the second one left it.
// The eyes of the book's rows, a hazard's row among them, are bookRowEyes' tests'; Hidden here, which had a hazard's own
// eye, went (#2364).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { PictureSection } from './PlaceCard.tsx';
import { useGmScene } from './useCampaignStore.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let me: CurrentUser;

/** The party at a gate hall with a picture; nothing shown yet. */
beforeEach(() => {
  world = createFakeDb();
  localStorage.clear();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Gull Tower', gm);
  me = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const at = '2026-12-11T12:00:00Z';
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  world.tables.places.push({
    id: 'place-gate', campaign_id: campaign, name: 'Gate hall', description: '', version: 1, undone: false, created_by: gm, pack_id: null, pack_entry_id: null, pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: at, updated_at: at,
  });
  world.tables.group_places.push({ id: 'visit-gate', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'place-gate', shown: true, moved_on: false, undone: false, created_at: at });
  world.tables.place_pieces.push({ id: 'piece-picture', place_id: 'place-gate', campaign_id: campaign, kind: 'picture', body: '', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', version: 1, undone: false, created_at: at, asset_id: 'asset-gate' });
  world.signInAs(gm);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const nothing = () => undefined;
/** The picture, drawn from the store's read as the GM's page draws it. */
function Page() {
  const row = useGmScene(world.db, me.id, campaign).value?.place.groupPlaces?.get(1);
  if (!row?.place || !row.picture) return null;
  return <PictureSection db={world.db} user={me} campaign={{ id: campaign, name: 'The Gull Tower', role: 'gm', line: null }} place={row.place} row={row} picture={row.picture} onChanged={nothing} />;
}

const eye = () => screen.getByRole('button', { name: /^(Show players the picture|Hide the picture from players)$/ });

async function open() {
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={me} campaignId={campaign}>
        <Page />
      </CampaignLog>
    </ToastHost>,
  );
  await waitFor(() => eye());
}

/** Holds back every answer of the piece eye until `answer`; with `refused`, that is what they then say. */
function hold() {
  const { promise: gate, resolve: open } = Promise.withResolvers<string | undefined>();
  const rpc = world.db.rpc.bind(world.db) as (n: string, a: unknown) => PromiseLike<unknown>;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    if (name !== 'show_place_piece') return rpc(name, args);
    let tag: [string, string] | null = null;
    const run = gate.then((refused) => {
      if (refused) return { data: null, error: { code: 'P0001', message: refused } };
      const call = rpc(name, args) as PromiseLike<unknown> & { setHeader?: (k: string, v: string) => unknown };
      if (tag) call.setHeader?.(...tag);
      return call;
    });
    const held = Object.assign(run, { setHeader: (key: string, value: string) => ((tag = [key, value]), held), abortSignal: () => held });
    return held;
  }) as never);
  return (refused?: string) => act(async () => (open(refused), await gate, await new Promise((done) => setTimeout(done, 50))));
}
const isOn = () => eye().getAttribute('aria-pressed') === 'true';
/** The pieces that the group is shown now. */
const shownToPlayers = () => world.tables.piece_shows.filter((s) => s.shown && !s.undone).map((s) => s.piece_id);

describe('the eye of the picture, at the tap (#2315)', () => {
  // Purpose 1.
  it('turns before the answer, and the players see it only with the answer', async () => {
    await open();
    const answer = hold();
    expect(isOn()).toBe(false);
    await userEvent.click(eye());
    await waitFor(() => expect(isOn()).toBe(true));
    expect(shownToPlayers()).toEqual([]);
    await answer();
    await waitFor(() => expect(shownToPlayers()).toEqual(['piece-picture']));
    expect(isOn()).toBe(true);
  });

  // Purpose 2.
  it('turns back and says why when it is refused', async () => {
    await open();
    const answer = hold();
    await userEvent.click(eye());
    await waitFor(() => expect(isOn()).toBe(true));
    await answer('The lamp is out.');
    await waitFor(() => expect(isOn()).toBe(false));
    expect((await screen.findAllByText(/The lamp is out\./)).length).toBeGreaterThan(0);
    expect(shownToPlayers()).toEqual([]);
  });

  // Purpose 3.
  it('ends as the second of two quick taps left it', async () => {
    await open();
    const answer = hold();
    await userEvent.click(eye());
    await waitFor(() => expect(isOn()).toBe(true));
    await userEvent.click(eye());
    await waitFor(() => expect(isOn()).toBe(false));
    await answer();
    await waitFor(() => expect(world.tables.piece_shows).toHaveLength(1));
    await waitFor(() => expect(shownToPlayers()).toEqual([]));
    expect(isOn()).toBe(false);
  });
});
