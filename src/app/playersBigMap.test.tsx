// @vitest-environment jsdom
// The players' dungeon map and the line they suggest (spec scene-build, SB23; pts-8, pts-11, pts-12, pts-24, pts-30; page
// 97, 97-P31 to P34; #1794), on the player's own Scene and the stand-in database. Every map and person is invented ("The
// Gull Tower"). jsdom measures nothing: the frame and the picture are both 1,000 by 600 here, so a square is 100 px. The
// line's own rules are src/modules/expedition/playersLine.test.ts's. In plain words:
//   * the map opens with no foot and no button; a drag from the marker draws a line, and the foot says how far, with
//     Clear and "Suggest to Caller"; for the caller, and where the group has none, "Suggest to GM";
//   * a line that a shut door ends says no more than its feet, and into the dark it goes where the finger goes;
//   * sent, it is a suggestion with its squares and never a plan of the GM's; the foot reads who has it, with Take back;
//   * the caller's tile opens the map with the player's line and their letter; "Suggest to GM" passes it on, "Not now"
//     drops it for the caller alone, and a drag of the caller's own takes its place;
//   * a turn ends the line; a refused one says why and stays; in the GM's view of a player nothing is sent;
//   * the doors stand as the group last saw them, not as the map's file has them;
//   * a player reads no suggestion until they open the map.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { sendLevelView, setLevelView } from '../modules/expedition/dungeonMaps.ts';
import { advanceTimeBy, loadScene } from '../modules/expedition/play.ts';
import { loadPlayersDungeons } from '../modules/expedition/playersMap.ts';
import { sendSceneSuggestion } from '../modules/expedition/sceneSuggestions.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { PartyGroups } from './PartyGroups.tsx';
import { PlayersDungeonCard } from './PlayersDungeonMap.tsx';
import { PlayersSuggestions } from './PlayersSuggestions.tsx';
import { PlayerViewContext } from './playerView.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: registryOf } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registryOf() };
});

const registry = createAppRegistry();
const restore: (() => void)[] = [];
function fake<T extends object>(proto: T, key: string, get: (this: HTMLElement) => number) {
  const before = Object.getOwnPropertyDescriptor(proto, key);
  Object.defineProperty(proto, key, { configurable: true, get });
  restore.push(() => (before ? Object.defineProperty(proto, key, before) : delete (proto as Record<string, unknown>)[key]));
}
beforeAll(() => {
  fake(HTMLElement.prototype, 'clientWidth', function () {
    return this.classList.contains('map-picture') ? 1000 : 0;
  });
  fake(HTMLElement.prototype, 'clientHeight', function () {
    return this.classList.contains('map-picture') ? 600 : 0;
  });
  fake(HTMLImageElement.prototype, 'naturalWidth', () => 1000);
  fake(HTMLImageElement.prototype, 'naturalHeight', () => 600);
});
afterAll(() => restore.forEach((undo) => undo()));

