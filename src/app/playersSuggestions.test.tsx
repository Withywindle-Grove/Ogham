// @vitest-environment jsdom
// A player's suggestions on the Scene (docs/specs/scene-build.md, SB16; #1690; page 97, 97-P13 to 97-P17, 97-G39,
// approved 2026-12-21; phone frames 97-Q5, 97-Q8 by Claude), against the stand-in database, with an invented harbour.
// They took the place of the players' "where to?" sheet (SC2, #914). What it checks, in plain words:
//   1. Move on opens Rest, Wait and Travel under its row, a second tap shuts them, and nothing is sent; between
//      expeditions there is no Move on;
//   2. before anything of the place is shown, Travel says there is no way on that the player knows of, and once a piece
//      is shown it lists the ways, never the hidden one (hard rule 5);
//   3. a row sends at one tap, to the caller, with Undo; the caller's own, or anyone's with no caller, goes to the GM,
//      and the words say which; the Rest sheet's button says it too;
//   4. the caller's tile has the player's words; its tap opens the sheet with that row marked, and one tap passes it on;
//      another row is the caller's own; ✕ puts it away; a tile whose suggestion ends goes; nobody else has a tile;
//   5. only the caller's player reads the suggestions, so a Scene opens with no request more;
//   6. in the GM's view of a player nothing is sent, passed on or put away, and a pop-up says whose it is;
//   7. the GM has a line for what is with them, its tap on a way opens Travel, and ✕ puts it away for the GM alone;
//   8. the ways' read states in Travel (PL9): still bars; a failed first read with Try again; a failed refresh keeps the
//      list; under the screen's Error line the failed row is left out;
//   9. the caller taps a place on their map to suggest it (#2390); nobody else has a ring there.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { nextDawnOrDusk } from '../modules/expedition/dawns.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { advanceTimeBy, endExpedition, loadScene } from '../modules/expedition/play.ts';
import { passOnSceneSuggestion, sendSceneSuggestion, type Suggested } from '../modules/expedition/sceneSuggestions.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmSuggestions } from './GmSuggestions.tsx';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayerViewContext } from './playerView.ts';
import { ringsOf } from './PlayersMapRings.tsx';
import { PlayersSuggestions } from './PlayersSuggestions.tsx';
import { PlayersSuggestionsContext } from './playersSuggestions.ts';
import { townTime } from './townRestRead.ts';
import { usePlayersWaysOn, type WaysRead } from './usePlayersWaysOn.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const PACK = 'pack-harbour';
const JETTY = { id: 'the-jetty', name: 'The jetty', type: 'location', key: '1', playerView: { text: 'Black piles and a mooring ring.' } };
const WRECK = { id: 'the-wreck', name: 'The wreck', type: 'location', key: '2', playerView: { text: 'A cog on her side on the bar.' } };
const SHED = { id: 'customs-shed', name: 'The customs shed', type: 'location', key: '4' };
const CAVE = { id: 'sea-cave', name: 'The sea cave', type: 'location', key: '5' };

/**
 * The GM, Sam (whose character is Wren Ashby) and Kit (whose character is Ash Morrow), on an expedition. The pack links
 * the jetty to the wreck (rowing, swimming), to the customs shed (walking) and, by a hidden way, to the sea cave; the
 * four are in one Area. The group has been to the wreck and was shown a piece of it; now it is at the jetty, with a
 * piece of it shown unless `shown` is false. `caller`: whose character is the caller, or none.
 */
