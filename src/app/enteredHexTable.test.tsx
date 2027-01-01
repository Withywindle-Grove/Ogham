// @vitest-environment jsdom
// Whose encounter table a move between hexes rolls (#2805; Francis, 2027-01-01: "Enter"): the hex the party enters. The
// GM's Travel and Relocate party beside the real time strip, on the stand-in database. Invented hexes, rules and tables.
// In plain words:
//   - From a marsh hex into a hill hex, the move's own check and one that falls due on the way offer the hills' table.
//   - Relocate party with turns does the same.
//   - Into a hex in two regions, both of its tables are offered; into one whose region no rules set names, none is.
//   - Within one hex nothing changes: the hex's own table.
//   - A check left waiting and raised again by the next hex takes that hex's table; the move's Undo gives the other back.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadMoveOn } from '../modules/expedition/moveOnWays.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { TEST_UNITS, travelProps, travelRow } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog, useLogChanged } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { MoveOnWiring } from './MoveOn.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';
import { useRelocate } from './useRelocate.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const MARSH = 'Marsh things';
const HILLS = 'Hill things';
const TARN = 'Tarn things';

/** A bog's table, with the party's ground there, and a crag's: what the check adds where its chance goes by terrain. */
const BOG = 'Bog ground';
const CRAG = 'Crag ground';
const GROUND = {
  mode: { terrain: [{ id: 'bog', name: 'Bog', wanderChance: [1], encounterTableId: 'bog-ground' }, { id: 'crag', name: 'Crag', wanderChance: [1, 2, 3], encounterTableId: 'crag-ground' }] },
  check: { byTerrain: true, terrainChance: 'wanderChance' },
};

/** The party in a marsh hex; Lurkers are checked each turn, and a hit rolls the region's table. */
async function table(ground: Partial<typeof GROUND> = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addCharacter(campaign, 'Wren', { ownerId: gm });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-11-14T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    wildEncounters: { regionalTables: { marsh: 'marsh-things', hills: 'hill-things', tarn: 'tarn-things' } },
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'lurk', name: 'Lurkers', icon: 'monster', kind: 'check', checkId: 'lurk' }],
          checks: [{ id: 'lurk', name: 'Lurkers', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { regionTables: true }, ...ground.check }],
          movement: {},
          ...ground.mode,
        },
      ],
    },
  });
  for (const [id, name] of [['marsh-things', MARSH], ['hill-things', HILLS], ['tarn-things', TARN], ['bog-ground', BOG], ['crag-ground', CRAG]] as const) entry('table', id, name, { die: 'd6', rows: [{ min: 1, max: 6, result: 'Bog lurkers' }] });
  const at = (id: string, name: string, hex: string, encounterCheck: Record<string, unknown>, terrain?: string) => entry('location', id, name, { type: 'location', key: hex, hex, encounterCheck, ...(terrain ? { terrain } : {}) });
  at('reeds', 'Reed hex', '0101', { tableRef: 'fen:marsh-things' }, 'bog');
  at('ridge', 'Ridge hex', '0102', { tableRef: 'fen:hill-things' }, 'crag');
  at('shore', 'Shore hex', '0103', { tableRef: 'fen:tarn-things', alsoTableRefs: ['fen:hill-things'] });
  at('waste', 'Waste hex', '0104', { tableRef: 'fen:waste-things' });
  entry('location', 'hut', 'The Reed Hut', { type: 'location', parentId: 'reeds' });
  for (const to of ['ridge', 'shore', 'waste', 'hut']) entry('route', `reeds-${to}`, `reeds-${to}`, { from: 'reeds', to, travel: { value: 1, unit: 'turn' } });
  entry('location', 'cave', 'The Ridge Cave', { type: 'location', parentId: 'ridge' });
  for (const to of ['shore', 'cave']) entry('route', `ridge-${to}`, `ridge-${to}`, { from: 'ridge', to, travel: { value: 1, unit: 'turn' } });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-reeds', campaign_id: campaign, name: 'Reed hex', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-fen', pack_entry_id: 'reeds', pack_type: null, pack_parent_id: null, pack_key: null,
    players_name: '', region_id: 'marsh', terrain_id: null, safety: null, town: {}, created_at: '2026-11-14T00:00:00Z', updated_at: '2026-11-14T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-reeds', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-reeds', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  world.tables.travel_groups.push({
    id: 'travel-reeds', campaign_id: campaign, expedition_id: expedition, group_number: 1, day: 0, total: 12, gm_per_day: null, pace: 'foot', spent: 0, forced: 0, terrain_id: 'bog', route_id: null,
    pending_owed: null, pending_place_name: null, pending_place_id: null, pending_terrain_id: null, pending_route_id: null, created_by: gm, undone: false, version: 1, created_at: '2026-11-14T00:00:00Z',
  });
  return { campaign, expedition, user: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser };
}
type Table = Awaited<ReturnType<typeof table>>;

