// @vitest-environment jsdom
// The players' Scene on the campaign store (perf P2, #725; docs/specs/performance-store.md, The store, Moving the
// screens, Seam 2): the party groups part and its three player hooks (ways on, place cards, maps) read
// public.scene_for_players through the store, with the fake database's own player functions behind it.
//   * one read serves the page and the three hooks, and none of their player functions is read on its own;
//   * the campaign's tick reads again, and the page changes in place, with no log version behind it;
//   * the GM's view as a player stays on its own reads (⚑ 17);
//   * a refused read empties the page's player parts;
//   * sign-out, or another person signing in, clears the stores (App.tsx).
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from '../core/auth.ts';
import { campaignStore } from '../core/campaignStore.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const PLACE = 'The Moth Gallery';
const ROW = 'Dusty frames and a draught.';
const UNREAD = "Couldn't load the party's groups. Check your connection and try again.";
/** The player functions the Scene's one read holds, that the party groups part and its three hooks read. */
const PARTS = ['groups_meeting', 'scene_pieces', 'scene_town', 'scene_town_here', 'place_rules_for_players', 'place_card_for_players', 'knowledge_for_players', 'map_for_players', 'campaign_ways_on', 'visited_place_names', 'scene_place_rows'];

/** A table of two: the GM and Sam, whose character Wren is on an expedition at a place with one row of the book, not yet shown. */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const users = { gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser, sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser };
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const registry = createAppRegistry();
  forgetPackPlaces();
  const GALLERY = { id: 'moth-gallery', name: PLACE, type: 'location', gm: { text: { blocks: [{ id: 'dust', p: ROW }] } } };
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-gallery', pack_id: 'pack-reed', kind: 'location', pack_entry_id: GALLERY.id, name: GALLERY.name, data: GALLERY });
  await runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: GALLERY.id, name: GALLERY.name, data: GALLERY } });
  const placeId = (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!.place!.id;
  /** The GM taps the row's eye, then Sam is back at his own device. */
  const showFirst = async () => {
    world.signInAs(gm);
    expect((await runCommand(registry, world.db, users.gm, showBookRow, { campaignId: campaign, placeId, group: 1, rowId: 'dust' })).ok).toBe(true);
    world.signInAs(sam);
  };
  return { gm, sam, campaign, users, showFirst };
}

/** Every rpc the screen sends, by name, from now on. */
function countRpcs() {
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  const spy = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(name);
    return real(name, args);
  }) as never);
  return { names, count: (name: string) => names.filter((n) => n === name).length, spy };
}

