// @vitest-environment jsdom
// The players' Scene shows a change from the small first read, while the whole one is still out (#2318), on the party's page
// against the stand-in database. Invented names only (hard rule 2). Purposes, in plain words:
//   1. The GM moves the party on: the new place's name shows, and the old place's words are gone, before the whole read
//      answers; the ways on are "not read yet" and never the old place's. The whole answer then changes nothing.
//   2. The GM shows a row of the place, then hides it: it comes, and it goes, before the whole read answers (hard rule 5).
//   3. A small read that gets no answer leaves the page as it was, and the whole read brings the change.
//   4. What the page reads beside the store (the campaign's settings) is read once for a change, with the small answer, and
//      not again when the whole one comes.
//   5. The GM opens a hazard's eye and closes it: What we know lists the look, then no longer. Opened again, with a move
//      away and back along a way, the look is at the place again, and gone from there when the eye is closed; What we know
//      keeps, once, what the earlier visit showed (#2019).
// The steps of the store are src/core/storeFirst.test.ts's, and what the real database sends is
// supabase/tests/speed-2318-scene-now.test.ts's and speed-2336-skip-when-unchanged.test.ts's.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { moveOn } from '../modules/expedition/placeMove.ts';
import { hidePiece, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { toClock } from '../modules/expedition/play.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { usePlayersScene } from './useCampaignStore.ts';
import { usePlayersWaysOn } from './usePlayersWaysOn.tsx';
import { WhatWeKnow } from './WhatWeKnow.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});
// The GM's device and Sam's are one run here: without this, the GM's write would be Sam's own, which reads the whole at once.
vi.mock('../core/ownWrites.ts', async (original) => ({ ...(await original<object>()), wroteLately: () => false }));

const FIRST = 'The Moth Gallery';
const WORDS = 'Dusty frames and a draught.';
/** The look of the gallery's hazard: what its eye shows the players. */
const LOOK = 'One frame hangs askew.';
const GALLERY ={ id: 'moth-gallery', name: FIRST, type: 'location', playerView: { text: 'A long room.' }, gm: { text: { blocks: [{ id: 'frames', p: WORDS }] } }, hazards: [{ name: 'Loose frame', appearance: LOOK, trigger: 'A hand on the wall.', effect: 'It falls.' }] };
const registry = createAppRegistry();
let world: FakeWorld;
let gm: CurrentUser;
let sam: CurrentUser;
let campaign: string;
let trip: string;
let placeId: string;
let cellarId: string;
/** Whether the whole read, and the small one, get their answers. */
let wholeHeld: (() => void)[] | null;
let smallFails: boolean;
const asked: string[] = [];

type Watcher = (payload?: unknown) => void;
type FakeChannel = { on: (kind: string, options: { table?: string }, onNew: Watcher) => FakeChannel };

beforeEach(async () => {
  world = createFakeDb();
  [wholeHeld, smallFails, asked.length] = [null, false, 0];
  const [priya, samId] = [world.addPerson('priya@lantern.example', 'Priya'), world.addPerson('sam@lantern.example', 'Sam')];
  campaign = world.addCampaign('The Ash Barrows', priya);
  world.addMember(campaign, samId, 'player', world.addCharacter(campaign, 'Wren', { ownerId: samId }));
  gm = { id: priya, roles: { [campaign]: 'gm' } } as CurrentUser;
  sam = { id: samId, roles: { [campaign]: 'player' } } as CurrentUser;
  world.signInAs(gm.id);
  trip = ((await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' })).data as unknown as { id: string }).id;
  world.tables.packs.push({ id: 'pack-ash', owner_user_id: priya, campaign_id: null, name: 'The Ash Halls', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-ash', campaign_id: campaign, pack_id: 'pack-ash', pack_name: 'The Ash Halls', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-gallery', pack_id: 'pack-ash', kind: 'location', pack_entry_id: GALLERY.id, name: FIRST, data: GALLERY });
  await moveTo('The Cellar Stair');
  cellarId = String(world.tables.places.find((place) => place.name === 'The Cellar Stair')!.id);
  await asGm(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-ash', packEntryId: GALLERY.id, name: FIRST, data: GALLERY } });
  world.signInAs(gm.id);
  placeId = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!.place!.id;

  // The tick's line carries the campaign's tick, as the real database sends it (the stand-in's is the count of its log).
  const channel = world.db.channel.bind(world.db) as unknown as (name: string) => FakeChannel;
  vi.spyOn(world.db, 'channel').mockImplementation(((name: string) => {
    const real = channel(name);
    const on = real.on.bind(real);
    real.on = (kind, options, onNew) =>
      on(kind, options, options.table === 'campaign_ticks' ? () => onNew({ new: { campaign_id: campaign, user_id: null, tick: world.tables.events.filter((e) => e.campaign_id === campaign).length } }) : onNew);
    return real;
  }) as never);
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    asked.push(name);
    if (name === 'scene_now_for_players' && smallFails) return Promise.resolve({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } });
    const held = wholeHeld;
    if (name === 'scene_for_players' && held) return new Promise<void>((done) => held.push(done)).then(() => rpc(name, args));
    return rpc(name, args);
  }) as never);
});
afterEach(() => {
  cleanup();
  clearCampaignStores(world.db, null);
  vi.restoreAllMocks();
});

