// @vitest-environment jsdom
// The other readers on a player's tabs, on the campaign store (perf P3c, #733; docs/specs/performance-store.md, The
// store (How many readers; the border), Seam 2; rulings pa-5, pa-9; sitting B ⚑ 14, ⚑ 17). Invented names only (hard
// rule 2). What it checks, in plain words:
//   1. On a player's own screen, the request cards, the marching order, the Scene's find card and the Player tab's
//      weather notice read their tables only inside the store's one read (public.scene_for_players), on both tabs,
//      before and after a change the GM makes.
//   2. The GM's answer to a player's request reaches the player's card with the campaign's tick, and the requests are
//      read once per answer of the store, nowhere else; a place the GM shows reaches What we know the same way.
//   3. The GM's view as the player keeps its own reads of the requests and the marching order, and never reads the
//      store (⚑ 17).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { encodeEventTag } from '../core/eventTags.ts';
import { addPiece, loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { MarchingOrder } from './MarchingOrder.tsx';
import { PlayerRequests } from './RequestCard.tsx';
import { WhatWeKnow } from './WhatWeKnow.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let wren = '';

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ASKED = 'Can Wren sound the weir pool?';

/** A table of two on an expedition: the GM Priya and Sam, whose Wren has asked the GM something, not yet answered. */
async function table() {
  gm = world.addPerson('priya@weirs.example', 'Priya');
  sam = world.addPerson('sam@weirs.example', 'Sam');
  campaign = world.addCampaign('The Eel Weirs', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  const tag = encodeEventTag({ type: 'expedition.start', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never).setHeader('x-grimoire-command', tag);
  world.signInAs(sam);
  const asked = encodeEventTag({ type: 'request.send', level: 'simple', requestId: crypto.randomUUID() });
  await world.db.rpc('send_request' as never, { campaign, actor: wren, kind: 'describe', body: ASKED, cost_text: '', prompt: {} } as never).setHeader('x-grimoire-command', asked);
}

/** The GM answers Wren's request (as Answer does). */
async function answer() {
  world.signInAs(gm);
  const request = world.tables.requests.find((r) => r.text === ASKED)!;
  const tag = encodeEventTag({ type: 'request.answer', level: 'simple', requestId: crypto.randomUUID() });
  await act(async () => {
    await world.db.rpc('answer_request' as never, { request: request.id, answer: { kind: 'yesNo', yes: true, turns: 0, note: 'The pool is deep.' } } as never).setHeader('x-grimoire-command', tag);
  });
  world.signInAs(sam);
}

/** The moved readers' files, which a read sent on their own path starts in (and the finds' shared reader, P3b's). */
const READER_FILES = ['/RequestCard.tsx', '/MarchingOrder.tsx', '/SceneFinds.tsx', '/packFinds.ts', '/WeatherCard.tsx', '/ActivityButtons.tsx', '/TownActions.tsx', '/WhatWeKnow.tsx', '/PlayersTown.tsx'];

/**
 * The tables and player functions these readers read that the store now holds. (Not the log, the campaign's settings,
 * the setting rules or the pictures: outside, pa-9.)
 */
const STORE_READS = [
  'requests',
  'marching_orders',
  'party_group_members',
  'character_lights',
  'campaign_clocks',
  'actors',
  'inventory_lines',
  'locations',
  'finds_seen',
  'members',
  'purses',
  'sessions',
  'expeditions',
  'weather_rolls',
  'known_places_campaign',
  'scene_town',
  'scene_town_pieces',
];

/** Every table read and rpc the screen sends, by name; and (`own`) each store read a moved reader sent on its own path. */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  const own: string[] = [];
  const mark = (name: string) => {
    const stack = new Error().stack ?? '';
    const reader = READER_FILES.find((file) => stack.includes(file));
    if (reader && !stack.includes('sceneForPlayers') && STORE_READS.includes(name)) own.push(`${name} from ${reader}`);
  };
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    names.push(`from:${t}`);
    mark(t);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(`rpc:${name}`);
    mark(name);
    return rpc(name, args);
  }) as never);
  return { own, from: (t: string) => names.filter((n) => n === `from:${t}`).length, rpc: (name: string) => names.filter((n) => n === `rpc:${name}`).length };
}