async function harbour({ caller = 'wren' as 'wren' | 'ash' | null, shown = true } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const kit = world.addPerson('kit@lantern.example', 'Kit');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren Ashby', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash Morrow', { ownerId: kit });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, kit, 'player', ash);
  world.tables.campaigns.find((c) => c.id === campaign)!.settings = caller ? { caller: caller === 'wren' ? wren : ash } : {};
  const ids = { gm, sam, kit };
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    kit: { id: kit, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'Harbour', version: '0.1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-11-20T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-harbour', campaign_id: campaign, pack_id: PACK, pack_name: 'Harbour', option_choices: {}, overrides: {}, priority: 1 });
  const harbourArea = { id: 'harbour', name: 'The Drowned Harbour', type: 'area', playerView: { name: 'The Drowned Harbour' } }; // words: names
  for (const data of [harbourArea, ...[JETTY, WRECK, SHED, CAVE].map((d) => ({ ...d, parentId: 'harbour' }))])
    world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind: 'location', pack_entry_id: data.id, name: data.name, data });
  const route = (id: string, to: string, travel: unknown, hidden = false) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: PACK, kind: 'route', pack_entry_id: id, name: id, data: { id, from: 'the-jetty', to, travel, hidden } });
  route('to-wreck', 'the-wreck', [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }, { by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }]);
  route('to-shed', 'customs-shed', [{ by: 'walk', name: 'Walking', value: 2, unit: 'turn' }]);
  route('to-cave', 'sea-cave', [{ by: 'climb', name: 'Clambering', value: 7, unit: 'turn' }], true);
  // The table's own rules: a turn of rest in every six, so that a rest has its two lengths.
  world.tables.packs.push({ id: 'pack-tides', owner_user_id: gm, campaign_id: null, name: 'Tide Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-11-20T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-tides', campaign_id: campaign, pack_id: 'pack-tides', pack_name: 'Tide Rules', option_choices: {}, overrides: {}, priority: 0 });
  const creeping = { id: 'dungeon', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], rest: { every: { value: 6, unit: 'turn' }, length: { value: 1, unit: 'turn' } } };
  world.tables.library_entries.push({ id: 'entry-tides', pack_id: 'pack-tides', kind: 'rulesSet', pack_entry_id: 'tide-rules', name: 'Tide rules', data: { id: 'tide-rules', name: 'Tide rules', exploration: { modes: [creeping] } } });
  world.signInAs(gm);
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const goTo = (data: typeof SHED) => runCommand(registry, world.db, users.gm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: data.id, name: data.name, data } });
  const showFirst = async () => {
    const row = (await loadGroupPlaces(world.db, campaign, started.data!.id))!.get(1)!;
    expect((await runCommand(registry, world.db, users.gm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! })).ok).toBe(true);
  };
  await goTo(WRECK);
  await showFirst();
  await goTo(JETTY);
  if (shown) await showFirst();
  const refs: Record<'sam' | 'kit', CharacterRef> = {
    sam: { id: wren, campaignId: campaign, ownerType: 'user', ownerUserId: sam, approval: 'approved', archived: false },
    kit: { id: ash, campaignId: campaign, ownerType: 'user', ownerUserId: kit, approval: 'approved', archived: false },
  };
  /** Someone's suggestion, made on their own device, while `back` stays signed in here. */
  const suggest = async (who: 'sam' | 'kit', what: Suggested, back: keyof typeof ids = 'sam') => {
    world.signInAs(ids[who]);
    const sent = await runCommand(registry, world.db, users[who], sendSceneSuggestion, { character: refs[who], what });
    world.signInAs(ids[back]);
    expect(sent.ok).toBe(true);
    return (sent as { value: string }).value;
  };
  return { ids, users, campaign, suggest, refs, goTo, showFirst };
}
type Table = Awaited<ReturnType<typeof harbour>>;

const wrap = (t: Table, user: CurrentUser, children: ReactNode) => (
  <ToastHost>
    <CampaignLog db={world.db} user={user} campaignId={t.campaign}>
      {children}
    </CampaignLog>
  </ToastHost>
);

function open(t: Table, who: 'gm' | 'sam' | 'kit', props: { errorLine?: boolean } = {}) {
  world.signInAs(t.ids[who]);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null };
  return render(wrap(t, t.users[who], <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} {...props} />));
}