/** The GM's command, on a device of the GM's own. */
async function asGm<I, T, O>(command: Command<I, T, O>, input: I) {
  world.signInAs(gm.id);
  const done = await runCommand(registry, world.db, gm, command, input);
  world.signInAs(sam.id);
  if (!done.ok) throw new Error(done.message);
}
const moveTo = (name: string) => asGm(setPlace, { campaignId: campaign, group: 1, name, placeId: null, packEntry: null });
/** The eye of the gallery's one row. */
const eye = (open: boolean) => asGm(open ? showBookRow : hideBookRow, { campaignId: campaign, placeId, group: 1, rowId: 'frames' });

/** The party's row at the place it is at now, with the place's old pieces, as the GM's device reads it. */
async function rowNow() {
  world.signInAs(gm.id);
  return (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
}
/** The old look of the gallery's one hazard, shown and hidden (only "Players still see" hides one now, #2364). */
async function hazardEye(open: boolean) {
  const row = await rowNow();
  const piece = row.pieces.find((one) => one.text === LOOK)!;
  await asGm(open ? showPiece : hidePiece, { campaignId: campaign, row, piece: { id: piece.id } });
}
/** The GM moves the party along a way of one turn. */
const walkTo = (to: string) => asGm(moveOn, { campaignId: campaign, placeId: to, turns: 1, seconds: 600, clock: toClock(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!) });

/** The old pieces the store holds as shown at the party's place now. No part of the page draws them in a dungeon. */
function Here() {
  const pieces = usePlayersScene(world.db, sam.id, campaign).value?.places.get(1)?.pieces ?? [];
  return <output>{`here: ${pieces.map((piece) => piece.text).join(' ') || 'nothing'}`}</output>;
}
/** What the page's ways on hold. */
function Ways() {
  const { ways } = usePlayersWaysOn(world.db, campaign, true, undefined, sam.id);
  return <output>{ways === null ? 'ways not read' : 'ways read'}</output>;
}
async function openScene() {
  world.signInAs(sam.id);
  render(
    <ToastHost>
      <PartyGroups db={world.db} user={sam} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'player', line: null }} />
      <Ways />
      <Here />
      {/* The panel the page has in a mode of travel by day; this party is in a dungeon, where the page has none. */}
      <WhatWeKnow db={world.db} campaignId={campaign} storeUser={sam.id} />
    </ToastHost>,
  );
  await screen.findByRole('heading', { name: FIRST });
  await screen.findByText('ways read');
  await act(() => new Promise((done) => setTimeout(done, 300)));
}
const answerWhole = () =>
  act(async () => {
    const held = wholeHeld!;
    wholeHeld = null;
    for (const done of held) done();
    await new Promise((done) => setTimeout(done, 50));
  });