let world: FakeWorld;
beforeEach(() => {
  forgetFileLinks();
  world = createFakeDb();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/**
 * Sam plays Wren Ashby and Kit plays Ash Morrow; `caller` is the caller. The ground floor is 10 by 6 squares of 5 ft; the
 * party stands on [4, 1] and knows the squares of columns 2 to 6. A wall runs down column line 7, just past them, with a
 * hidden door in row 1; another down column line 3 has a door in row 1 that the map's file calls open and the group last
 * saw shut, and one in row 4 the other way round. A short wall down column line 6, in the part they know, is plain wall in
 * row 3 and a hidden door in row 4.
 */
async function tower({ caller = 'wren' as 'wren' | 'ash' | null } = {}) {
  const gm = world.addPerson('priya@gull.example', 'Priya');
  const sam = world.addPerson('sam@gull.example', 'Sam');
  const kit = world.addPerson('kit@gull.example', 'Kit');
  const campaign = world.addCampaign('The Gull Coast', gm);
  const wren = world.addCharacter(campaign, 'Wren Ashby', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash Morrow', { ownerId: kit });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, kit, 'player', ash);
  world.tables.campaigns.find((c) => c.id === campaign)!.settings = caller ? { caller: caller === 'wren' ? wren : ash } : {};
  const ids = { gm, sam, kit };
  const userOf = (id: string, role: 'gm' | 'player') => ({ id, roles: { [campaign]: role } }) as CurrentUser;
  const users = { gm: userOf(gm, 'gm'), sam: userOf(sam, 'player'), kit: userOf(kit, 'player') };
  world.tables.places.push({ id: 'p-ground', campaign_id: campaign, name: 'Ground floor', description: '', pack_id: null, pack_entry_id: null, map_asset_id: 'asset-ground', version: 1, undone: false });
  world.tables.assets.push({ id: 'asset-ground', campaign_id: campaign, kind: 'map', name: 'Ground floor', visibility: 'gm' });
  const down = (x: number, y: number) => ({ line: [[x, y], [x, y + 1]], squares: [[x - 1, y], [x, y]] });
  world.tables.level_grids.push({
    id: 'grid-ground', campaign_id: campaign, place_id: 'p-ground', asset_id: 'asset-ground', width: 10, height: 6, feet: 5, pixels: 100,
    walls: [...[0, 2, 3, 4, 5].map((y) => down(7, y)), ...[0, 2, 3, 5].map((y) => down(3, y)), down(6, 3)],
    doors: [{ ...down(7, 1), closed: true, secret: true }, { ...down(3, 1), closed: false }, { ...down(3, 4), closed: true }, { ...down(6, 4), closed: true, secret: true }],
    view_asset_id: null, replaced: false, undone: false, version: 1, created_at: '2026-12-17T01:00:00.000Z',
  });
  world.tables.level_door_ties.push({ grid_id: 'grid-ground', campaign_id: campaign, pack_id: null, ties: [], updated_at: '2026-12-17T09:00:00.000Z' });
  world.tables.group_sights.push({ id: 'sight', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', looks: [{ door: 1, open: false }, { door: 2, open: true }], rooms: [], undone: false, version: 1, created_by: gm, created_at: '2026-12-17T10:02:00.000Z' });
  const explored = Array.from({ length: 30 }, (_, i) => [2 + (i % 5), Math.floor(i / 5)]);
  world.tables.grid_moves.push({ id: 'move-1', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'step', path: [[4, 1]], at_col: 4, at_row: 1, feet: 5, clock_seconds: 0, explored, undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
  world.signInAs(gm);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await world.db.storage.from('campaign-files').upload(`${campaign}/asset-ground`, new Blob(['the map'], { type: 'image/png' }));
  const sent = await runCommand(registry, world.db, users.gm, sendLevelView, { campaignId: campaign, gridId: 'grid-ground', viewAssetId: null, asOf: 0, name: 'Ground floor', image: new Blob(['a copy'], { type: 'image/png' }) });
  if (!sent.ok) throw new Error(sent.message);
  await runCommand(registry, world.db, users.gm, setLevelView, { campaignId: campaign, gridId: 'grid-ground', group: 1, assetId: sent.value, asOf: 0 });
  const refOf = (id: string, owner: string): CharacterRef => ({ id, campaignId: campaign, ownerType: 'user', ownerUserId: owner, approval: 'approved', archived: false });
  const refs = { sam: refOf(wren, sam), kit: refOf(ash, kit) };
  /** Someone's line, sent on their own device, while `back` stays signed in here. */
  const suggest = async (who: 'sam' | 'kit', path: [number, number][], back: keyof typeof ids = 'sam') => {
    world.signInAs(ids[who]);
    const done = await runCommand(registry, world.db, users[who], sendSceneSuggestion, { character: refs[who], what: { kind: 'travel', path: { grid: 'grid-ground', path, doors: [] } } });
    world.signInAs(ids[back]);
    if (!done.ok) throw new Error(done.message);
    return done.value;
  };
  return { ids, users, campaign, refs, suggest };
}
type Tower = Awaited<ReturnType<typeof tower>>;

function open(t: Tower, who: 'sam' | 'kit') {
  world.signInAs(t.ids[who]);
  const campaign = { id: t.campaign, name: 'The Gull Coast', role: 'player' as const, line: null };
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <PartyGroups db={world.db} user={t.users[who]} campaign={campaign} />
      </CampaignLog>
    </ToastHost>,
  );
}

const pictureIn = async (where: HTMLElement) => {
  const img = await within(where).findByAltText(/, the map$/);
  act(() => {
    fireEvent.load(img);
  });
};
/** The map, its picture come. */
async function mapOpen() {
  const map = await screen.findByRole('dialog', { name: 'Dungeon map' });
  await pictureIn(map);
  return map;
}
/** Opens it from the Scene's card. */
async function openMap() {
  fireEvent.click(await screen.findByRole('button', { name: /show the map whole/ }));
  return mapOpen();
}
const tile = () => screen.findByRole('group', { name: /^Ash Morrow: / });
/** The caller's tap on Kit's tile. */
async function openFromTile() {
  fireEvent.click(within(await tile()).getByText('“Let’s move on.”'));
  return mapOpen();
}

const at = ([x, y]: readonly [number, number]) => ({ clientX: x * 100 + 50, clientY: y * 100 + 50 });
/** A drag from the marker, on [4, 1], through these squares; `lift` false: the finger stays down. */
async function drag(map: HTMLElement, through: readonly (readonly [number, number])[], { lift = true } = {}) {
  const marker = await within(map).findByRole('img', { name: 'The party’s marker: drag it to draw a way to suggest' });
  const frame = map.querySelector('.big-map__frame')!;
  fireEvent.pointerDown(marker, { pointerId: 1, button: 0, ...at([4, 1]) });
  for (const square of through) fireEvent.pointerMove(frame, { pointerId: 1, ...at(square) });
  if (lift) fireEvent.pointerUp(frame, { pointerId: 1, ...at(through.at(-1)!) });
}

const foot = () => document.querySelector('.gm-map__feet')?.textContent ?? null;
const buttons = () => [...document.querySelectorAll('.gm-map__acts button')].map((b) => b.textContent!.replace('✕', ''));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const letter = () => document.querySelector('.gm-map__caller text')?.textContent ?? null;
const standing = () => world.tables.scene_suggestions.filter((s) => s.ended_at === null && s.undone !== true);

describe('a player’s line (97-P31, 97-P32, 97-P34)', () => {
  // Purpose (SB23): with no line there is no foot. A drag gives one, as the finger lets go: how far, Clear and the button
  // that says who gets it. Clear takes the line away, and nothing was sent.
  it('has a foot only while there is a line, and Clear takes it away', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    expect([foot(), buttons()]).toEqual([null, []]);
    await drag(map, [[5, 1], [5, 3]], { lift: false });
    expect(map.querySelector('.gm-map__line--now')).not.toBeNull();
    expect(foot()).toBeNull();
    fireEvent.pointerUp(map.querySelector('.big-map__frame')!, { pointerId: 1, ...at([5, 3]) });
    expect(foot()).toBe('15 ft');
    expect(buttons()).toEqual(['Clear', 'Suggest to Caller']);
    press('Clear');
    expect(foot()).toBeNull();
    expect(map.querySelector('.gm-map__line')).toBeNull();
    expect(world.tables.scene_suggestions).toEqual([]);
  });

  // Purpose (SB23; pts-30; hard rule 3 of the plan's: a suggestion never becomes it): one tap sends the squares to the
  // caller; the foot says who has it, with one button; no plan is made; Take back ends it for everyone.
  it('goes to the caller as a suggestion, and can be taken back', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    await drag(map, [[5, 1], [5, 3]]);
    press('Suggest to Caller');
    await waitFor(() => expect(foot()).toBe('Suggested to Caller'));
    expect(buttons()).toEqual(['Take back']);
    expect(letter()).toBe('A');
    expect(standing()).toMatchObject([{ actor_id: t.refs.kit.id, kind: 'travel', grid_id: 'grid-ground', path: [[5, 1], [5, 2], [5, 3]], doors: [], feet: 15, to_gm: false }]);
    expect(world.tables.group_plans).toEqual([]);
    expect(screen.queryByText(/^Sent to/)).toBeNull();
    press('Take back');
    await waitFor(() => expect(foot()).toBeNull());
    expect(standing()).toEqual([]);
  });

  // Purpose (SB16): the caller's own line, and anyone's where the group has no caller, goes to the GM, and the words say so.
  it.each([
    ['wren', 'sam'],
    [null, 'kit'],
  ] as const)('with the caller %s, %s’s line goes to the GM', async (caller, who) => {
    const t = await tower({ caller });
    open(t, who);
    await drag(await openMap(), [[5, 1]]);
    expect(buttons()).toEqual(['Clear', 'Suggest to GM']);
    press('Suggest to GM');
    await waitFor(() => expect(foot()).toBe('Suggested to GM'));
    expect(standing()).toMatchObject([{ actor_id: t.refs[who].id, to_gm: true }]);
  });

  // Purpose (reading 8; hard rule 5): past what the group knows the line is the finger's own, through a wall and through a
  // hidden door alike; a door seen shut ends it, and nothing says so but the line itself.
  it('goes into the dark as the finger does, and never says why it ended', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    await drag(map, [[9, 1]]);
    expect(foot()).toBe('25 ft');
    await drag(map, [[4, 2], [9, 2]]);
    expect(foot()).toBe('30 ft');
    await drag(map, [[1, 1]]);
    expect(foot()).toBe('5 ft');
    expect(map.textContent).not.toMatch(/stop|wall|door/i);
  });

  // Purpose (hard rule 5): between two squares that the group knows, a hidden door ends the line at the same square as the
  // plain wall beside it, with the same words, and no door is drawn there.
  it('ends at a hidden door as at the wall beside it', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    for (const row of [3, 4] as const) {
      await drag(map, [[4, row], [6, row]]);
      const ring = map.querySelector('.gm-map__ring')!;
      expect([ring.getAttribute('cx'), foot()], `row ${row}`).toEqual(['550', `${(row - 1) * 5 + 5} ft`]);
    }
    expect(map.querySelectorAll('.big-map__over .door-mark')).toHaveLength(2);
  });

  // Purpose (pts-34; found after #1793's review): the map's file says one thing of each door and the group last saw the
  // other: the group's look is drawn, and the hidden door is not there.
  it('draws each door as the group last saw it', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    expect([...map.querySelectorAll('.big-map__over .door-mark')].map((el) => /door-mark--(\w+)/.exec(el.getAttribute('class') ?? '')?.[1])).toEqual(['shut', 'open']);
  });

  // Purpose (SB20, on every device): a drag anywhere but on the marker moves the map and draws nothing; a tap on a square
  // plans nothing, as a player's line is the finger's own.
  it('draws only from the marker', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    const frame = map.querySelector('.big-map__frame')!;
    fireEvent.pointerDown(frame, { pointerId: 1, button: 0, ...at([6, 4]) });
    fireEvent.pointerMove(frame, { pointerId: 1, ...at([3, 4]) });
    fireEvent.pointerUp(frame, { pointerId: 1, ...at([3, 4]) });
    fireEvent.click(within(map).getByRole('button', { name: 'Zoom in' }));
    fireEvent.pointerDown(frame, { pointerId: 1, button: 0, ...at([6, 4]) });
    fireEvent.pointerUp(frame, { pointerId: 1, ...at([6, 4]) });
    expect(foot()).toBeNull();
  });

  // Purpose: a refused send says why, and the line stays for another try.
  it('keeps the line when it is refused', async () => {
    const t = await tower();
    open(t, 'kit');
    await drag(await openMap(), [[5, 1]]);
    world.tables.level_grids[0]!.replaced = true;
    press('Suggest to Caller');
    expect(await screen.findByText("That path isn't on a map.")).toBeTruthy();
    expect([foot(), buttons()]).toEqual(['5 ft', ['Clear', 'Suggest to Caller']]);
  });

  // Purpose (review of #1794): on a slow connection the line never goes away between the tap and "Suggested to Caller",
  // though a line of the log starts a second read that overtakes the first.
  it('stays while it is sent and read again', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    await drag(map, [[5, 1]]);
    const real = world.db.rpc.bind(world.db);
    let reads = 0;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, ...rest: unknown[]) => {
      const answer = (real as (...all: unknown[]) => PromiseLike<unknown>)(name, ...rest);
      if (name !== 'scene_suggestions_now') return answer;
      reads += 1;
      const wait = reads * 60;
      return new Promise((done) => setTimeout(done, wait)).then(() => answer);
    }) as never);
    const seen = new Set<string | null>();
    const watch = new MutationObserver(() => seen.add(foot()));
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    press('Suggest to Caller');
    await waitFor(() => expect(foot()).toBe('Suggested to Caller'));
    watch.disconnect();
    expect(reads).toBeGreaterThan(1);
    expect(seen.has(null)).toBe(false);
  });

  // Purpose (review of #1794): a better line drawn before the answer comes is not lost when it does.
  it('keeps a line drawn while the last one was on its way', async () => {
    const t = await tower();
    open(t, 'kit');
    const map = await openMap();
    await drag(map, [[5, 1]]);
    const real = world.db.rpc.bind(world.db);
    let answer: () => void = () => undefined;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, ...rest: unknown[]) => {
      const run = () => (real as (...all: unknown[]) => PromiseLike<unknown>)(name, ...rest);
      return name === 'send_scene_suggestion' ? new Promise<void>((done) => (answer = done)).then(run) : run();
    }) as never);
    press('Suggest to Caller');
    await drag(map, [[4, 4]]);
    await act(async () => answer());
    await waitFor(() => expect(standing()).toMatchObject([{ path: [[5, 1]] }]));
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect([foot(), buttons()]).toEqual(['15 ft', ['Clear', 'Suggest to Caller']]);
  });

  // Purpose (the request count, #1690): a player's Scene reads no suggestion; the open map does.
  it('reads the suggestions only once the map is open', async () => {
    const t = await tower();
    const rpc = vi.spyOn(world.db, 'rpc');
    const reads = () => rpc.mock.calls.filter(([name]) => (name as string) === 'scene_suggestions_now').length;
    open(t, 'kit');
    await screen.findByRole('button', { name: /show the map whole/ });
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(reads()).toBe(0);
    await openMap();
    await waitFor(() => expect(reads()).toBe(1));
  });

  // Purpose (SB16): the clock moving on ends the line, and the sender's open map says no more that somebody has it.
  it('goes when a turn passes', async () => {
    const t = await tower();
    await t.suggest('kit', [[5, 1]], 'kit');
    open(t, 'kit');
    await openMap();
    await waitFor(() => expect(foot()).toBe('Suggested to Caller'));
    await act(async () => {
      world.signInAs(t.ids.gm);
      const clock = (await loadScene(world.db, t.campaign))!.clock!;
      expect((await runCommand(registry, world.db, t.users.gm, advanceTimeBy, { campaignId: t.campaign, clock, seconds: 600 })).ok).toBe(true);
      world.signInAs(t.ids.kit);
    });
    await waitFor(() => expect(foot()).toBeNull());
  });
});

