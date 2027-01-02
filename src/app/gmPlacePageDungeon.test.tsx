// @vitest-environment jsdom
// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1, approved 2026-12-10), on the
// stand-in database. Invented places, creatures and words only (hard rule 2). In plain words:
//   * the card holds, in 82-1's order, the book's words (#1671), the read-aloud words before any other and the page at the
//     foot, with no Hidden here (#2364); Start encounter after them; Region is behind the Rules tile (#1742; 97-G67);
//   * no turn tile, feet left or Familiar ground on the page (tsr-55, #2454: they stand on the GM's map alone), and no
//     encounter check tile (pp93-1, gpp-2);
//   * with no map to open, Move on lists the ways, titled "Move on", with no feet and no Familiar ground either;
//   * a room's one creature is named on its button, "Start encounter: Bog lurker ×3";
//   * no Player Actions (pts-1, #1693) and no Waiting for you (notices-for-the-gm, #1334); Next turn under Move on runs
//     the band's own Next turn, and says why where no band is there to run it;
//   * at a place that is no Dungeon (its way of exploring, SB1, never the method) none of these tiles is drawn.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { nextStep } from '../testing/nextStep.ts';
import { noCaller } from '../testing/noCaller.ts';
import { regionTile } from '../testing/regionTile.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage, type DungeonTurnParts } from './GmPlacePage.tsx';
import { GmSceneNowOffer, GmScenePageProvider, type GmSceneNow } from './gmScenePageNow.tsx';
import { NO_WEATHER } from '../modules/expedition/sceneTop.ts';
import { NO_BOOK_TEXT } from './PlaceBook.tsx';
import { NEXT_TURN_HELD, SceneMoveProvider, useSceneMoverListener, type SceneMover } from './sceneMove.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  forgetPackPlaces();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const ROOM_WORDS = 'The corridor runs east from the gate hall. Water drips from the vault.';

/** The expedition's method. How the room is explored is the pack's mark on it, not this (SB1). */
const DELVE = { id: 'delve', name: 'Dungeon', pace: 'turn' } as Mode;

/** An invented setting and adventure; the party at a numbered room made of `room`, marked as a Dungeon unless it says. */
async function table(room: Record<string, unknown>) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: { modes: [{ id: 'delve', name: 'Dungeon', forArea: 'dungeon', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: { kind: 'perStep', formula: 'speed', unit: 'ft' } }] },
  });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape under the duckweed.' });
  entry('statBlock', 'mud-crab', 'Mud crab', { description: 'Claws like shears.' });
  const hall = { id: 'gate-hall', name: 'Gate hall', key: '1', type: 'location', source: 'p. 14', exploration: 'dungeon', ...room };
  entry('location', hall.id, hall.name, hall);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  const trip = (started.data as { id: string }).id;
  const moved = await runCommand(registry, world.db, user, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-fen', packEntryId: hall.id, name: hall.name, data: hall } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  return { campaign, user, trip, row };
}

const DUNGEON: DungeonTurnParts = {
  turnAt: 600 * 13,
  perStep: { formula: 'speed', familiarFormula: null, unit: 'ft' },
  members: [{ id: 'wenna', name: 'Wenna', speed: 120 }],
};

function page(t: Awaited<ReturnType<typeof table>>, opts: { dungeon?: DungeonTurnParts; around?: (children: ReactNode) => ReactNode } = {}) {
  const open = { id: t.campaign, name: 'The Ash Barrows', role: 'gm' as const, line: null };
  const drawn = (
    <GmPlacePage db={world.db} user={t.user} campaign={open} expeditionId={t.trip} group={1} groupLabel={null} row={t.row} recent={[]} mode={DELVE} dungeon={opts.dungeon ?? DUNGEON} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
  );
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.user} campaignId={t.campaign}>
        <SceneWaitingProvider>{opts.around ? opts.around(drawn) : drawn}</SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

/** A band that offers its mover, with a Next turn of its own to count. */
function Band({ next }: { next: () => boolean }) {
  const mover: SceneMover = { move: async () => false, checkOf: () => null, leave: async () => false, next, encounterTables: () => ({ tables: new Map(), describe: () => null, loadResolved: async () => null }), openCheckWithNoTable: () => false, rollEncounter: () => false, depart: () => undefined, weather: () => undefined, beginSession: () => undefined, rest: () => undefined };
  useSceneMoverListener(mover, null);
  return null;
}