const db = () => world.db as unknown as Db;
const RIDGE: PackPlace = { packId: 'pack-fen', packName: 'Fen Rules', packKind: 'setting', entryId: 'ridge', name: 'Ridge hex', type: 'location', parentId: null, key: '0102', hex: '0102', settlement: false, terrain: null };

/** Travel behind a button, so the party can move twice. */
function Travel({ t }: { t: Table }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open Travel
      </button>
      {open && <MoveOnWiring db={db()} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} {...travelProps} onClose={close} onBlocked={close} onMoved={close} />}
    </>
  );
}

/** The party at the ridge with no time passed, as the place page sets it down. */
async function setDownAtRidge(t: Table): Promise<boolean> {
  world.tables.places.push({ ...world.tables.places.find((p) => p.id === 'place-reeds')!, id: 'place-ridge', name: 'Ridge hex', pack_entry_id: 'ridge', region_id: 'hills' });
  const { error } = await world.db.rpc('set_group_place_at', { campaign: t.campaign, group_no: 1, place: 'place-ridge' });
  return !error;
}

function Relocate({ t }: { t: Table }) {
  const changed = useLogChanged();
  const setDown = async () => {
    const down = await setDownAtRidge(t);
    changed();
    return down;
  };
  const relocate = useRelocate({
    db: db(), reading: RIDGE, words: 'Relocate party', split: false, refused: () => false, mode: 'dungeon', units: TEST_UNITS, places: [], chain: [],
    readWays: () => loadMoveOn(db(), t.campaign, t.expedition), explain: () => undefined, setDown, mark: async () => null,
  });
  return (
    <>
      <button type="button" onClick={() => void relocate.tap()}>
        Ask
      </button>
      {relocate.sheet}
    </>
  );
}