describe('the caller’s side (97-P17, 97-P33, 97-P34)', () => {
  // Purpose (SB23): the tile's tap opens the map with that line, the player's letter at its end; "Suggest to GM" passes it
  // on as it is, and the foot says so; Take back takes it from the GM again.
  it('opens the map with the player’s line, and passes it on', async () => {
    const t = await tower();
    const id = await t.suggest('kit', [[5, 1], [5, 2]]);
    open(t, 'sam');
    const map = await openFromTile();
    expect([foot(), buttons(), letter()]).toEqual(['10 ft', ['Not now', 'Suggest to GM'], 'A']);
    expect(map.querySelector('.gm-map__line--guide')).not.toBeNull();
    expect(map.querySelector('.gm-map__line--now')).toBeNull();
    press('Suggest to GM');
    await waitFor(() => expect(foot()).toBe('Suggested to GM'));
    expect(standing()).toMatchObject([{ id, to_gm: true, passed_by: t.ids.sam, path: [[5, 1], [5, 2]] }]);
    expect(buttons()).toEqual(['Take back']);
    press('Take back');
    await waitFor(() => expect(foot()).toBeNull());
    expect(world.tables.scene_suggestions_put_away).toHaveLength(1);
  });

  // Purpose (SB23): "Not now" drops it from the caller's view alone, the player's stands, and the map stays open.
  it('drops it with Not now, and the player hears nothing', async () => {
    const t = await tower();
    await t.suggest('kit', [[5, 1]]);
    open(t, 'sam');
    await openFromTile();
    press('Not now');
    expect(foot()).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Dungeon map' })).toBeTruthy();
    await waitFor(() => expect(world.tables.scene_suggestions_put_away).toHaveLength(1));
    expect(standing()).toMatchObject([{ to_gm: false }]);
  });

  // Purpose (SB23): a drag of the caller's own takes the player's place on the map, as a line of their own; Clear gives the
  // player's back; sent, it is the caller's suggestion, and the player's still waits with the caller.
  it('gives way to the caller’s own drag', async () => {
    const t = await tower();
    await t.suggest('kit', [[5, 1]]);
    open(t, 'sam');
    const map = await openFromTile();
    await drag(map, [[4, 3]]);
    expect([foot(), buttons(), letter()]).toEqual(['10 ft', ['Clear', 'Suggest to GM'], null]);
    press('Clear');
    expect([foot(), letter()]).toEqual(['5 ft', 'A']);
    await drag(map, [[4, 3]]);
    press('Suggest to GM');
    await waitFor(() => expect(foot()).toBe('Suggested to GM'));
    expect(letter()).toBe('W');
    expect(standing().map((s) => [s.actor_id, s.to_gm])).toEqual([[t.refs.kit.id, false], [t.refs.sam.id, true]]);
  });

  // Purpose (review of #1794): "Not now" comes under the finger that tapped Clear; the second tap of a double one must not
  // put the player's line away.
  it('takes a double tap on Clear for one', async () => {
    const t = await tower();
    await t.suggest('kit', [[5, 1]]);
    open(t, 'sam');
    await drag(await openFromTile(), [[4, 3]]);
    press('Clear');
    press('Not now');
    expect([foot(), letter()]).toEqual(['5 ft', 'A']);
    await act(async () => new Promise((done) => setTimeout(done, 520)));
    press('Not now');
    expect(foot()).toBeNull();
    await waitFor(() => expect(world.tables.scene_suggestions_put_away).toHaveLength(1));
  });

  // Purpose: with a line of the caller's own at the GM, a tapped tile still shows the player's. Passed on, both are with the
  // GM, and Take back takes both away. A keyboard on "Suggest to GM" stands on Take back then.
  it('shows the tapped line before the one that the caller sent, and takes both back', async () => {
    const t = await tower();
    await t.suggest('sam', [[4, 2]]);
    await t.suggest('kit', [[5, 1], [5, 2]]);
    open(t, 'sam');
    const map = await openFromTile();
    await waitFor(() => expect([foot(), letter()]).toEqual(['10 ft', 'A']));
    screen.getByRole('button', { name: 'Suggest to GM' }).focus();
    press('Suggest to GM');
    await waitFor(() => expect(foot()).toBe('Suggested to GM'));
    expect(standing().map((s) => s.to_gm)).toEqual([true, true]);
    expect(document.activeElement?.textContent).toBe('Take back');
    expect(within(map).getByRole('status').textContent).toBe('Suggested to GM');
    press('Take back');
    await waitFor(() => expect(foot()).toBeNull());
    expect(standing().map((s) => s.actor_id)).toEqual([t.refs.kit.id]);
    expect(world.tables.scene_suggestions_put_away).toHaveLength(1);
  });

  // Purpose: the caller's map opened from its card shows no line that waits with them: the tile does that.
  it('shows a waiting line only from its tile', async () => {
    const t = await tower();
    await t.suggest('kit', [[5, 1]]);
    open(t, 'sam');
    await tile();
    await openMap();
    expect([foot(), letter()]).toEqual([null, null]);
  });
});