/** Opens the campaign as Sam, on the Player screen, then goes to the Scene. */
async function openScene() {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Eel Weirs/ }));
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  await openTab(user, /Scene/);
  expect(await screen.findByRole('article', { name: 'Sent to the GM' })).toBeTruthy();
  expect(await screen.findByRole('heading', { name: 'Marching order' })).toBeTruthy();
}

describe('the other player-tab readers on the campaign store (P3c)', () => {
  // Purpose 1: on a player's own Player tab and Scene, the moved readers read their tables only inside the store's one
  // read, on the first open and after a change the GM makes.
  it('reads the moved readers’ tables only inside the store’s one read', async () => {
    await table();
    const reads = countReads();
    await openScene();
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await answer();
    expect(await screen.findByRole('article', { name: "The GM's answer" })).toBeTruthy();
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(reads.own).toEqual([]);
  });

  // Purpose 2: the GM's answer reaches the player's card with the tick, and the requests are read once per answer of
  // the store, nowhere else.
  it('brings the GM’s answer with the tick, the requests read only in the store’s read', async () => {
    await table();
    const reads = countReads();
    await openScene();
    await answer();
    const card = await screen.findByRole('article', { name: "The GM's answer" });
    expect(within(card).getByText('The pool is deep.')).toBeTruthy();
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(reads.rpc('scene_for_players')).toBeGreaterThan(1);
    expect(reads.from('requests')).toBe(reads.rpc('scene_for_players'));
  });

  // Purpose 2b: on a player's own Scene, What we know takes its places from the store: a place the GM showed reaches the
  // card with the tick that says the group has left it (#2019: at the place itself, only a picture or a hazard counts),
  // and the known places are never read on their own.
  it('lists What we know’s places from the store, a shown place arriving with the tick once the group leaves it', async () => {
    await table();
    const user = { id: sam, roles: { [campaign]: 'player' } } as CurrentUser;
    const registry = createAppRegistry();
    const gmUser = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    world.signInAs(gm);
    await runCommand(registry, world.db, gmUser, setPlace, { campaignId: campaign, group: 1, name: 'The Moth Gallery', placeId: null, packEntry: null });
    const trip = world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id as string;
    const rowNow = async () => (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
    await runCommand(registry, world.db, gmUser, addPiece, { campaignId: campaign, placeId: (await rowNow()).place!.id, kind: 'description', text: 'Dusty frames and a draught.' });
    world.signInAs(sam);
    const reads = countReads();
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={user} campaignId={campaign}>
          <WhatWeKnow db={world.db} campaignId={campaign} storeUser={sam} />
        </CampaignLog>
      </ToastHost>,
    );
    expect(await screen.findByRole('button', { name: 'What we know: Nothing shared yet' })).toBeTruthy();
    world.signInAs(gm);
    const row = await rowNow();
    await act(async () => {
      expect((await runCommand(registry, world.db, gmUser, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! })).ok).toBe(true);
      expect((await runCommand(registry, world.db, gmUser, setPlace, { campaignId: campaign, group: 1, name: 'The Eel Stair', placeId: null, packEntry: null })).ok).toBe(true);
    });
    world.signInAs(sam);
    expect(await screen.findByRole('button', { name: 'What we know: 1 place' })).toBeTruthy();
    expect(reads.own).toEqual([]);
    expect(reads.rpc('known_places_campaign')).toBe(reads.rpc('scene_for_players'));
  });

  // Purpose 3 (⚑ 17): the GM's view as the player keeps its own reads of the requests and the marching order, and never
  // reads the store.
  it("keeps the GM's view as the player off the store", async () => {
    await table();
    world.signInAs(gm);
    const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
    const opened = { id: campaign, name: 'The Eel Weirs', role: 'gm' as const, line: null };
    const reads = countReads();
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={user} campaignId={campaign}>
          <PlayerRequests db={world.db} user={user} campaign={opened} player={sam} />
          <MarchingOrder db={world.db} user={user} campaign={opened} player={sam} />
        </CampaignLog>
      </ToastHost>,
    );
    expect(await screen.findByRole('article', { name: 'Sent to the GM' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Marching order' })).toBeTruthy();
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await waitFor(() => expect(reads.from('marching_orders')).toBeGreaterThan(0));
    expect(reads.from('requests')).toBeGreaterThan(0);
    expect(reads.rpc('scene_for_players')).toBe(0);
  });
});
