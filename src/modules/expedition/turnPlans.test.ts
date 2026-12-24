// Next turn carrying out each group's plan on a dungeon map (spec scene-build, SB20, SB21 and SB22; pts-9 to pts-14; #1792).
// First the rule alone, on an invented tower; then a whole step of time on the stand-in database. In plain words:
//   * a door stands as the GM recorded it, else as the pack marks it; the map file's own mark is not read;
//   * a plan is walked as far as the turn's feet take it, or to a door shut since it was drawn; the rest is left;
//   * a door that only may be a hidden way's own stands as the GM recorded it, not as that way does: it lets the marker
//     through, and stops the light until the way is shown;
//   * a stair at its end takes one square more, and only when the whole plan was walked;
//   * the place is the numbered room it ends in, else the level; a plan that moves nobody gives no part;
//   * Next turn moves every group on one clock, and one Undo puts back the markers, the places and the plans; what is left
//     of a plan waits for the turn after; a stair is taken with it, and each group's arrival is counted, never waited for;
//   * Advance by moves nobody and keeps the plan (reading 1);
//   * a plan that can't be read refuses the turn: no time passes with a plan left behind;
//   * a turn with no plan reads nothing more of the app.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { stepAsker, type Asked } from '../../testing/stepAsk.ts';
import { fenRules, stepTable, TURN, underWay, type StepTable } from '../../testing/stepWorlds.ts';
import type { BigMapLevel, BigMapLevels, GridMoveRow } from './bigMap.ts';
import { TURN_PLAN_WORDS } from './bigMapWords.ts';
import { openDoors, type DoorsKept } from './doorsStanding.ts';
import type { GridDoor, GridWall, Square } from './dungeonMaps.ts';
import type { GroupPlan } from './groupPlans.ts';
import { KEPT_SOURCES } from './levelPictures.ts';
import type { StepAdvanced, TravelMorning } from './stepAdvance.ts';
import { turnOfPlan } from './turnPlans.ts';

/** The ground floor: 10 by 4 squares of 10 ft, room 1 its columns 0 to 3 behind a wall with a door in row 1. */
const WALLS: GridWall[] = [0, 2, 3].map((y) => ({ line: [[4, y], [4, y + 1]], squares: [[3, y], [4, y]] }));
const DOOR: GridDoor = { line: [[4, 1], [4, 2]], squares: [[3, 1], [4, 1]], closed: true, secret: false };
const row = (from: number, to: number): Square[] => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => [from + Math.sign(to - from) * i, 1]);