/** The strip's offer to the page: a session runs, and the next step is Next turn. */
function WithStep({ children, now = STEP_NOW }: { children: ReactNode; now?: GmSceneNow }) {
  return (
    <GmScenePageProvider>
      <GmSceneNowOffer now={now} />
      {children}
    </GmScenePageProvider>
  );
}
const STEP_NOW: GmSceneNow = { weather: null, dark: [], lightsWait: [], step: 'Next turn', checks: [], session: null, encounter: { tables: [], missing: [], tie: false, missingRegion: [], regions: null, column: null, ground: null, check: null }, nights: [], depart: false, town: null };

const card = () => document.querySelector<HTMLElement>('.place-page__card')!;
/** The card and what stands under it: the page's card area. */
const area = () => document.querySelector<HTMLElement>('[data-area="card"]')!;
/** What the turn tile said: the turn, a distance, or its switch. */
const TURN_TILE = /^Dungeon, turn|ft left|ft a turn|Familiar ground/;

describe('the GM’s place page in a dungeon', () => {
  // Purpose (82-1; DT6, stories 48, 49, 52; pp93-1, gpp-2, stories 18, 26; #1671; tsr-55): the card's parts in the frame's
  // order, the room's read-aloud words before any other of its words, wherever the pack puts them, the page at the
  // foot; under the card no turn tile and no encounter check tile (the check is in Rules).
  it('draws the read-aloud words, then the book’s other words, with no turn tile and no encounter check tile', async () => {
    const FLOODS = 'The gate hall floods at the spring tide.';
    const t = await table({ playerView: { text: 'Players’ words.' }, gm: { text: { blocks: [{ p: FLOODS }, { p: ROOM_WORDS, aloud: true }] } } });
    page(t);
    const aloud = await within(card()).findByText(ROOM_WORDS);
    expect(aloud.closest('blockquote')).not.toBeNull();
    expect(within(area()).queryByText('Encounter check')).toBeNull();
    expect(within(area()).queryByText('Every 2 turns')).toBeNull();
    expect(screen.queryByText(TURN_TILE)).toBeNull();
    const source = within(card()).getByText(/p\. 14/);
    const order = [aloud, within(card()).getByText(FLOODS), source];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing the app wrote round them, and nothing of the players' side.
    for (const gone of ['From the book', 'Read aloud.', 'Players’ words.']) expect(within(card()).queryByText(gone)).toBeNull();
  });

  // Purpose (SB7, #1678; 97-G12): a room's creature has no Start encounter on the card; the Encounter tile's Location
  // names it with its count.
  it('names a room’s creature in the Encounter tile’s Location, with no button on the card', async () => {
    const one = await table({ playerView: { text: ROOM_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: 3, appearance: 'Grey shapes in the water.' }] });
    const user = page(one);
    await user.click(await screen.findByRole('button', { name: 'Encounter' }));
    await user.click(screen.getByRole('button', { name: 'Location' }));
    expect(await screen.findByRole('checkbox', { name: /^Bog lurker ×3/ })).toBeTruthy();
    expect(within(card()).queryByRole('button', { name: /^Start encounter/ })).toBeNull();
  });

  // Purpose (SB14, SB18, pts-1; notices-for-the-gm 92-1; #1693): no Player Actions and no Waiting for you under the card;
  // the page's own Next turn, under Move on, runs the band's Next turn.
  it('has no Player Actions and no Waiting for you; Next turn under Move on runs the band’s', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    const next = vi.fn(() => true);
    page(t, {
      around: (children) => (
        <SceneMoveProvider>
          <Band next={next} />
          <WithStep>{children}</WithStep>
        </SceneMoveProvider>
      ),
    });
    await within(card()).findByText('1. Gate hall');
    expect(screen.queryByRole('group', { name: 'This turn' })).toBeNull();
    expect(screen.queryByText('Player Actions')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Waiting for you' })).toBeNull();
    expect(document.querySelector('.place-page__waiting-cell')).toBeNull();
    await userEvent.click(await nextStep());
    expect(next).toHaveBeenCalledTimes(1);
  });

  // Purpose: with no band to run it (no strip on this screen), Next turn says why instead of doing nothing.
  it('says why where no band runs Next turn', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    page(t, { around: (children) => <WithStep>{children}</WithStep> });
    await userEvent.click(await nextStep());
    expect(await screen.findByText(NEXT_TURN_HELD)).toBeTruthy();
  });

  // Purpose (tsr-55, #2454): where the pack gives a familiar rate, Familiar ground is still not on the page; and in a
  // dungeon with no map to open, Move on lists the ways under the title "Move on", with no feet and no Familiar ground.
  // A place's own "none" draws no check tile (pp93-1, gpp-2).
  it('has no Familiar ground; with no map, Move on lists the ways under its title and no feet', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS }, encounterCheck: { none: true } });
    const user = page(t, { dungeon: { ...DUNGEON, perStep: { formula: 'speed', familiarFormula: 'speed', unit: 'ft' } } });
    await within(card()).findByText('1. Gate hall');
    expect(within(area()).queryByText('None here')).toBeNull();
    expect(screen.queryByText(TURN_TILE)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Move on' }));
    const ways = await screen.findByRole('dialog', { name: 'Move on' });
    expect(within(ways).getByRole('heading', { name: 'Move on' })).toBeTruthy();
    expect(screen.queryByText(TURN_TILE)).toBeNull();
    expect(screen.queryByRole('switch', { name: /Familiar ground/ })).toBeNull();
  });

  // Purpose (97-G67, approved 2026-12-22, in place of 82-1's "Area Rules"): in a dungeon the rules tile reads "Rules" and
  // holds Region, as it does everywhere.
  it('names the rules tile Rules in a dungeon too', async () => {
    const t = await table({ playerView: { text: ROOM_WORDS } });
    page(t);
    expect(await regionTile()).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Area Rules' })).toBeNull(); // words: names
  });

  // Purpose (SB1, SB6; #1669): the place's way of exploring decides, not the method: with the same weather on the strip,
  // the same expedition by turns shows a Weather tile at a place the pack marks Wilderness and none in a Dungeon; and at
  // the first no From the book and (notices-for-the-gm) no Waiting for you.
  it.each([
    ['wilderness', true],
    ['dungeon', false],
  ])('shows Weather by the place’s way of exploring (%s)', async (exploration, weather) => {
    const t = await table({ exploration, playerView: { text: ROOM_WORDS }, contents: [{ statBlockId: 'bog-lurker', count: 3, appearance: 'Grey shapes in the water.' }] });
    page(t, { around: (children) => <WithStep now={{ ...STEP_NOW, weather: NO_WEATHER }}>{children}</WithStep> });
    expect(await within(card()).findByText(NO_BOOK_TEXT)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Encounter' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Weather/ }) !== null).toBe(weather);
    expect(within(card()).queryByText('From the book')).toBeNull();
    expect(document.body.textContent).not.toContain('Waiting for you');
    expect(within(area()).queryByText('Player Actions')).toBeNull();
  });

  // Purpose (#2438; tsr-12): the GM's Weather tile goes by the sky, not by the way of exploring: at a Dungeon place the
  // pack marks outdoors it stands; with no mark, or marked indoors, it does not stand.
  it.each([
    ['marked outdoors', { outdoors: true }, true],
    ['with no mark', {}, false],
    ['marked indoors', { outdoors: false }, false],
  ])('at a Dungeon place %s, says whether the Weather tile stands', async (_, mark, stands) => {
    const t = await table({ ...mark, playerView: { text: ROOM_WORDS } });
    const now: GmSceneNow = { ...STEP_NOW, weather: { id: 'weather', label: 'Weather', value: 'Drizzle' } as GmSceneNow['weather'] };
    page(t, {
      around: (children) => (
        <GmScenePageProvider>
          <GmSceneNowOffer now={now} />
          {children}
        </GmScenePageProvider>
      ),
    });
    expect(await within(card()).findByText(NO_BOOK_TEXT)).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Encounter' })).toBeTruthy();
    if (stands) expect(await screen.findByRole('button', { name: /^Weather: Drizzle/ })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: /^Weather: Drizzle/ })).toHaveLength(stands ? 1 : 0);
  });
});