/** The GM's look at Sam's Scene. */
function openView(t: Table) {
  world.signInAs(t.ids.gm);
  const campaign = { id: t.campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
  const view = { player: 'Sam', character: 'Wren Ashby' };
  return render(
    wrap(
      t,
      t.users.gm,
      <PlayerViewContext.Provider value={view}>
        <PartyGroups db={world.db} user={t.users.gm} campaign={campaign} player={t.ids.sam} />
      </PlayerViewContext.Provider>,
    ),
  );
}

/** Taps Move on, then one of its three tiles, and gives the sheet. */
async function sheet(kind: 'Rest' | 'Wait' | 'Travel') {
  if (!screen.queryByRole('group', { name: 'Move on' })) fireEvent.click(await screen.findByRole('button', { name: 'Move on' }));
  fireEvent.click(within(screen.getByRole('group', { name: 'Move on' })).getByRole('button', { name: kind }));
  return screen.findByRole('dialog', { name: new RegExp(`^${kind}`) });
}

const rowsOf = (where: HTMLElement) => within(where).getAllByRole('button').map((b) => b.textContent).filter((w) => w !== '✕');
const standing = () => world.tables.scene_suggestions.filter((s) => s.ended_at === null && s.undone !== true);
const all = () => world.tables.scene_suggestions;

describe('Move on opened (97-P13)', () => {
  // Purpose (SB16; 97-P13): the accent tile opens three small tiles and shuts them again; nothing is sent by either tap.
  it('opens Rest, Wait and Travel under its row, and shuts them', async () => {
    const t = await harbour();
    open(t, 'sam');
    const button = await screen.findByRole('button', { name: 'Move on' });
    expect(button.classList.contains('raised-tile--accent')).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(within(screen.getByRole('group', { name: 'Move on' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Rest', 'Wait', 'Travel']);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button);
    expect(screen.queryByRole('group', { name: 'Move on' })).toBeNull();
    expect(all()).toEqual([]);
  });

  // Purpose (scn-8): a rest can be suggested on an expedition only; between them there is no Move on at all.
  it('is not there between expeditions', async () => {
    const t = await harbour();
    const { expedition } = (await loadScene(world.db, t.campaign))!;
    expect((await runCommand(registry, world.db, t.users.gm, endExpedition, { campaignId: t.campaign, expedition: expedition! })).ok).toBe(true);
    open(t, 'sam');
    await screen.findByRole('button', { name: 'Adventure' });
    expect(screen.queryByRole('button', { name: 'Move on' })).toBeNull();
  });
});

describe('Travel to suggest (97-P16)', () => {
  // Purpose (mc-28b; hard rule 5): before anything of the place is shown, it says there is no way on that the player
  // knows of, and nothing of a way reaches the page.
  it('says there is no way on before anything is shown', async () => {
    const t = await harbour({ shown: false });
    open(t, 'sam');
    const where = await sheet('Travel');
    await waitFor(() => expect(within(where).getByText('No way on from here that you know of.')).toBeTruthy());
    expect(document.body.textContent).not.toMatch(/rowing|swimming|walking|clambering|wreck|customs|sea cave/i);
  });

  // Purpose (SB16; hard rule 5): a row a way; a place not explored reads "Unexplored", and no row has a map number
  // (#2045); the hidden way is nowhere.
  it('lists the ways once a piece is shown, never the hidden one', async () => {
    const t = await harbour();
    open(t, 'sam');
    const where = await sheet('Travel');
    await waitFor(() => expect(rowsOf(where)).toEqual(['The wreck – rowing, 1 turn', 'The wreck – swimming, 3 turns', 'Unexplored – walking, 2 turns']));
    expect(document.body.textContent).not.toMatch(/customs|sea cave|clambering|Location \d/i);
  });
});

describe('suggesting from the map (#2390; mbm-6)', () => {
  /** The harbour's map, shown to the players at the jetty: the pack has the spot of every place, the hidden cave's too. */
  function showMap(t: Table) {
    const pins = [JETTY, WRECK, SHED, CAVE].map(({ id }, at) => ({ locationId: id, x: 10 + at * 20, y: 50 }));
    world.tables.library_entries.push({ id: 'entry-chart', pack_id: PACK, kind: 'map', pack_entry_id: 'chart', name: 'The chart', data: { title: 'The chart', alt: 'A chart', locationIds: ['harbour'], pins } });
    world.tables.assets.push({ id: 'asset-chart', campaign_id: t.campaign, kind: 'map', name: 'The chart', visibility: 'all', map_entry_id: 'entry-chart' });
    world.files.set(`${t.campaign}/asset-chart`, new Blob(['the chart'], { type: 'image/png' }));
    world.tables.places.find((p) => p.pack_entry_id === JETTY.id)!.map_asset_id = 'asset-chart';
  }
  /** Opens the map, its picture come. */
  async function openMap() {
    fireEvent.click(await screen.findByRole('button', { name: /show the map whole/ }));
    const img = await waitFor(() => {
      const found = document.querySelector<HTMLImageElement>('.map-picture__img');
      expect(found).toBeTruthy();
      return found!;
    });
    fireEvent.load(img);
  }
  const rings = () => [...document.querySelectorAll('.map-ring')].map((el) => el.getAttribute('aria-label'));
  const asked = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter(([name]) => name === 'map_ways_for_players').length;

  // Purpose (mbm-6; hard rule 5): the caller has a ring on each place of their Travel list, one that is no tap on the
  // party's own place, and no other, asked for only when the map opens; two ways to one place share a ring, and its pop-up picks one; the button sends what Travel
  // sends, the pop-up closes, the map stays, and the toast has Undo.
  it('the caller taps a place on the map, picks the way and sends it to the GM', async () => {
    const t = await harbour();
    showMap(t);
    const rpc = vi.spyOn(world.db, 'rpc');
    open(t, 'sam');
    await screen.findByRole('button', { name: /show the map whole/ });
    expect(asked(rpc)).toBe(0);
    await openMap();
    await waitFor(() => expect(rings()).toEqual(['The party is here', 'Suggest The wreck: rowing, 1 turn; swimming, 3 turns', 'Suggest Unexplored: walking, 2 turns']));
    expect(asked(rpc)).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: /^Suggest Unexplored/ }));
    const unknown = await screen.findByRole('dialog', { name: 'Unexplored' });
    expect(within(unknown).getByText('Walking, 2 turns')).toBeTruthy();
    fireEvent.click(within(unknown).getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: /^Suggest The wreck/ }));
    const wreck = await screen.findByRole('dialog', { name: 'The wreck' });
    const row = within(wreck).getByRole('group', { name: 'Which way' });
    expect(within(row).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['Rowing, 1 turn', 'true'], ['Swimming, 3 turns', 'false']]);
    fireEvent.click(within(row).getByRole('button', { name: 'Swimming, 3 turns' }));
    expect(all()).toEqual([]);
    fireEvent.click(within(wreck).getByRole('button', { name: 'Suggest to GM' }));
    await waitFor(() => expect(standing()).toMatchObject([{ actor_id: t.refs.sam.id, kind: 'travel', route_id: 'entry-to-wreck', way_by: 'swim', to_gm: true }]));
    expect(screen.queryByRole('dialog', { name: 'The wreck' })).toBeNull();
    expect(document.querySelector('.map-picture')).toBeTruthy();
    expect(await screen.findByText('Sent to the GM')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(standing()).toEqual([]));
  });

  // Purpose (Francis, 2026-12-30): with the map open and no way to list, the amber ring comes when the GM shows the
  // place the party stands at, and goes when the party moves on to a place not shown yet.
  it('the ring on the party’s own place comes when the place is shown, and goes with a move', async () => {
    const t = await harbour({ shown: false });
    showMap(t);
    world.tables.places.find((p) => p.pack_entry_id === WRECK.id)!.map_asset_id = 'asset-chart';
    world.tables.library_entries = world.tables.library_entries.filter((e) => e.kind !== 'route');
    const asGm = (what: () => Promise<unknown>) =>
      act(async () => {
        world.signInAs(t.ids.gm);
        await what();
        world.signInAs(t.ids.sam);
      });
    open(t, 'sam');
    await openMap();
    await act(async () => void (await new Promise((done) => setTimeout(done, 50))));
    expect(rings()).toEqual([]);
    await asGm(t.showFirst);
    await waitFor(() => expect(rings()).toEqual(['The party is here']));
    await asGm(() => t.goTo(SHED));
    await waitFor(() => expect(rings()).toEqual([]));
    expect(document.querySelector('.map-picture')).toBeTruthy();
  });

  // Purpose (mbm-6): a player who is not the caller opens the same map with no ring, and their device asks for no spot.
  it('another player has no ring, and asks for none', async () => {
    const t = await harbour();
    showMap(t);
    const rpc = vi.spyOn(world.db, 'rpc');
    open(t, 'kit');
    await openMap();
    const where = document.querySelector('.map-picture');
    expect(where).toBeTruthy();
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    expect(rings()).toEqual([]);
    expect(asked(rpc)).toBe(0);
  });

  // Purpose: the GM's view of the caller has no map, as before, so it has no ring and asks for no spot.
  it('the GM who looks at the caller’s Scene has no map there, so no ring', async () => {
    const t = await harbour();
    showMap(t);
    const rpc = vi.spyOn(world.db, 'rpc');
    openView(t);
    await screen.findByRole('region', { name: 'Where you are: The jetty' });
    expect(screen.queryByRole('button', { name: /show the map whole/ })).toBeNull();
    expect(asked(rpc)).toBe(0);
  });

  // Purpose: a spot whose way is not in the list has no ring (a way hidden since the spots were read), and a way with no
  // spot is left to Travel.
  it('gives no ring to a way out of the list, nor to a way with no spot', () => {
    const row = (routeId: string) => ({ way: { routeId, by: 'walk' }, place: 'Unexplored', words: '1 turn' });
    const spot = (routeId: string, x: number) => ({ groupNumber: 1, routeId, x, y: 5 });
    expect(ringsOf([row('a'), row('b')], [spot('a', 1), spot('gone', 2)]).map(({ ring }) => [ring.x, ring.y])).toEqual([[1, 5]]);
  });
});

