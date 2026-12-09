// @vitest-environment jsdom
// Review S2 of the device copy loop (PR 908; DC8 #894; dc-2, story 42): on a player's own Scene the statuses and the
// party's groups (with the camps) draw a change of the store's value at once, without waiting for a read of the
// campaign's settings, which stay outside the store (pa-9). Purposes:
//   1. The status book shows a status the store's value gained while the campaign's settings are still being read.
//   2. The party's groups part shows a change the store's value brought while the settings and the scene's pictures are
//      still being read.
// Invented names only.
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { CharacterStatus } from '../modules/expedition/statusPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { useStatusBook } from './Statuses.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** A request that never answers, whatever is chained on it. */
const never: unknown = new Proxy(() => undefined, {
  get: (_target, name) => (name === 'then' ? () => undefined : () => never),
  apply: () => never,
});

/** From now on, the campaign's settings (and the scene's pictures) are read but never answered. */
function holdSettings() {
  const from = world.db.from.bind(world.db) as (relation: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'from').mockImplementation(((relation: string) => (relation === 'campaigns' ? never : from(relation))) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => (name === 'scene_pictures' ? never : rpc(name, args))) as never);
}

const status = (id: string, campaignId: string, actorId: string): CharacterStatus =>
  ({ id, campaignId, actorId, name: 'Soaked', conditionId: null, icon: null, stacks: 1, stacking: false, levels: null, level: null, source: 'typed', note: null, startedAt: 0, endsAt: null, totalSeconds: null, unit: null, secret: false, version: 1 }) as CharacterStatus;

describe("the store's value drawn at once (review S2)", () => {
  it.fails('shows a status the store gained while the settings are still being read', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    world.signInAs(sam);
    const user = { id: sam, roles: { [campaign]: 'player' } } as CurrentUser;
    const scene = { clock: { seconds: 0 } };
    const { result, rerender } = renderHook(({ statuses }) => useStatusBook(world.db, user, campaign, 0, { statuses, scene }), { initialProps: { statuses: [] as CharacterStatus[] } });
    await waitFor(() => expect(result.current.book).not.toBeNull());
    holdSettings();
    rerender({ statuses: [status('status-soaked', campaign, wren)] });
    await waitFor(() => {
      const book = result.current.book;
      expect(book !== null && book !== 'error' ? book.statuses.map((s) => s.id) : book).toEqual(['status-soaked']);
    });
  });

  it.fails("shows the party's groups' change while the settings and pictures are still being read", async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    world.addMember(campaign, sam, 'player', wren);
    const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
    world.signInAs(sam);
    render(
      <ToastHost>
        <PartyGroups db={world.db} user={users.sam} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'player', line: null }} />
      </ToastHost>,
    );
    expect(await screen.findByRole('heading', { name: 'Marching order' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Somewhere new' })).toBeNull();
    // This device's settings and pictures reads hang from now; the GM starts an expedition.
    holdSettings();
    await act(async () => {
      world.signInAs(gm);
      await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
      world.signInAs(sam);
    });
    expect(await screen.findByRole('heading', { name: 'Somewhere new' }, { timeout: 3000 })).toBeTruthy();
  });
});