describe("one group's turn", () => {
  const grid = (id: string) => ({ id, placeId: `p-${id}`, assetId: `a-${id}`, width: 10, height: 4, feet: 10, pixels: 50, walls: [] as GridWall[], doors: [] as GridDoor[], viewAssetId: null });
  const level = (entryId: string, more: Partial<BigMapLevel>): BigMapLevel => ({ entryId, name: entryId, placeId: `p-${entryId}`, grid: null, rooms: [], ties: [], unfound: new Set(), walled: new Set(), pictures: KEPT_SOURCES, ...more });
  const dungeon: BigMapLevels = {
    packId: 'pack', entryId: 'ground', dungeon: 'The Gull Tower', at: 1, links: [], hiddenWays: {}, shape: null, packDoors: new Map(), shownWays: new Set(),
    levels: [
      level('cellar', { grid: grid('g-cellar'), rooms: [{ key: '7', squares: [{ x0: 0, y0: 0, x1: 3, y1: 3 }], entryId: 'well' }] }),
      level('ground', { grid: { ...grid('g-ground'), walls: WALLS, doors: [DOOR] }, rooms: [{ key: '1', squares: [{ x0: 0, y0: 0, x1: 4, y1: 4 }], entryId: 'gate-hall' }] }),
    ],
    ways: [{ routeId: 'stair', from: { level: 1, square: [9, 1] }, to: { level: 0, square: [2, 2] }, oneWay: false }],
  };
  const kept = (state?: 'locked' | 'open'): DoorsKept => ({ ways: new Map(), plain: new Map(state ? [['g-ground:0', state]] : []), letThrough: new Set(), under: new Map() });
  const moves: GridMoveRow[] = [{ id: 'm', group_number: 1, grid_id: 'g-ground', kind: 'place', at: [6, 1], feet: 0, clock_seconds: 0, explored: [[6, 1]], undone: false }];
  const plan = (path: Square[], way: string | null = null): GroupPlan => ({ group: 1, gridId: 'g-ground', path, way });
  const turn = (more: Partial<Parameters<typeof turnOfPlan>[0]>) => turnOfPlan({ plan: plan(row(7, 9)), dungeon, doors: kept(), moves, left: 60, radii: [], ...more });

  // Purpose: within the feet the whole plan is walked and the level is the place; past them, only what they take.
  it("walks a plan as far as the turn's feet take it", () => {
    expect(turn({})).toMatchObject({ entryId: 'ground', part: { group: 1, walked: row(7, 9), doors: [], rooms: [] } });
    expect(turn({ left: 20 })?.part.walked).toEqual(row(7, 8));
    expect(turn({ left: null })?.part.walked).toHaveLength(3);
  });

  // Purpose: into a numbered room, that room is the place, and it comes into view whole with no light.
  it('ends in the numbered room it walks into', () => {
    const into = turn({ plan: plan(row(5, 2)) })!;
    expect(into.entryId).toBe('gate-hall');
    expect(into.part.rooms).toEqual([{ number: '1', at: [2, 2] }]);
    expect(into.part.doors).toEqual([0]);
    expect(into.part.explored).toEqual(expect.arrayContaining([[0, 0], [3, 3]]));
  });

  // Purpose: the plan is read again at the tap: a door shut since then stops the marker there.
  it('stops at a door shut since the plan was drawn', () => {
    expect(turn({ plan: plan(row(5, 2)), doors: kept('locked') })).toMatchObject({ entryId: 'ground', part: { walked: row(5, 4), rooms: [] } });
  });

  // Purpose (#1961, B1): a hidden way with no door point may be behind any door no way names. The marker walks through such
  // a door, a locked way's too; the light, which players are sent, stops there while the way is not shown.
  it('walks through a door that may be a hidden way’s own, and clears nothing behind it by light', () => {
    const [cellar, ground] = dungeon.levels as [BigMapLevel, BigMapLevel];
    const guess = { ...ground, rooms: [], ties: [{ door: 0, route: 'crawl', hidden: true, guess: true as const }], unfound: new Set([0]) };
    const on = (level: BigMapLevel) => ({ dungeon: { ...dungeon, levels: [cellar, level], packDoors: new Map([['crawl', { locked: {} as never }]]) }, radii: ['30 ft'] });
    const behind = (of: ReturnType<typeof turn>) => of!.part.explored!.filter(([x]) => x < 4);

    expect(turn({ ...on(guess), plan: plan(row(5, 2)) })?.part.walked).toEqual(row(5, 2));
    const before = turn({ ...on(guess), plan: plan(row(5, 4)) });
    expect(before?.part.walked).toEqual(row(5, 4));
    expect(before?.part.explored).toEqual(expect.arrayContaining([[4, 1], [6, 0]]));
    expect(before?.part.doors).toEqual([0]);
    expect(behind(before)).toEqual([]);
    // The way shown, and still locked: the door has a state of its own (#1955), so the marker and the light both pass. Then
    // the GM locks that door: neither does.
    const shown = { ...guess, unfound: new Set<number>() };
    expect(turn({ ...on(shown), plan: plan(row(5, 2)) })?.part.walked).toEqual(row(5, 2));
    expect(behind(turn({ ...on(shown), plan: plan(row(5, 4)) }))).toContainEqual([3, 1]);
    const locked = turn({ ...on(shown), plan: plan(row(5, 2)), doors: kept('locked') });
    expect(locked?.part.walked).toEqual(row(5, 4));
    expect(behind(locked)).toEqual([]);
    // The same door with no hidden way about it: the light goes through.
    expect(behind(turn({ ...on({ ...ground, rooms: [] }), plan: plan(row(5, 4)) }))).toContainEqual([3, 1]);
    // Named by the way's point: the marker stops there too.
    expect(turn({ ...on({ ...guess, walled: new Set([0]) }), plan: plan(row(5, 2)) })?.part.walked).toEqual(row(5, 4));
  });

  // Purpose: nobody moves for a plan with no feet left, one whose first step is shut, or one with no marker there; a part
  // for such a group would be refused, and the turn with it.
  it('gives no part for a group that moves nowhere', () => {
    expect(turn({ left: 0 })).toBeNull();
    expect(turn({ left: 9 })).toBeNull();
    expect(turn({ moves: [] })).toBeNull();
    expect(turn({ plan: { ...plan(row(7, 8)), gridId: 'g-gone' } })).toBeNull();
    expect(turn({ moves: [{ ...moves[0]!, at: [4, 1] }], plan: plan(row(3, 2)), doors: kept('locked') })).toBeNull();
  });

  // Purpose: the stair is one square more, taken only when the whole plan was walked; it ends in the room below.
  it('takes the stair only with the whole plan and a square to spare', () => {
    const down = turn({ plan: plan(row(7, 9), 'stair'), left: 40 })!;
    expect(down.entryId).toBe('well');
    expect(down.part).toMatchObject({ walked: row(7, 9), way: 'stair', arrives: { gridId: 'g-cellar', at: [2, 2], rooms: [{ number: '7', at: [1, 1] }] } });
    const short = turn({ plan: plan(row(7, 9), 'stair'), left: 30 })!;
    expect([short.entryId, short.part.way, short.part.walked?.length]).toEqual(['ground', undefined, 3]);
    // On the stair already: nothing is walked, and the stair is taken.
    const on = turn({ plan: plan([], 'stair'), left: 10, moves: [{ ...moves[0]!, at: [9, 1] }] })!;
    expect([on.entryId, on.part.walked, on.part.way]).toEqual(['well', undefined, 'stair']);
  });

  // Purpose (rules tried in order; readings 4 and 10): what the GM recorded, then a lock Move on passed, then the pack's
  // mark, else open; the map file's `closed` alone shuts nothing.
  it('reads a door as it stands, not as the map file marks it', () => {
    const tied = { ...dungeon.levels[1]!, ties: [{ door: 0, route: 'gate', hidden: false }] };
    const locked = new Map([['gate', { locked: {} as never }]]);
    const open = (doors: Partial<DoorsKept>, packDoors: BigMapLevels['packDoors'] = locked) => openDoors(tied, packDoors, { ...kept(), ...doors }).has(0);
    expect(openDoors(dungeon.levels[1]!, new Map(), kept()).has(0)).toBe(true);
    expect(open({}, new Map())).toBe(true);
    expect(open({})).toBe(false);
    expect(open({}, new Map([['gate', { stuck: true }]]))).toBe(false);
    expect(open({ letThrough: new Set(['gate']) })).toBe(true);
    expect(open({ letThrough: new Set(['gate']), ways: new Map([['gate', 'blocked']]) })).toBe(false);
    expect(open({ ways: new Map([['gate', 'broken']]) })).toBe(true);
  });
});