describe('sending one', () => {
  // Purpose (SB16): one tap on a row sends it to the caller, the sheet and the three tiles shut, the toast says who has
  // it, and its Undo takes it back.
  it('goes to the caller at one tap, with Undo', async () => {
    const t = await harbour();
    open(t, 'kit');
    const where = await sheet('Travel');
    fireEvent.click(await within(where).findByRole('button', { name: /swimming/ }));
    await waitFor(() => expect(standing()).toMatchObject([{ actor_id: t.refs.kit.id, kind: 'travel', way_by: 'swim', to_gm: false }]));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Move on' })).toBeNull();
    expect(await screen.findByText('Sent to Wren Ashby')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(standing()).toEqual([]));
  });

  // Purpose (SB16; 97-P14): the button says who gets it: the caller's name, or the GM from the caller and with no caller.
  it.each([
    ['wren', 'kit', 'Wren Ashby', false],
    ['wren', 'sam', 'the GM', true],
    [null, 'kit', 'the GM', true],
  ] as const)('with the caller %s, a rest from %s goes to %s', async (caller, who, to, toGm) => {
    const t = await harbour({ caller });
    open(t, who);
    const where = await sheet('Rest');
    fireEvent.click(within(where).getByRole('button', { name: `Suggest to ${to}` }));
    await waitFor(() => expect(standing()).toMatchObject([{ kind: 'rest', rest_length: 'due', to_gm: toGm }]));
    expect(await screen.findByText(`Sent to ${to}`)).toBeTruthy();
  });

  // Purpose (SB26; 97-P45; #2424): a sleep is chosen first and sent by the button; choosing sends nothing. It says its
  // hours, and a player has no hour to set.
  it('sends a sleep', async () => {
    const t = await harbour();
    open(t, 'kit');
    const where = await sheet('Rest');
    fireEvent.click(within(where).getByRole('radio', { name: /^Sleep 8 hours/ }));
    expect(all()).toEqual([]);
    expect(within(where).queryByText('Rest until')).toBeNull();
    fireEvent.click(within(where).getByRole('button', { name: 'Suggest to Wren Ashby' }));
    await waitFor(() => expect(standing()).toMatchObject([{ kind: 'rest', rest_length: 'morning', to_gm: false }]));
  });

  // Purpose (#2431): the Scene counts to the same dawn and dusk as the town, the GM's own hours, also in a setting whose
  // sun rises and sets at other times.
  it('counts to the dawn and the dusk that the town has', async () => {
    const t = await harbour();
    const campaign = world.tables.campaigns.find((c) => c.id === t.campaign)!;
    campaign.settings = { ...(campaign.settings as object), dawnAndDusk: { dawn: 7 * 3600, dusk: 21 * 3600 } };
    Object.assign(world.tables.library_entries.find((e) => e.id === 'entry-tides')!.data as object, { daylight: { sunrise: '05:00', sunset: '16:00' } });
    const setting = (await loadCampaignSetting(world.db, t.ids.gm, t.campaign))!;
    const { hours, units } = townTime(setting, campaign.settings as Record<string, unknown>);
    const now = (await loadScene(world.db, t.campaign))!.clock!.seconds;
    const turnsTo = (what: 'dawn' | 'dusk') => (nextDawnOrDusk(now, what, hours, units) - now) / units.turn!;
    open(t, 'kit');
    expect(rowsOf(await sheet('Wait')).slice(2)).toEqual([`Until dusk – about ${turnsTo('dusk')} turns`, `Until dawn – about ${turnsTo('dawn')} turns`]);
    expect([hours.dawn, hours.dusk]).toEqual([7 * 3600, 21 * 3600]);
  });

  // Purpose (97-P15): a wait's row sends its length.
  it('sends a wait', async () => {
    const t = await harbour();
    open(t, 'kit');
    const where = await sheet('Wait');
    // The clock is at midnight, and nobody set dawn or dusk: 06:00 and 18:00.
    expect(rowsOf(where)).toEqual(['A turn', 'An hour – 6 turns', 'Until dusk – about 108 turns', 'Until dawn – about 36 turns']);
    fireEvent.click(within(where).getByRole('button', { name: /^Until dusk/ }));
    await waitFor(() => expect(standing()).toMatchObject([{ kind: 'wait', wait_for: 'dusk' }]));
  });

  // Purpose: a caller in another group is no caller here: the database sends it to the GM, and the words say so.
  it('goes to the GM where the caller is in another group', async () => {
    const t = await harbour();
    world.tables.party_group_members.push({ campaign_id: t.campaign, actor_id: t.refs.sam.id, group_number: 2 });
    open(t, 'kit');
    const where = await sheet('Rest');
    fireEvent.click(within(where).getByRole('button', { name: 'Suggest to the GM' }));
    await waitFor(() => expect(standing()).toMatchObject([{ to_gm: true }]));
  });

  // Purpose: a caller whose player left, so that nobody plays them, is no caller either.
  it('goes to the GM where nobody plays the caller', async () => {
    const t = await harbour();
    Object.assign(world.tables.actors.find((a) => a.id === t.refs.sam.id)!, { owner_type: 'gm', owner_user_id: null });
    open(t, 'kit');
    fireEvent.click(within(await sheet('Rest')).getByRole('button', { name: 'Suggest to the GM' }));
    await waitFor(() => expect(standing()).toMatchObject([{ to_gm: true }]));
    expect(await screen.findByText('Sent to the GM')).toBeTruthy();
  });

  // Purpose: a send the database refuses (the way closed meanwhile) says so in its words, and nothing is claimed sent.
  it('says why it was refused', async () => {
    const t = await harbour();
    open(t, 'kit');
    const where = await sheet('Travel');
    const row = await within(where).findByRole('button', { name: /Unexplored/ });
    world.tables.library_entries = world.tables.library_entries.filter((e) => e.pack_entry_id !== 'to-shed');
    fireEvent.click(row);
    expect(await screen.findByText("That way isn't open to your group.")).toBeTruthy();
    expect(screen.queryByText(/^Sent to/)).toBeNull();
  });
});