describe("the players' Scene from the small first read (#2318)", () => {
  // Purpose 1.
  it('#2318:shows the new place, and nothing of the old one, before the whole read answers', async () => {
    await eye(true);
    await openScene();
    expect(await screen.findByText(WORDS)).toBeTruthy();
    wholeHeld = [];
    await act(() => moveTo('The Cellar Stair'));
    await screen.findByRole('heading', { name: 'The Cellar Stair' });
    expect(screen.queryByRole('heading', { name: FIRST })).toBeNull();
    expect(screen.queryByText(WORDS)).toBeNull();
    expect(screen.getByText('ways not read')).toBeTruthy();
    // The whole read goes out after its random wait, and is still held.
    await waitFor(() => expect(wholeHeld).toHaveLength(1), { timeout: 4000 });
    expect(screen.getByText('ways not read')).toBeTruthy();
    await answerWhole();
    expect(await screen.findByText('ways read')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The Cellar Stair' })).toBeTruthy();
  });

  // Purpose 2 (hard rule 5).
  it('#2318:shows a row, and takes it back, before the whole read answers', async () => {
    await openScene();
    wholeHeld = [];
    expect(screen.queryByText(WORDS)).toBeNull();
    await act(() => eye(true));
    expect(await screen.findByText(WORDS)).toBeTruthy();
    await act(() => eye(false));
    await waitFor(() => expect(screen.queryByText(WORDS)).toBeNull());
    await answerWhole();
    expect(screen.queryByText(WORDS)).toBeNull();
  });

  // Purpose 4: found by the request counter, which read them twice for one item given.
  it('#2318:reads the campaign’s settings once for a change, not again with the whole answer', async () => {
    await openScene();
    const from = vi.spyOn(world.db, 'from');
    const settingsRead = () => from.mock.calls.filter(([table]) => (table as string) === 'campaigns').length;
    wholeHeld = [];
    await act(() => eye(true));
    await screen.findByText(WORDS);
    await waitFor(() => expect(wholeHeld).toHaveLength(1), { timeout: 4000 });
    const before = settingsRead();
    expect(before).toBeGreaterThan(0);
    await answerWhole();
    expect(settingsRead()).toBe(before);
  });

  // Purpose 5 (hard rule 5): the eye is the GM's own command, and the moves are along a way.
  it('#2336:shows a hazard’s look here until its eye is closed, after a move away and back too', async () => {
    await openScene();
    const closed = await screen.findByRole('button', { name: /^What we know/ });
    act(() => closed.click());
    expect(screen.queryByText(LOOK)).toBeNull();
    await act(() => hazardEye(true));
    expect(await screen.findByText(LOOK, undefined, { timeout: 4000 })).toBeTruthy();
    expect(await screen.findByText(`here: ${LOOK}`)).toBeTruthy();
    // Closed on the same visit: gone from the panel too.
    await act(() => hazardEye(false));
    await waitFor(() => expect(screen.queryByText(LOOK)).toBeNull(), { timeout: 4000 });
    expect(screen.getByText('here: nothing')).toBeTruthy();
    await act(() => hazardEye(true));
    await screen.findByText(LOOK, undefined, { timeout: 4000 });
    await act(() => walkTo(cellarId));
    await screen.findByRole('heading', { name: 'The Cellar Stair' });
    expect(screen.getByText('here: nothing')).toBeTruthy();
    await act(() => walkTo(placeId));
    // The place's own heading: What we know lists the gallery too, from the earlier visit, one level down.
    await screen.findByRole('heading', { name: FIRST, level: 3 });
    expect(await screen.findByText(`here: ${LOOK}`, undefined, { timeout: 4000 })).toBeTruthy();
    expect(screen.getAllByText(LOOK)).toHaveLength(1);
    await act(() => hazardEye(false));
    expect(await screen.findByText('here: nothing', undefined, { timeout: 4000 })).toBeTruthy();
    // What the group was shown on an earlier visit stays in What we know (#2019).
    expect(screen.getAllByText(LOOK)).toHaveLength(1);
  }, 20_000);

  // Purpose 3.
  it('#2318:brings the change with the whole read when the small one gets no answer', async () => {
    await openScene();
    smallFails = true;
    asked.length = 0;
    await act(() => moveTo('The Cellar Stair'));
    expect(await screen.findByRole('heading', { name: 'The Cellar Stair' }, { timeout: 4000 })).toBeTruthy();
    expect(asked.filter((name) => name.startsWith('scene_') && name.endsWith('_for_players'))).toEqual(['scene_now_for_players', 'scene_for_players']);
  });
});
