// @vitest-environment jsdom
// The Scene's time part on the campaign store (perf P3a, #726; docs/specs/performance-store.md, Moving the screens,
// Seam 2): a player's own SceneTime reads its player path from public.scene_for_players through the store, the same
// slice as the party groups part, with the fake database's own reads behind it. What it checks, in plain words:
//   * the time part's player reads (the scene, reminders, lights, groups, marchers, rests, camps, travel, statuses,
//     weather, calls, revealed words, the last place shown and its check) are read only inside the Scene's one read;
//   * the time part and the party groups part share that one read;
//   * the campaign's tick reads again and the time part changes in place;
//   * the GM's Scene and his view as a player keep their own reads and never read the store (⚑ 17);
//   * no answer with nothing read says the time couldn't load, and Try again reads the store again.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

/**
 * The reads the time part made on its own for a player, now parts of the Scene's one read, and how many times the
 * fake's scene_for_players reads each per answer (two reads of sessions and expeditions: the open one and the newest).
 * Not campaign_clocks or actors (the names and the marchers): the find card in the slot (`useSceneFinds`, through
 * packFinds.ts, P3b's) still reads both on its own; the time part's reads of them are inside the one read.
 */
const TABLES: Record<string, number> = {
  sessions: 2,
  expeditions: 2,
  reminders: 1,
  character_lights: 1,
  party_group_members: 1,
  character_rests: 1,
  camps: 1,
  travel_groups: 1,
  group_lost: 1,
  weather_rolls: 1,
  carrier_loads: 1,
  character_statuses: 1,
  hook_sends: 1,
  calls_seen: 1,
};
const RPCS = ['known_places_campaign', 'encounter_check_for_players', 'revealed_words'];

/** A table of two: the GM and Sam, whose character Wren is on an expedition; a session runs. */
async function table(options: { expedition?: boolean } = {}) {
  const gm = world.addPerson('priya@weirs.example', 'Priya');
  const sam = world.addPerson('sam@weirs.example', 'Sam');
  const campaign = world.addCampaign('The Eel Weirs', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  if (options.expedition !== false) await startTrip(gm, campaign);
  return { gm, sam, campaign, users };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The GM starts an expedition (as Start expedition does). */
async function startTrip(gm: string, campaign: string) {
  world.signInAs(gm);
  const tag = encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', tag);
}

/** Every table read and rpc the screen sends, by name, from now on. */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
    names.push(`from:${table}`);
    return from(table);
  }) as never);
  const rpcSpy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return { names, from: (table: string) => names.filter((n) => n === `from:${table}`).length, rpc: (name: string) => names.filter((n) => n === `rpc:${name}`).length, rpcSpy };
}

/** The Scene's strip as one person sees it, live (the log's version moves it); `body`: the party groups part under it. */
function scene(t: Table, who: 'gm' | 'sam', options: { player?: string; body?: boolean } = {}) {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Eel Weirs', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  const viewAs = options.player ? { player: options.player } : {};
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <SceneTime
          db={world.db}
          user={t.users[who]}
          campaign={campaign}
          {...viewAs}
          tableView={
            who === 'gm' && !options.player
              ? undefined
              : { prompts: [], body: () => (options.body ? <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} {...viewAs} /> : null) }
          }
        />
      </CampaignLog>
    </ToastHost>,
  );
}

const band = async () => within(await screen.findByRole('region', { name: 'Time' }));

describe("the Scene's time part on the campaign store (perf P3a)", () => {
  // Purpose (pa-5: one read function per screen): a player's own time part reads its player path only inside the
  // Scene's one read, never one of those reads on its own.
  it('reads the player path only inside the Scene’s one read', async () => {
    const t = await table();
    const reads = countReads();
    scene(t, 'sam');
    expect(await (await band()).findByRole('heading', { name: /turn 1/ })).toBeTruthy();
    await waitFor(() => expect(reads.rpc('scene_for_players')).toBeGreaterThanOrEqual(1));
    // Let every effect of the first answer run.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    const answers = reads.rpc('scene_for_players');
    for (const [name, each] of Object.entries(TABLES)) expect([name, reads.from(name)]).toEqual([name, each * answers]);
    for (const name of RPCS) expect([name, reads.rpc(name)]).toEqual([name, answers]);
  });

  // Purpose: the time part and the party groups part share the one read: the Scene opens with one scene_for_players.
  it('shares one read with the party groups part', async () => {
    const t = await table();
    const reads = countReads();
    scene(t, 'sam', { body: true });
    expect(await (await band()).findByRole('heading', { name: /turn 1/ })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Marching order' })).toBeTruthy();
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(reads.rpc('scene_for_players')).toBe(1);
  });

  // Purpose (pa-1): the GM starts an expedition while the player's Scene is open; the campaign's tick reads the store
  // again and the band shows the expedition in place, still with none of the moved reads made on its own.
  it('changes in place on the campaign’s tick', async () => {
    const t = await table({ expedition: false });
    const reads = countReads();
    scene(t, 'sam');
    const strip = await band();
    await waitFor(() => expect(reads.rpc('scene_for_players')).toBe(1));
    expect(strip.queryByRole('heading', { name: /turn 1/ })).toBeNull();
    await act(() => startTrip(t.gm, t.campaign));
    world.signInAs(t.sam);
    expect(await strip.findByRole('heading', { name: /turn 1/ }, { timeout: 3000 })).toBeTruthy();
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(reads.rpc('scene_for_players')).toBeLessThanOrEqual(3);
    // The GM's own start (signed in as him) went to the fake directly; the screen's reads are the store's alone.
    const answers = reads.rpc('scene_for_players');
    for (const name of ['reminders', 'character_lights', 'party_group_members', 'character_rests', 'character_statuses', 'hook_sends', 'calls_seen']) expect([name, reads.from(name)]).toEqual([name, answers]);
  });

  // Purpose (⚑ 17): the GM's own Scene keeps its own reads (the scene's tables read on their own) and never reads the
  // store; his view as a player neither.
  it('leaves the GM’s Scene and his view as a player on their own reads', async () => {
    const t = await table();
    const reads = countReads();
    scene(t, 'gm');
    expect(await screen.findByRole('region', { name: 'Time' })).toBeTruthy();
    await waitFor(() => expect(reads.from('campaign_clocks')).toBeGreaterThanOrEqual(1));
    await waitFor(() => expect(reads.from('reminders')).toBeGreaterThanOrEqual(1));
    expect(reads.rpc('scene_for_players')).toBe(0);
    cleanup();
    scene(t, 'gm', { player: t.sam });
    expect(await screen.findByRole('region', { name: 'Time' })).toBeTruthy();
    await waitFor(() => expect(reads.rpcSpy).toHaveBeenCalledWith('known_places_campaign', { campaign: t.campaign, as_player: t.sam }));
    expect(reads.rpc('scene_for_players')).toBe(0);
  });

  // Purpose (pst-4): with no answer and nothing read, the time part says it couldn't load; Try again reads the store
  // again, and the band shows once an answer comes.
  it('says the time couldn’t load with no answer, and Try again reads the store again', async () => {
    const t = await table();
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let down = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'scene_for_players' && down ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name, args)) as never);
    scene(t, 'sam');
    expect(await screen.findByText("Couldn't load the time. Check your connection and try again.")).toBeTruthy();
    down = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await (await band()).findByRole('heading', { name: /turn 1/ })).toBeTruthy();
  });
});