describe("the caller's tile (97-P17)", () => {
  const tile = () => screen.findByRole('group', { name: /^Ash Morrow: / });

  // Purpose (SB16): the tile has the player's words; its tap opens the sheet with that row marked, and one tap on it
  // passes the suggestion on, so that it is the GM's and the tile goes; Undo brings it back.
  it('opens the sheet with its row marked, and one tap passes it on', async () => {
    const t = await harbour();
    const route = 'entry-to-wreck';
    const id = await t.suggest('kit', { kind: 'travel', way: { routeId: route, by: 'swim' } });
    open(t, 'sam');
    const words = await within(await tile()).findByText('“Let’s go to the wreck.”');
    fireEvent.click(words);
    const where = await screen.findByRole('dialog', { name: 'Travel: suggest to the GM' });
    const marked = where.querySelectorAll('.travel-row--glowing');
    expect([...marked].map((r) => r.querySelector('.travel-row__words')?.textContent)).toEqual(['– swimming, 3 turns']);
    expect(marked[0]!.textContent).toContain('asked by Ash Morrow');
    fireEvent.click(marked[0]!);
    await waitFor(() => expect(standing()).toMatchObject([{ id, to_gm: true, passed_by: t.ids.sam }]));
    expect(all()).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('group', { name: /^Ash Morrow: / })).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(standing()).toMatchObject([{ id, to_gm: false }]));
    expect(await tile()).toBeTruthy();
  });

  // Purpose (SB16): a rest's and a wait's tiles pass on as they were sent: a sleep keeps its length.
  it('passes on a sleep as it is', async () => {
    const t = await harbour();
    await t.suggest('kit', { kind: 'rest', rest: 'morning' });
    open(t, 'sam');
    fireEvent.click(await within(await tile()).findByText('“Let’s sleep.”'));
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest to the GM' }));
    await waitFor(() => expect(standing()).toMatchObject([{ rest_length: 'morning', to_gm: true }]));
    expect(all()).toHaveLength(1);
  });

  // Purpose (SB26; 97-P46): the sheet opens on the length asked for, with who asks on it; the caller's other choice is
  // the caller's own suggestion, and the player's still waits.
  it('opens a rest on the length asked for, and another length is the caller’s own', async () => {
    const t = await harbour();
    await t.suggest('kit', { kind: 'rest', rest: 'morning' });
    open(t, 'sam');
    fireEvent.click(await within(await tile()).findByText('“Let’s sleep.”'));
    const morning = await screen.findByRole('radio', { name: /^Sleep .*Asked by Ash Morrow\.$/ });
    expect((morning as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /^One turn/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Suggest to the GM' }));
    await waitFor(() => expect(standing().map((s) => [s.actor_id, s.rest_length, s.to_gm])).toEqual([[t.refs.kit.id, 'morning', false], [t.refs.sam.id, 'due', true]]));
  });

  // Purpose: another row in that sheet is the caller's own suggestion to the GM; the player's still waits.
  it('sends the caller’s own from another row', async () => {
    const t = await harbour();
    await t.suggest('kit', { kind: 'wait', wait: 'dusk' });
    open(t, 'sam');
    fireEvent.click(await within(await tile()).findByText('“Let’s wait until dusk.”'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: /^Wait/ })).getByRole('button', { name: 'A turn' }));
    await waitFor(() => expect(standing().map((s) => [s.actor_id, s.wait_for, s.to_gm])).toEqual([[t.refs.kit.id, 'dusk', false], [t.refs.sam.id, 'turn', true]]));
  });

  // Purpose (SB23): one that is a line on the map alone is in no row of the ways, and can still be passed on.
  it('passes on a line on the map', async () => {
    const t = await harbour();
    const id = await t.suggest('kit', { kind: 'wait', wait: 'turn' });
    Object.assign(all().find((s) => s.id === id)!, { kind: 'travel', wait_for: null, grid_id: 'grid-1', path: [[1, 1]], doors: [], feet: 10 });
    open(t, 'sam');
    fireEvent.click(await within(await tile()).findByText('“Let’s move on.”'));
    fireEvent.click(await screen.findByRole('button', { name: /^The way on the map/ }));
    await waitFor(() => expect(standing()).toMatchObject([{ id, to_gm: true }]));
  });

  // Purpose (SB16): ✕ takes it out of the caller's view alone, at once; the player's own still stands.
  it('is put away by ✕, for the caller alone', async () => {
    const t = await harbour();
    await t.suggest('kit', { kind: 'rest', rest: 'due' });
    open(t, 'sam');
    fireEvent.click(within(await tile()).getByRole('button', { name: /^Put away: Ash Morrow/ }));
    expect(screen.queryByRole('group', { name: /^Ash Morrow: / })).toBeNull();
    await waitFor(() => expect(world.tables.scene_suggestions_put_away).toHaveLength(1));
    expect(standing()).toHaveLength(1);
  });

  // Purpose: a put-away that was refused puts the tile back, with why.
  it('comes back when the put-away is refused', async () => {
    const t = await harbour();
    await t.suggest('kit', { kind: 'rest', rest: 'due' });
    open(t, 'sam');
    const away = within(await tile()).getByRole('button', { name: /^Put away: Ash Morrow/ });
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'put_away_scene_suggestion') return rpc(name, args);
      const refused = Promise.resolve({ data: null, error: { message: 'That suggestion is over.', code: 'P0001' } });
      return Object.assign(refused, { setHeader: () => refused });
    }) as never);
    fireEvent.click(away);
    expect(screen.queryByRole('group', { name: /^Ash Morrow: / })).toBeNull();
    expect(await screen.findByText('That suggestion is over.')).toBeTruthy();
    expect(await tile()).toBeTruthy();
  });

  /** The GM lets a turn pass on another device, or takes that back. */
  const asGm = (t: Table, does: () => Promise<{ ok: boolean }>) =>
    act(async () => {
      world.signInAs(t.ids.gm);
      const done = await does();
      world.signInAs(t.ids.sam);
      expect(done.ok).toBe(true);
    });
  const aTurn = async (t: Table) => runCommand(registry, world.db, t.users.gm, advanceTimeBy, { campaignId: t.campaign, clock: (await loadScene(world.db, t.campaign))!.clock!, seconds: 600 });

  // Purpose (SB16): one sent while the caller's Scene is open arrives, and one that a turn of the clock ends goes, with
  // the sheet it had opened, and comes back with the GM's Undo, though neither writes the players a line about it.
  it('arrives with no tap, goes when the clock moves on, and comes back with the GM’s Undo', async () => {
    const t = await harbour();
    open(t, 'sam');
    await screen.findByRole('button', { name: 'Move on' });
    await act(async () => void (await t.suggest('kit', { kind: 'wait', wait: 'turn' })));
    fireEvent.click(await within(await tile()).findByText('“Let’s wait a turn.”'));
    await screen.findByRole('dialog', { name: /^Wait/ });
    await asGm(t, () => aTurn(t));
    await waitFor(() => expect(screen.queryByRole('group', { name: /^Ash Morrow: / })).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    await asGm(t, async () => {
      const undone = await undoLatest(registry, world.db, t.users.gm, t.campaign, advanceTimeBy.name, null); // One advance was made.
      return { ok: undone.kind === 'undone' && undone.result.ok };
    });
    expect(standing()).toHaveLength(1);
    expect(await tile()).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (hard rule 5; the request count): a player who is not the caller has no tile, and reads no suggestion at all.
  it('is nobody else’s, and nobody else reads one', async () => {
    const t = await harbour();
    await t.suggest('sam', { kind: 'rest', rest: 'due' }, 'kit');
    const rpc = vi.spyOn(world.db, 'rpc');
    const reads = () => rpc.mock.calls.filter(([name]) => (name as string) === 'scene_suggestions_now').length;
    open(t, 'kit');
    await screen.findByRole('button', { name: 'Move on' });
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(document.querySelector('.notice-tile')).toBeNull();
    expect(reads()).toBe(0);
  });
});

describe("the GM's view of a player", () => {
  // Purpose (⚑ 17 of the GM's view): the sheets open to read; a tap sends nothing and says whose it is.
  it('sends nothing', async () => {
    const t = await harbour({ caller: 'ash' });
    openView(t);
    const where = await sheet('Wait');
    fireEvent.click(within(where).getByRole('button', { name: 'A turn' }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can suggest this' })).toBeTruthy();
    expect(all()).toEqual([]);
  });

  // Purpose: the caller's tile shows in the GM's view of the caller; neither ✕ nor passing it on is the GM's.
  it('shows the caller’s tile and leaves it as it is', async () => {
    const t = await harbour();
    await t.suggest('kit', { kind: 'rest', rest: 'due' }, 'gm');
    openView(t);
    const tile = await screen.findByRole('group', { name: /^Ash Morrow: / });
    fireEvent.click(within(tile).getByRole('button', { name: /^Put away/ }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can put this away' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(within(tile).getByText('“Let’s rest.”'));
    fireEvent.click(await screen.findByRole('button', { name: 'Suggest to the GM' }));
    expect(await screen.findByRole('dialog', { name: 'Only Sam can suggest this' })).toBeTruthy();
    expect(standing()).toMatchObject([{ to_gm: false }]);
    expect(world.tables.scene_suggestions_put_away).toEqual([]);
  });
});

describe("the GM's line (97-G39)", () => {
  function openGm(t: Table, onRest: ((length: string) => void) | null = vi.fn(), night = false) {
    world.signInAs(t.ids.gm);
    const onTravel = vi.fn();
    render(
      wrap(
        t,
        t.users.gm,
        <GmNoticesProvider>
          <GmNoticeTiles />
          <GmSuggestions db={world.db} user={t.users.gm} campaignId={t.campaign} group={1} night={night} onTravel={onTravel} {...(onRest ? { onRest } : {})} />
        </GmNoticesProvider>,
      ),
    );
    return onTravel;
  }
  const lines = () => screen.queryAllByRole('group').map((g) => g.getAttribute('aria-label'));

  // Purpose (SB16): nothing while it is with the caller; passed on, the line names the place, and its tap opens Travel.
  it('comes when the caller passes it on, and its tap opens Travel', async () => {
    const t = await harbour();
    const id = await t.suggest('kit', { kind: 'travel', way: { routeId: 'entry-to-wreck', by: 'row' } }, 'gm');
    const onTravel = openGm(t);
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(lines()).toEqual([]);
    await act(async () => {
      world.signInAs(t.ids.sam);
      const passed = await runCommand(registry, world.db, t.users.sam, passOnSceneSuggestion, { suggestion: { id, campaignId: t.campaign, mine: false }, caller: t.refs.sam });
      world.signInAs(t.ids.gm);
      expect(passed.ok).toBe(true);
    });
    const line = await screen.findByRole('group', { name: 'Party will travel to the wreck.' });
    fireEvent.click(within(line).getByText('Party will travel to the wreck.'));
    expect(onTravel).toHaveBeenCalledOnce();
  });

  // Purpose (SB26): a rest's line keeps its length to the GM's tap, so that a sleep starts the night and the
  // shorter one opens the Rest sheet.
  it.each([
    ['morning', 'Party will sleep.'],
    ['due', 'Party will rest.'],
  ] as const)('is tapped with its length: %s', async (rest, words) => {
    const t = await harbour();
    await t.suggest('sam', { kind: 'rest', rest }, 'gm');
    const onRest = vi.fn();
    openGm(t, onRest);
    fireEvent.click(within(await screen.findByRole('group', { name: words })).getByText(words));
    expect(onRest.mock.calls).toEqual([[rest]]);
  });

  // Purpose (the last review, 27; hard rule 10): between expeditions no rest can start, so a line left from before is no
  // button that does nothing; its ✕ stays.
  it('is no button where no rest can start', async () => {
    const t = await harbour();
    await t.suggest('sam', { kind: 'rest', rest: 'due' }, 'gm');
    openGm(t, null);
    const line = await screen.findByRole('group', { name: 'Party will rest.' });
    expect(within(line).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close: Party will rest.']);
  });

  // Purpose (SB26): while the group's night is open, a sleep is answered, so its line is gone.
  it('has no line for a night that is open', async () => {
    const t = await harbour();
    await t.suggest('sam', { kind: 'rest', rest: 'morning' }, 'gm');
    openGm(t, vi.fn(), true);
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(lines()).toEqual([]);
  });

  // Purpose: ✕ puts a line away for the GM alone; the player's suggestion still stands.
  it('is put away by ✕ for the GM alone', async () => {
    const t = await harbour();
    await t.suggest('sam', { kind: 'rest', rest: 'due' }, 'gm');
    openGm(t);
    const line = await screen.findByRole('group', { name: 'Party will rest.' });
    fireEvent.click(within(line).getByRole('button', { name: 'Close: Party will rest.' }));
    await waitFor(() => expect(lines()).toEqual([]));
    await waitFor(() => expect(world.tables.scene_suggestions_put_away).toMatchObject([{ by_user_id: t.ids.gm }]));
    expect(standing()).toHaveLength(1);
  });

  // Purpose (SB16): another group's is not this page's.
  it('is its own group’s', async () => {
    const t = await harbour({ caller: null });
    await t.suggest('kit', { kind: 'rest', rest: 'due' }, 'gm');
    world.tables.party_group_members.push({ campaign_id: t.campaign, actor_id: t.refs.kit.id, group_number: 2 });
    openGm(t);
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(lines()).toEqual([]);
  });
});

describe("Travel's read of the ways (PL9)", () => {
  /** The next reads of the player's Scene fail, or answer, as `fail` says. */
  function failing() {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    const state = { fail: false };
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      state.fail && name === 'scene_for_players' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args)) as never);
    return state;
  }

  // Purpose (PL9; P8 #731 ⚑2): a refresh that failed keeps the last list and says so over it, with Try again; under the
  // host's Error line it says nothing of its own.
  it.each([
    [false, 1],
    [true, 0],
  ])("with the host's Error line %s, shows %i failed row over the list it kept", async (errorLine, rows) => {
    const t = await harbour();
    world.signInAs(t.ids.sam);
    const reads = failing();
    open(t, 'sam', { errorLine });
    const where = await sheet('Travel');
    expect(await within(where).findByRole('button', { name: /rowing, 1 turn/ })).toBeTruthy();
    reads.fail = true;
    await act(async () => void window.dispatchEvent(new Event('focus')));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    if (rows === 1) expect(await screen.findByText(/didn’t refresh/)).toBeTruthy();
    else expect(screen.queryByText(/didn’t refresh/)).toBeNull();
    expect(screen.getByRole('button', { name: /rowing, 1 turn/ })).toBeTruthy();
  });

  /** Travel opened with this read of the ways, before any answer came; it needs no database. */
  function travelWith(read: WaysRead) {
    const nobody = { id: 'user-sam', roles: { 'campaign-1': 'player' } } as unknown as CurrentUser;
    render(
      <ToastHost>
        <PlayersSuggestions db={{} as Db} user={nobody} campaignId="campaign-1" group={1} people={[]} caller={null} suggestsAs={null} read={read} mode="dungeon" units={{ turn: 600, hour: 3600, day: 86400 }} now={0} hours={null} rests={() => []}>
          <PlayersSuggestionsContext.Consumer>{(view) => <button type="button" onClick={() => view!.open('travel')}>Open Travel</button>}</PlayersSuggestionsContext.Consumer>
        </PlayersSuggestions>
      </ToastHost>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Travel' }));
    return screen.getByRole('dialog', { name: /^Travel/ });
  }

  // Purpose (PL9): while the first read is out, still bars stand in the sheet, and it does not say that there is no way on.
  it('shows still bars while the first read is out', () => {
    const where = travelWith({ ways: null, failed: false, retry: () => undefined });
    expect(within(where).getByRole('status', { name: 'Loading the ways' })).toBeTruthy();
    expect(within(where).queryByText('No way on from here that you know of.')).toBeNull();
  });

  // Purpose (PL9): a failed first read says so with Try again, which reads again; no way is guessed, and it does not say
  // that there is none.
  it('says a failed first read with Try again', () => {
    const retry = vi.fn();
    const where = travelWith({ ways: null, failed: true, retry });
    expect(within(where).getByText('The ways didn’t load.')).toBeTruthy();
    expect(within(where).queryByText('No way on from here that you know of.')).toBeNull();
    expect(within(where).queryByRole('status', { name: 'Loading the ways' })).toBeNull();
    fireEvent.click(within(where).getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  // Purpose (PL9): the read keeps its last good list when a later read fails, and reads again on Try again.
  it('keeps the last good list when a read fails, and reads again on Try again', async () => {
    let fail = false;
    const rpc = vi.fn(async () => (fail ? { data: null, error: { message: 'offline' } } : { data: [{ group_number: 1, route_id: 'r1', to_place_id: 'p-wreck', to_name: 'The wreck', ways: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] }], error: null }));
    const db = { rpc } as unknown as Db;
    let seen: WaysRead | null = null;
    function Probe() {
      seen = usePlayersWaysOn(db, 'campaign-1', true);
      return null;
    }
    render(<Probe />);
    await waitFor(() => expect(seen!.ways).toHaveLength(1));
    fail = true;
    act(() => seen!.retry());
    await waitFor(() => expect(seen!.failed).toBe(true));
    expect(seen!.ways).toHaveLength(1);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