describe('a step of time with plans', () => {
  let world: FakeWorld;
  beforeEach(() => {
    world = createFakeDb();
    forgetCampaignSetting();
  });

  /** The party in a turn-stepped way with 60 ft a turn, in the tower; `split`: Ash's group stands on the ground floor too. */
  async function tower(split = false): Promise<StepTable> {
    const t = stepTable(world, { split });
    fenRules(world, t);
    const rules = world.tables.library_entries.find((e) => e.pack_entry_id === 'fen-rules')!.data as { exploration: { modes: Record<string, unknown>[] } };
    rules.exploration = { ...rules.exploration, modes: rules.exploration.modes.map((m) => (m.id === 'creep' ? { ...m, movement: { kind: 'perStep', formula: 'speed', unit: 'ft' } } : m)) };
    const expedition = await underWay(world, t, 'creep');
    world.tables.packs.push({ id: 'pack-gull', owner_user_id: t.gm, campaign_id: null, name: 'The Gull Tower', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.tables.campaign_packs.push({ id: 'link-gull', campaign_id: t.campaign, pack_id: 'pack-gull', pack_name: 'The Gull Tower', option_choices: {}, overrides: {}, priority: 1 });
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name, removed: false, data: { id, name, ...data } });
    entry('location', 'gt', 'The Gull Tower', { type: 'area' });
    entry('location', 'gt-ground', 'Ground floor', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/gull.uvtt', squareFeet: 10, rooms: [{ key: '1', squares: [[0, 0, 4, 4]] }] } });
    entry('location', 'gt-1', '1. Gate hall', { type: 'room', parentId: 'gt-ground', key: '1' });
    world.tables.places.push({ id: 'p-ground', campaign_id: t.campaign, name: 'Ground floor', description: '', pack_id: 'pack-gull', pack_entry_id: 'gt-ground', map_asset_id: 'asset-ground', version: 1, undone: false });
    world.tables.level_grids.push({ id: 'grid-ground', campaign_id: t.campaign, place_id: 'p-ground', asset_id: 'asset-ground', width: 10, height: 4, feet: 10, pixels: 50, walls: WALLS, doors: [DOOR], replaced: false, undone: false, version: 1 });
    for (const group of split ? [1, 2] : [1]) {
      world.tables.group_places.push({ id: `visit-${group}`, campaign_id: t.campaign, expedition_id: expedition, group_number: group, place_id: 'p-ground', shown: true, moved_on: false, undone: false, version: 1, created_at: '2026-12-17T09:59:00.000Z' });
      world.tables.grid_moves.push({ id: `stands-${group}`, campaign_id: t.campaign, group_number: group, grid_id: 'grid-ground', kind: 'place', path: [[9, group]], at_col: 9, at_row: group, feet: 0, clock_seconds: 0, explored: [[9, group]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
    }
    return t;
  }
  /** A cellar under the tower, with a map of its own and a stair to its [2, 2] from the ground floor's [8, 1]. */
  function addCellar(t: StepTable) {
    const entry = (kind: string, id: string, data: Record<string, unknown>) =>
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-gull', kind, pack_entry_id: id, name: id, removed: false, data: { id, name: id, ...data } });
    entry('location', 'gt-cellar', { type: 'floor', parentId: 'gt', vtt: { file: 'maps/cellar.uvtt', squareFeet: 10 } });
    entry('route', 'gt-stair', { type: 'stairs', from: 'gt-ground', to: 'gt-cellar', fromSquare: { x: 8, y: 1 }, toSquare: { x: 2, y: 2 }, travel: { value: 1, unit: 'turn' } });
    world.tables.places.push({ ...world.tables.places.find((p) => p.id === 'p-ground')!, id: 'p-cellar', name: 'Cellar', pack_entry_id: 'gt-cellar', map_asset_id: 'asset-cellar' });
    world.tables.level_grids.push({ ...world.tables.level_grids[0]!, id: 'grid-cellar', campaign_id: t.campaign, place_id: 'p-cellar', asset_id: 'asset-cellar', walls: [], doors: [] });
  }
  const plan = async (t: StepTable, group: number, path: Square[], way: string | null = null) => {
    const { error } = await world.db.rpc('set_group_plan', { campaign: t.campaign, party_group: group, grid: 'grid-ground', path, way } as never);
    if (error) throw new Error(error.message);
  };
  /** The app's reads, handed in: everyone at 60 ft, no light. */
  const reads = () => vi.fn(async (): Promise<TravelMorning> => ({ rows: new Map(), starts: () => [], words: () => '', turn: { travellers: new Map([1, 2].map((g) => [g, [{ id: `one-${g}`, name: 'Wren', speed: 60 }]])), radii: new Map() } }));
  async function step(t: StepTable, more: Asked = {}, morning = reads()) {
    const s = stepAsker(world, t);
    const { advance } = await s.asking(more);
    const { advanceStep } = await import('./stepAdvance.ts');
    const did: string[] = [];
    const run = advance.run;
    const count = vi.fn<(...told: unknown[]) => Promise<undefined>>(async () => undefined);
    const got: StepAdvanced = await advanceStep({ ...advance, run: async (c, i) => (did.push(c.name), run(c, i)), handedIn: { ...advance.handedIn, travelMorning: morning, count } });
    return { got, did, undo: s.undo, morning, counted: () => count.mock.calls.map((call) => call[3] as { placeId: string; group: number }) };
  }
  const marker = (group: number) => {
    const last = world.tables.grid_moves.filter((m) => m.group_number === group && !m.undone).at(-1)!;
    return [last.at_col, last.at_row];
  };
  const placeOf = (group: number) => {
    const visit = world.tables.group_places.filter((g) => g.group_number === group && !g.undone && !g.moved_on).at(-1);
    return world.tables.places.find((p) => p.id === visit?.place_id)?.pack_entry_id;
  };
  const planned = async (t: StepTable) => {
    const { data } = await world.db.rpc('group_plans_now', { campaign: t.campaign } as never);
    return Object.fromEntries((data as unknown as { group_number: number; path: Square[] }[]).map((p) => [p.group_number, p.path.length]));
  };

  // Purpose (pts-9 to pts-14): both groups move in the clock's one command, group 1 into room 1 with a square of its plan
  // left; the one Undo puts back both markers, the place and both plans as they were.
  it('moves every group with the clock, and one Undo puts all of it back', async () => {
    const t = await tower(true);
    await plan(t, 1, row(8, 2));
    await plan(t, 2, [[8, 2]]);
    const { got, did, undo } = await step(t);
    expect(did).toEqual(['time.advance']);
    expect(t.clock()).toBe(TURN);
    expect([marker(1), marker(2)]).toEqual([[3, 1], [8, 2]]);
    expect([placeOf(1), placeOf(2)]).toEqual(['gt-1', 'gt-ground']);
    expect(await planned(t)).toEqual({ 1: 1 });
    if (got.result !== 'moved') throw new Error(got.result);
    expect(await undo(got.undo)).toMatchObject({ result: 'undone' });
    expect([t.clock(), marker(1), marker(2), placeOf(1)]).toEqual([0, [9, 1], [9, 2], 'gt-ground']);
    expect(await planned(t)).toEqual({ 1: 7, 2: 1 });
  });

  // Purpose (reading 7; #1417 item 1): a stair at the plan's end is taken with the clock: the marker stands on the stair's
  // square below, the cellar is the place, and its treasure is counted for the group; one Undo brings all of it back up,
  // the way in the plan too.
  it('takes the stair with the clock, counts the arrival, and one Undo brings the party back up', async () => {
    const t = await tower();
    addCellar(t);
    await plan(t, 1, [[8, 1]], 'gt-stair');
    const { got, did, undo, counted } = await step(t);
    expect(did).toEqual(['time.advance']);
    const stands = () => world.tables.grid_moves.filter((m) => m.group_number === 1 && !m.undone).at(-1)!.grid_id;
    expect([stands(), marker(1), placeOf(1), t.clock()]).toEqual(['grid-cellar', [2, 2], 'gt-cellar', TURN]);
    expect(await planned(t)).toEqual({});
    expect(counted()).toEqual([{ campaignId: t.campaign, placeId: 'p-cellar', group: 1 }]);
    if (got.result !== 'moved') throw new Error(got.result);
    expect(await undo(got.undo)).toMatchObject({ result: 'undone' });
    expect([stands(), marker(1), placeOf(1), t.clock()]).toEqual(['grid-ground', [9, 1], 'gt-ground', 0]);
    const { data } = await world.db.rpc('group_plans_now', { campaign: t.campaign } as never);
    expect(data).toMatchObject([{ path: [[8, 1]], way: 'gt-stair' }]);
  });

  // Purpose (SB26, #1805): a group whose night is open does not walk while the other plays on: its marker and its whole
  // plan stay; with nobody else's plan standing the turn reads nothing of the app for it.
  it("leaves a sleeping group's plan where it is", async () => {
    const t = await tower(true);
    await plan(t, 1, row(8, 2));
    await plan(t, 2, [[8, 2]]);
    const turnWith = async (asleep: number[]) => {
      const { advance } = await stepAsker(world, t).asking({});
      const { advanceStep } = await import('./stepAdvance.ts');
      const morning = reads();
      const got = await advanceStep({ ...advance, asleep: new Set(asleep), handedIn: { ...advance.handedIn, travelMorning: morning } });
      return { result: got.result, asked: morning.mock.calls.length };
    };
    expect(await turnWith([1])).toEqual({ result: 'moved', asked: 1 });
    expect([marker(1), marker(2), t.clock()]).toEqual([[9, 1], [8, 2], TURN]);
    expect(await planned(t)).toEqual({ 1: 7 });
    expect(await turnWith([1])).toEqual({ result: 'moved', asked: 0 });
    expect([marker(1), await planned(t), t.clock()]).toEqual([[9, 1], { 1: 7 }, 2 * TURN]);
  });

  // Purpose (#2085): the room a plan ends in, never made before, is made with the region its check names, by the regional
  // tables the app reads from the setting; the turn is asked with the app's own reads, none handed in.
  it('makes the room the plan ends in with its region', async () => {
    const t = await tower();
    const dataOf = (id: string) => world.tables.library_entries.find((e) => e.pack_entry_id === id)!.data as Record<string, unknown>;
    dataOf('fen-rules').wildEncounters = { regionalTables: { 'low-fen': 'enc-low-fen' } };
    dataOf('gt-1').encounterCheck = { tableRef: 'fen:enc-low-fen' };
    await plan(t, 1, row(8, 2));
    const { got } = await stepAsker(world, t).ask();
    expect([got.result, placeOf(1)]).toEqual(['moved', 'gt-1']);
    expect(world.tables.places.find((p) => p.pack_entry_id === 'gt-1' && !p.undone)?.region_id).toBe('low-fen');
  });

  // Purpose (#1638): a slow count of what the group brought never holds the turn.
  it('does not wait for a slow count', async () => {
    const t = await tower();
    await plan(t, 1, row(8, 7));
    const s = stepAsker(world, t);
    const { advance } = await s.asking({});
    const { advanceStep } = await import('./stepAdvance.ts');
    const count = vi.fn(() => new Promise(() => undefined));
    const got = await advanceStep({ ...advance, handedIn: { ...advance.handedIn, travelMorning: reads(), count } });
    expect([got.result, count.mock.calls.length, marker(1)]).toEqual(['moved', 1, [7, 1]]);
  });

  // Purpose: what is left of a plan is walked on the turn after, with that turn's feet.
  it('walks the rest of a plan on the turn after', async () => {
    const t = await tower();
    await plan(t, 1, row(8, 0));
    await step(t);
    expect(marker(1)).toEqual([3, 1]);
    await step(t);
    expect([marker(1), t.clock()]).toEqual([[0, 1], 2 * TURN]);
    expect(await planned(t)).toEqual({});
  });

  // Purpose (reading 1): Advance by is time alone: nobody moves and the plan stands.
  it('moves nobody on Advance by', async () => {
    const t = await tower();
    await plan(t, 1, row(8, 7));
    const { did } = await step(t, { step: 'advanceBy', by: { value: 1, unit: 'turn' }, title: '1 turn' });
    expect(did).toEqual(['time.advanceBy']);
    expect([t.clock(), marker(1), await planned(t)]).toEqual([TURN, [9, 1], { 1: 2 }]);
  });

  // Purpose: with a read that failed the turn is refused whole, so the plan is never left behind in silence.
  it('refuses the turn when a plan can’t be read', async () => {
    const t = await tower();
    await plan(t, 1, row(8, 7));
    const { got } = await step(t, {}, vi.fn(async () => null) as never);
    expect(got).toEqual({ result: 'refused', words: null });
    expect([t.clock(), marker(1)]).toEqual([0, [9, 1]]);
    expect(TURN_PLAN_WORDS.unread).toMatch(/nobody moved/);
  });

  // Purpose: a turn with no plan standing asks the app for nothing of the map, and time passes as before.
  it('asks nothing more when no plan stands', async () => {
    const t = await tower();
    const { got, morning } = await step(t);
    expect(got.result).toBe('moved');
    expect(morning).not.toHaveBeenCalled();
    expect([t.clock(), marker(1)]).toEqual([TURN, [9, 1]]);
  });
});