describe('what a turn takes, and the GM’s view', () => {
  /** Kit's card and its map, with a turn of `feet`. */
  async function card(t: Tower, feet: number | null, view: { player: string; character: string } | null = null) {
    const who = view ? 'gm' : 'kit';
    world.signInAs(t.ids.kit);
    const dungeon = (await loadPlayersDungeons(world.db, t.campaign))!.get(1)!;
    world.signInAs(t.ids[who]);
    const kit = { id: t.refs.kit.id, name: 'Ash Morrow', initials: 'AM', portraitAssetId: null, ownerUserId: t.ids.kit };
    render(
      <ToastHost>
        <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
          <PlayerViewContext.Provider value={view}>
            <PlayersSuggestions
              db={world.db}
              user={t.users[who]}
              campaignId={t.campaign}
              group={1}
              people={[kit]}
              caller={null}
              suggestsAs={kit}
              viewed={view ? t.ids.kit : undefined}
              read={{ ways: [], failed: false, retry: () => undefined }}
              mode="dungeon"
              units={{ turn: 600 }}
              now={0}
              hours={null}
              rests={() => []}
            >
              <PlayersDungeonCard db={world.db} campaignId={t.campaign} dungeon={dungeon} group={1} label="The map" turn={{ unit: 'ft', distance: async () => feet }} />
            </PlayersSuggestions>
          </PlayerViewContext.Provider>
        </CampaignLog>
      </ToastHost>,
    );
    return openMap();
  }

  // Purpose (97-P32): where the device knows a turn's feet, the line is in two parts and the foot says both.
  it('splits the line at a turn’s feet', async () => {
    const t = await tower({ caller: null });
    const map = await card(t, 10);
    await drag(map, [[4, 4]]);
    expect(foot()).toBe('10 ft this turn, 5 ft next turn');
    expect(map.querySelectorAll('.gm-map__line--rest')).toHaveLength(1);
    expect(map.querySelectorAll('.gm-map__ring')).toHaveLength(2);
  });

  // Purpose (⚑ 17 of the GM's view): the GM who looks at a player's Scene sends nothing in their name.
  it('sends nothing in the GM’s view of a player', async () => {
    const t = await tower({ caller: null });
    await drag(await card(t, null, { player: 'Kit', character: 'Ash Morrow' }), [[5, 1]]);
    press('Suggest to GM');
    expect(await screen.findByRole('dialog', { name: 'Only Kit can suggest this' })).toBeTruthy();
    expect(world.tables.scene_suggestions).toEqual([]);
  });
});