function open(t: Awaited<ReturnType<typeof table>>, who: 'gm' | 'sam', player?: string) {
  world.signInAs(t[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(
    <ToastHost>
      <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} {...(player ? { player } : {})} />
    </ToastHost>,
  );
}

describe("the players' Scene on the campaign store (perf P2)", () => {
  // Purpose: the party groups part and the three player hooks read the Scene's one read, once, and no player function
  // of theirs on its own (pa-5: one read function per screen).
  it('reads the Scene once for the page and its three hooks, and none of their player functions on its own', async () => {
    const t = await table();
    await t.showFirst();
    const rpcs = countRpcs();
    open(t, 'sam');
    expect(await screen.findByText(ROW)).toBeTruthy();
    expect(rpcs.count('scene_for_players')).toBe(1);
    // Each part is read only inside that one read (the fake's scene_for_players calls its own player functions).
    for (const part of PARTS) expect([part, rpcs.count(part)]).toEqual([part, 1]);
    // The scene's pictures stay outside the store (pa-9), read beside it.
    expect(rpcs.count('scene_pictures')).toBe(1);
  });

  // Purpose: the campaign's tick reads the Scene again and the page changes in place, though nothing bumps the log
  // version (no CampaignLog here): the store follows the tick alone (pa-1).
  it('reads again on the campaign’s tick, and the page changes in place', async () => {
    const t = await table();
    const rpcs = countRpcs();
    open(t, 'sam');
    expect(await screen.findByRole('heading', { name: PLACE })).toBeTruthy();
    expect(screen.queryByText(ROW)).toBeNull();
    const before = rpcs.count('scene_for_players');
    await act(() => t.showFirst());
    expect(await screen.findByText(ROW, {}, { timeout: 3000 })).toBeTruthy();
    // One tap of the GM's: a read or two (one read at a time, one more for ticks during it), not one per part.
    await waitFor(() => expect(rpcs.count('scene_for_players') - before).toBeGreaterThanOrEqual(1));
    expect(rpcs.count('scene_for_players') - before).toBeLessThanOrEqual(2);
  });

  // Purpose: since P3a the page's expedition comes in the same answer as the place's rows; an answer whose scene has no
  // expedition under way never shows a place's rows, even if the answer carries some.
  it('shows the store’s rows only during the expedition the page reads', async () => {
    const t = await table();
    await t.showFirst();
    const before = await world.db.rpc('scene_for_players', { campaign: t.campaign });
    expect(JSON.stringify(before.data)).toContain(ROW);
    world.signInAs(t.gm);
    const trip = world.tables.expeditions.find((e) => e.campaign_id === t.campaign)!;
    const tag = encodeEventTag({ type: 'expedition.end', level: 'simple', requestId: crypto.randomUUID() });
    await world.db.rpc('end_expedition', { expedition: String(trip.id), seen_version: Number(trip.version) }).setHeader('x-grimoire-command', tag);
    const answer = before.data as { parts: { scene_time: Record<string, unknown> } };
    const ended = { ...answer, parts: { ...answer.parts, scene_time: { ...answer.parts.scene_time, expedition: null } } };
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => (name === 'scene_for_players' ? Promise.resolve({ data: ended, error: null }) : real(name, args))) as never);
    open(t, 'sam');
    expect(await screen.findByRole('heading', { name: 'Marching order' })).toBeTruthy();
    expect(screen.queryByText(ROW)).toBeNull();
  });

  // Purpose (⚑ 17): the GM's view of a player's Scene stays off the store in this loop: it reads as that player, on
  // its own reads, and never the store's read.
  it('leaves the GM’s view as a player on its own reads', async () => {
    const t = await table();
    await t.showFirst();
    const rpcs = countRpcs();
    open(t, 'gm', t.sam);
    expect(await screen.findByText(ROW)).toBeTruthy();
    expect(rpcs.count('scene_for_players')).toBe(0);
    expect(rpcs.spy).toHaveBeenCalledWith('place_card_for_players', { campaign: t.campaign, as_player: t.sam });
    // The ways on too, never by the GM's own read, which has the map numbers (#2045).
    expect(rpcs.spy).toHaveBeenCalledWith('campaign_ways_on', { campaign: t.campaign, as_player: t.sam });
    expect(rpcs.spy).not.toHaveBeenCalledWith('campaign_ways_on', { campaign: t.campaign });
  });

  // Purpose (⚑ 6, pst-5): a refused read (Sam is no longer in the campaign) empties what the store held: the place's
  // rows go, and the page says it couldn't load (page 71's emptied state is P8's).
  it('empties the page’s player parts on a refused read', async () => {
    const t = await table();
    await t.showFirst();
    open(t, 'sam');
    expect(await screen.findByText(ROW)).toBeTruthy();
    world.tables.members = world.tables.members.filter((m) => m.user_id !== t.sam);
    // The device comes back (a wake reads at once); the read is refused.
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText(UNREAD)).toBeTruthy();
    expect(screen.queryByText(ROW)).toBeNull();
  });

  // Purpose: sign-out clears every store of the device, and another person signing in clears the one before's, so
  // one person's Scene never shows to another (spec, The store; App.tsx).
  it('is cleared by sign-out, and by another person signing in', async () => {
    const t = await table();
    render(<Root db={world.db} />);
    world.signInAs(t.sam);
    const read = vi.fn(async () => ({ value: 'Sam’s Scene', tick: 1 }));
    const store = campaignStore(world.db, t.sam, t.campaign);
    const stop = store.subscribe('scene', read, () => undefined);
    await waitFor(() => expect(store.snapshot('scene').value).toBe('Sam’s Scene'));
    await act(() => signOut(world.db));
    await waitFor(() => expect(store.snapshot('scene').value).toBe(null));
    expect(campaignStore(world.db, t.sam, t.campaign)).not.toBe(store);
    stop();

    world.signInAs(t.sam);
    const again = campaignStore(world.db, t.sam, t.campaign);
    const stopAgain = again.subscribe('scene', read, () => undefined);
    await waitFor(() => expect(again.snapshot('scene').value).toBe('Sam’s Scene'));
    act(() => {
      world.signInAs(t.gm);
      world.emitAuthEvent('SIGNED_IN', t.gm);
    });
    await waitFor(() => expect(again.snapshot('scene').value).toBe(null));
    expect(campaignStore(world.db, t.gm, t.campaign)).toBeTruthy();
    stopAgain();
  });
});