function draw(t: Table): UserEvent {
  render(
    <ToastHost>
      <CampaignLog db={db()} user={t.user} campaignId={t.campaign}>
        <SceneMoveProvider>
          <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
          <Travel t={t} />
          <Relocate t={t} />
        </SceneMoveProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

const moves = () => world.tables.place_moves.filter((m) => !m.undone).length;
async function travelTo(user: UserEvent, place: string) {
  const before = moves();
  await user.click(screen.getByRole('button', { name: 'Open Travel' }));
  await user.click(await screen.findByRole('button', { name: travelRow(place) }));
  await waitFor(() => expect(moves()).toBe(before + 1));
  await screen.findByRole('button', { name: 'Hit, Lurkers, now' });
}
/** The tables that a Hit on this check calls the region's. */
async function regionTablesOn(user: UserEvent, check: string): Promise<string[]> {
  await user.click(await screen.findByRole('button', { name: `Hit, ${check}` }));
  const list = within(await screen.findByRole('dialog', { name: `${check}, Hit` }));
  return [MARSH, HILLS, TARN].filter((name) => list.queryByRole('button', { name: new RegExp(`^${name}, (likely, )?this region`) }) !== null);
}

describe('An encounter check raised by a move into another hex (#2805)', () => {
  // Purpose: the ruling itself, for both checks a move can raise: its own, and a scheduled one due on the way.
  it.each(['Lurkers, now', 'Lurkers'])('offers the table of the hex entered, not of the hex left: %s', async (check) => {
    const user = draw(await table());
    await travelTo(user, '0102. Ridge hex');
    expect(await regionTablesOn(user, check)).toEqual([HILLS]);
  }, 30000);

  // Purpose: Relocate party makes the same move without a way, so the same table counts.
  it('does so when the GM relocates the party with turns', async () => {
    const user = draw(await table());
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    expect(await regionTablesOn(user, 'Lurkers, now')).toEqual([HILLS]);
  }, 30000);

  // Purpose: a hex in two regions brings both of its tables, as a check made there does (#2434); a hex whose region the
  // rules don't name brings none, and never falls back on the hex left.
  it.each([
    ['0103. Shore hex', [HILLS, TARN]],
    ['0104. Waste hex', []],
  ])('offers what the hex entered has: %s', async (place, tables) => {
    const user = draw(await table());
    await travelTo(user, place);
    expect(await regionTablesOn(user, 'Lurkers, now')).toEqual(tables);
  }, 30000);

  // Purpose: the ruling is for a move between hexes; to a hut in the same hex, the check is worked out as before.
  it('stays as it is within one hex', async () => {
    const user = draw(await table());
    await travelTo(user, 'The Reed Hut');
    expect(await regionTablesOn(user, 'Lurkers, now')).toEqual([MARSH]);
  }, 30000);

  // Purpose: the card keeps one line for a check raised twice, so that line follows the newest hex, and the Undo of that
  // move brings back the table of the hex the party is in again.
  it.each([
    ['takes the newest hex’s tables', false, [HILLS, TARN]],
    ['gets the earlier hex’s table back with the move’s Undo', true, [HILLS]],
  ])('a check left waiting: %s', async (_, undone, tables) => {
    const user = draw(await table());
    await travelTo(user, '0102. Ridge hex');
    await travelTo(user, '0103. Shore hex');
    if (undone) {
      await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
      await waitFor(() => expect(moves()).toBe(1));
    }
    expect(await regionTablesOn(user, 'Lurkers, now')).toEqual(tables);
  }, 30000);

  // Purpose: the same Undo when no move brought the waiting check, but the GM's own Encounter check did.
  it('a check the GM put on the card gets its table back with the move’s Undo', async () => {
    const user = draw(await table());
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Encounter check' }));
    await screen.findByRole('button', { name: 'Hit, Lurkers, now' });
    await travelTo(user, '0102. Ridge hex');
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(moves()).toBe(0));
    expect(await regionTablesOn(user, 'Lurkers, now')).toEqual([MARSH]);
  }, 30000);

  // Purpose: the terrain's own table follows the hex too, for both checks: never the ground the party left.
  it.each(['Lurkers, now', 'Lurkers'])('offers the table of the entered hex’s terrain: %s', async (check) => {
    const user = draw(await table(GROUND));
    await travelTo(user, '0102. Ridge hex');
    await user.click(await screen.findByRole('button', { name: `Hit, ${check}` }));
    const list = within(await screen.findByRole('dialog', { name: `${check}, Hit` }));
    expect(list.getByRole('button', { name: new RegExp(`^${CRAG}, likely`) })).toBeTruthy();
    // Nowhere as a table of this hit: the bog's stands only in the list of all tables, with no reason beside it.
    expect(list.queryByRole('button', { name: new RegExp(`^${BOG}, .*(likely|terrain)`) })).toBeNull();
  }, 30000);

  // Purpose (#2808): the turns after the move go by the entered hex's terrain too: the move stores it, so the next turn's
  // check does not fall back on the ground the party left.
  it('the next turn’s check goes by the entered hex’s terrain', async () => {
    const user = draw(await table(GROUND));
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await travelTo(user, '0102. Ridge hex');
    // The move's own checks are answered, so the next turn's is a new one.
    for (const name of ['Miss, Lurkers, now', 'Miss, Lurkers']) await user.click(await screen.findByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hit, Lurkers' })).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(Number(world.tables.campaign_clocks[0]!.seconds)).toBe(1200));
    await user.click(await screen.findByRole('button', { name: 'Hit, Lurkers' }));
    const list = within(await screen.findByRole('dialog', { name: 'Lurkers, Hit' }));
    expect(list.getByRole('button', { name: new RegExp(`^${CRAG}, likely`) })).toBeTruthy();
    expect(list.queryByRole('button', { name: new RegExp(`^${BOG}, likely`) })).toBeNull();
  }, 30000);

  // Purpose (#2807): a place in the hex names no region of its own, so a check raised there again must not take the hex's
  // table and ground away from the one that waits.
  it('a check left waiting keeps the hex’s tables at a turn in a cave of that hex', async () => {
    const user = draw(await table(GROUND));
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await travelTo(user, '0102. Ridge hex');
    await travelTo(user, 'The Ridge Cave');
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(Number(world.tables.campaign_clocks[0]!.seconds)).toBe(1800));
    await user.click(await screen.findByRole('button', { name: 'Hit, Lurkers' }));
    const list = within(await screen.findByRole('dialog', { name: 'Lurkers, Hit' }));
    expect(list.getByRole('button', { name: new RegExp(`^${HILLS}, (likely, )?this region`) })).toBeTruthy();
    expect(list.getByRole('button', { name: new RegExp(`^${CRAG}, likely`) })).toBeTruthy();
  }, 30000);

  // Purpose (#2808): the strip's one Undo of the move gives the ground the party is on again back with it.
  it('the move’s Undo gives the old terrain back', async () => {
    const user = draw(await table(GROUND));
    await travelTo(user, '0102. Ridge hex');
    expect(world.tables.travel_groups[0]!.terrain_id).toBe('crag');
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(moves()).toBe(0));
    expect(world.tables.travel_groups[0]!.terrain_id).toBe('bog');
  }, 30000);

  // Purpose: a move with no time raises nothing, so the waiting checks stay; the next turn raises the turn's own again,
  // where the party is now. The check the GM put there by hand is raised by nothing and keeps its table.
  it('after a Relocate with 0 turns, a turn’s check raised again takes the new hex’s table; the GM’s own stays', async () => {
    const t = await table();
    const user = draw(t);
    await user.click(await screen.findByRole('button', { name: 'Start session' }));
    await user.click(await screen.findByRole('button', { name: 'Encounter check' }));
    await user.click(await screen.findByRole('button', { name: 'Next turn' }));
    await screen.findByRole('button', { name: 'Hit, Lurkers' });
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Less turns of travel' }));
    await user.click(sheet.getByRole('button', { name: 'Relocate party' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Turns of travel' })).toBeNull());
    expect(await regionTablesOn(user, 'Lurkers')).toEqual([MARSH]);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(Number(world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!.seconds)).toBe(1200));
    await waitFor(async () => expect(await regionTablesOn(user, 'Lurkers')).toEqual([HILLS]));
    await user.keyboard('{Escape}');
    expect(await regionTablesOn(user, 'Lurkers, now')).toEqual([MARSH]);
  }, 30000);
});
