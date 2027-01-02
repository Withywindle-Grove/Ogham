// A dungeon's doors as players read them (M11 of the Scene build, #1791, with #1802 and #1810; docs/specs/scene-build.md,
// SB21; hard rule 5). The leaks come first: nothing a player's device is sent shows a hidden door, or hints that one is
// left to find. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadBigMapLevels, loadGridMoves } from '../../modules/expedition/bigMap.ts';
import { doorChanges, type DoorIs } from '../../modules/expedition/doors.ts';
import { loadLevelForPlayers, placeParty, revealGrid, stepParty, type GridDoor, type GridWall, type Square } from '../../modules/expedition/dungeonMaps.ts';
import { revealWay, setDoorState } from '../../modules/expedition/dungeonTurn.ts';
import { setGroupPlan, type TurnPart } from '../../modules/expedition/groupPlans.ts';
import { sendDoors } from '../../modules/expedition/levelDoors.ts';
import { levelFileGrid } from '../../modules/expedition/levelFile.ts';
import { loadLevelFile } from '../../modules/expedition/levelFileRead.ts';
import { openSquares } from '../../modules/expedition/levelReach.ts';
import { advanceTime, loadScene } from '../../modules/expedition/play.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, level, linesOf, PLACES, ROAD, sendCopy, sendTies, SIZE, STAIR, STORE_DOOR, STORE_WAY, tower, TUNNEL, upright, walkIn, WALLS, type Entry, type Tower } from './gullTower.ts';
import { logRead, newestLine, readText, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021554_m11_1791_dungeon_doors.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** "The whole level", as Reveal sends it for the ground floor. */
async function showWhole(ctx: ScenarioContext, t: Tower, gridId: string) {
  const squares = await ctx.read('gm', async (db) => {
    const dungeon = await loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: 'gt-ground' } });
    if (!dungeon || dungeon === 'none') throw new Error('The GM reads no dungeon.');
    return openSquares(dungeon, dungeon.at, (await loadGridMoves(db, t.campaign.id)) ?? []);
  });
  await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId, label: 'The whole Ground floor', squares });
}

/** Everything the database sends Player A of the level, as it comes, without what is each campaign's own: two ids and a time. */
async function sent(ctx: ScenarioContext, gridId: string): Promise<Record<string, unknown>> {
  const { data, error } = await ctx.read('playerA', async (db) => await db.rpc('level_for_players', { grid: gridId }));
  if (error || !data) throw new Error(`Player A reads no level: ${error?.message ?? 'nothing sent'}`);
  return { ...(data as Record<string, unknown>), grid: null, place: null, fresh: typeof (data as Record<string, unknown>).fresh };
}

/** The file's own words for the ground floor, as the VTT reader gives them. */
const FILE: Parameters<typeof levelFileGrid>[0] = {
  kind: 'map',
  picture: { type: 'image/png', base64: '' },
  grid: { columns: SIZE.width, rows: SIZE.height, pixelsPerSquare: SIZE.pixels },
  walls: [3, 6].map((x) => ({ from: { x, y: 1 }, to: { x, y: 2 } })),
  doors: [3, 6].map((x) => ({ at: { x, y: 0.5 }, from: { x, y: 0 }, to: { x, y: 1 }, closed: true })),
  lights: [],
  squareFeet: SIZE.feet,
};

/** The map file added as the place page adds it: read against the pack, then kept. The doors as they are stored. */
async function addFile(ctx: ScenarioContext, t: Tower, entryId: string): Promise<{ gridId: string; doors: { secret: boolean }[] }> {
  const file = await ctx.read('gm', (db) => loadLevelFile(db, { id: t.ground.id, pack: { packId: t.packId, entryId } }));
  expect(file === 'none' ? 'no level' : file ? 'a level' : 'unread', 'the place page offers "add the map file"').toBe('a level');
  const grid = levelFileGrid(FILE, file && file !== 'none' ? file.secrets : [], 2048);
  if ('words' in grid) throw new Error(grid.words);
  const gridId = await keepMap(ctx, t, grid.doors, grid.walls);
  const [row] = await ctx.stored('level_grids', { id: gridId });
  return { gridId, doors: (row!.doors as { secret?: boolean }[]).map((d) => ({ secret: d.secret === true })) };
}
/** The store's door stays plain, the cistern's is kept as secret, and no player is sent it. */
async function cisternKeptHidden(ctx: ScenarioContext, t: Tower, entryId = 'gt-ground') {
  const { gridId, doors } = await addFile(ctx, t, entryId);
  expect(doors).toEqual([{ secret: false }, { secret: true }]);
  await walkIn(ctx, t, gridId);
  expect(linesOf((await level(ctx, gridId)).doors)).not.toContain(JSON.stringify(CISTERN_DOOR.line));
}

export const scenarios: Scenario[] = [
  {
    says: 'after "the whole level", a level with nothing hidden reads the same whether or not a secret way is left elsewhere in the dungeon',
    mirrors: mirrors('public.level_for_players and public.reveal_grid'),
    async run(ctx) {
      const reads: Record<string, unknown>[] = [];
      for (const routes of [[ROAD, STORE_WAY], [ROAD, STORE_WAY, TUNNEL]]) {
        const t = await tower(ctx, routes);
        const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
        await showWhole(ctx, t, gridId);
        reads.push(await sent(ctx, gridId));
      }
      expect(reads[1]).toEqual(reads[0]);
    },
  },
  {
    says: 'a hidden way’s door that the map file does not mark is not sent to a player before the GM opens the map',
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      expect((await level(ctx, gridId)).squares).toContainEqual([5, 0]);
      expect(linesOf((await level(ctx, gridId)).doors)).not.toContain(JSON.stringify(CISTERN_DOOR.line));
    },
  },
  {
    says: 'a level with no hidden way keeps its doors before the GM opens the map',
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      expect(linesOf((await level(ctx, gridId)).doors)).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
    },
  },
  {
    says: 'the painted copy of a level with a hidden way is not sent to a player before the GM opens the map',
    mirrors: mirrors('public.level_for_players and private.group_copy_mine'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId);
      const copy = await sendCopy(ctx, t.campaign.id, gridId, 'the ground floor, painted with the cistern’s door in it');
      expect(readText(await sent(ctx, gridId))).not.toContain(copy);
      expect(await ctx.read('playerA', async (db) => (await db.from('assets').select('id').eq('id', copy)).data)).toEqual([]);
    },
  },
  {
    says: 'a hidden door reads as the wall beside it, never as a gap in the walls',
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, { ...CISTERN_DOOR, secret: true }]);
      await walkIn(ctx, t, gridId);
      const read = await level(ctx, gridId);
      expect(linesOf(read.doors)).not.toContain(JSON.stringify(CISTERN_DOOR.line));
      expect(linesOf(read.walls)).toContain(JSON.stringify(CISTERN_DOOR.line));
    },
  },
  {
    says: 'a way whose secret mark the pack keeps for the GM is stored as a secret door, and a plain door stays plain',
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, gmOnly: ['type', 'hidden'] }])),
  },
  {
    says: 'a secret way whose ends the pack writes with blanks is stored as a secret door',
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, from: ' gt-store ' }])),
  },
  {
    says: 'a secret way from a room that the pack renamed is stored as a secret door',
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => {
      const places = PLACES.map((p) => (p.id === 'gt-store' ? { ...p, replaces: ['gt-pantry'] } : p));
      await cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, from: 'gt-pantry' }], { places }));
    },
  },
  {
    says: 'a level that the pack renamed is still offered its map file, with its secret doors',
    mirrors: mirrors('public.add_level_grid'),
    run: async (ctx) => {
      const places = PLACES.map((p) => (p.id === 'gt-ground' ? { ...p, replaces: ['gt-first'] } : p));
      await cisternKeptHidden(ctx, await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY], { places, groundId: 'gt-first' }), 'gt-first');
    },
  },
  {
    says: 'a level with a hidden door reads exactly as the level with plain wall there, also with a narrow door, a cut one, or one drawn over a wall',
    mirrors: { rule: 'public.level_for_players in supabase/migrations/20270102002180_maps_1865_drawn_before_sent.sql, private.players_walls in supabase/migrations/20270102001350_maps_2619_border_doors.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const piece = (y0: number, y1: number): GridWall => ({ line: [[6, y0], [6, y1]], squares: [[5, 0], [6, 0]] });
      const cases: [string, GridDoor, GridWall[]][] = [
        ['a door a square wide', CISTERN_DOOR, []],
        ['a door marked secret in the file', { ...CISTERN_DOOR, secret: true }, []],
        ['a narrow door between two bits of wall', { ...piece(0.25, 0.75), closed: true }, [piece(0, 0.25), piece(0.75, 1)]],
        ['a door drawn the other way round', { ...CISTERN_DOOR, line: [[6, 1], [6, 0]] }, []],
        ['a door drawn over the wall', { ...CISTERN_DOOR, closed: true }, [upright(6, 0)]],
      ];
      const readOf = async (routes: Entry[], doors: GridDoor[], walls: GridWall[]) => {
        const t = await tower(ctx, routes);
        const gridId = await keepMap(ctx, t, doors, walls);
        await sendTies(ctx, t);
        await walkIn(ctx, t, gridId, { doors: doors.map((_, i) => i), rooms: [] });
        return sent(ctx, gridId);
      };
      const plain = await readOf([ROAD, STORE_WAY], [STORE_DOOR], [...WALLS, upright(6, 0)]);
      for (const [name, door, walls] of cases) expect(await readOf([ROAD, STORE_WAY, CISTERN_WAY], [STORE_DOOR, door], [...WALLS, ...walls]), `${name} (${ctx.side})`).toEqual(plain);
    },
  },
  {
    says: 'a hidden door is sent once the GM shows its way, and is wall again, its painted copy held back, once the way is hidden again',
    mirrors: mirrors('private.hidden_doors and private.hide_copies_of_way'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
      const copy = await sendCopy(ctx, t.campaign.id, gridId, 'the ground floor');
      const seen = async () => {
        const read = await level(ctx, gridId);
        return { doors: linesOf(read.doors), looks: read.looks.map((d) => [JSON.stringify(d.line), d.open]), copy: read.viewAssetId === copy };
      };
      const [store, cistern] = linesOf([STORE_DOOR, CISTERN_DOOR]);
      expect(await seen(), `hidden (${ctx.side})`).toEqual({ doors: [store], looks: [[store, true]], copy: true });
      const way = { campaignId: t.campaign.id, packId: t.packId, route: 'gt-cistern-way', label: '3. Cistern' };
      await ctx.as('gm', revealWay, { ...way, shown: true, sights: [{ group: 1, grid: gridId, doors: [0, 1] }] });
      expect(await seen(), `shown (${ctx.side})`).toEqual({ doors: [store, cistern], looks: [[store, true], [cistern, true]], copy: true });
      await ctx.as('gm', revealWay, { ...way, shown: false });
      expect(await seen(), `hidden again (${ctx.side})`).toEqual({ doors: [store], looks: [[store, true]], copy: false });
    },
  },
  {
    says: 'players see a door as their group last had it in sight, and an Undo gives the earlier look back',
    mirrors: mirrors('private.door_look and private.keep_sight'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR]);
      await sendTies(ctx, t);
      const looks = async () => (await level(ctx, gridId)).looks.map((d) => d.open);
      await walkIn(ctx, t, gridId);
      expect(await looks(), `never in sight: shut (${ctx.side})`).toEqual([false]);
      await ctx.as('gm', stepParty, { campaignId: t.campaign.id, group: 1, gridId, path: [[4, 0]], sight: { doors: [0], rooms: [] } });
      expect(await looks(), `in sight, open (${ctx.side})`).toEqual([true]);
      const door = { campaignId: t.campaign.id, packId: t.packId, route: 'gt-store-way', label: 'The store’s door' };
      const { id } = await ctx.as('gm', setDoorState, { ...door, seen: 'open', state: 'blocked', sights: [] });
      expect(await looks(), `blocked out of sight (${ctx.side})`).toEqual([true]);
      await ctx.as('gm', setDoorState, { ...door, seen: 'blocked', state: 'open', sights: [] });
      await ctx.as('gm', setDoorState, { ...door, seen: 'open', state: 'blocked', sights: [{ group: 1, grid: gridId, doors: [0] }] });
      expect(await looks(), `blocked in sight (${ctx.side})`).toEqual([false]);
      await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'door_states', id }, 'door.setState') });
      expect(await looks(), `the block undone (${ctx.side})`).toEqual([true]);
    },
  },
  {
    says: 'the Undo of a step, a placing, a room shown and a way shown each takes back what it brought into sight',
    mirrors: mirrors('public.group_sights (undoable) and private.keep_sight'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      const on = { campaignId: t.campaign.id, group: 1, gridId, sight: { doors: [0], rooms: [{ number: '1', at: [1, 1] as Square }] } };
      await ctx.as('gm', placeParty, { ...on, at: [0, 0], sight: { doors: [], rooms: [] } });
      const makes: [string, string, () => Promise<{ id: string }>][] = [
        ['party.place', 'grid_moves', () => ctx.as('gm', placeParty, { ...on, at: [1, 0] })],
        ['party.step', 'grid_moves', () => ctx.as('gm', stepParty, { ...on, path: [[2, 0]] })],
        ['map.reveal', 'grid_reveals', () => ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId, label: '2. Store', squares: [[3, 0], [4, 0]] })],
        ['way.reveal', 'way_reveals', () => ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-cistern-way', label: '3. Cistern', shown: true, sights: [{ group: 1, grid: gridId, doors: [1] }] })],
      ];
      const live = async () => (await ctx.stored('group_sights', { grid_id: gridId, undone: false })).length;
      expect(await live(), `nothing in sight yet (${ctx.side})`).toBe(0);
      for (const [type, table, make] of makes) {
        const { id } = await make();
        expect(await live(), `${type} keeps one (${ctx.side})`).toBe(1);
        await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table, id }, type) });
        expect(await live(), `${type} undone (${ctx.side})`).toBe(0);
      }
    },
  },
  {
    says: 'Next turn keeps what its walk and its arrival each bring into sight, refuses it where nobody walked, and its Undo takes both back',
    mirrors: mirrors('public.take_turn and private.sight_of'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, STAIR]);
      const campaignId = t.campaign.id;
      const cellar = await ctx.build.place(t.campaign, { name: 'Cellar', pack_id: t.packId, pack_entry_id: 'gt-cellar' });
      await ctx.build.visit(t.ground);
      const gridId = await keepMap(ctx, t, [STORE_DOOR]);
      const below = await keepMap(ctx, { ...t, ground: cellar }, [CISTERN_DOOR]);
      await sendTies(ctx, t, 2);
      await ctx.as('gm', placeParty, { campaignId, group: 1, gridId, at: [2, 0] });
      const draw = (path: Square[], way: string | null) => ctx.as('gm', setGroupPlan, { campaignId, group: 1, gridId, path, way });
      const turn = async (part: Omit<TurnPart, 'group'>) => ctx.as('gm', advanceTime, { campaignId, clock: (await ctx.read('gm', (db) => loadScene(db, campaignId)))!.clock!, seconds: 600, plans: [{ group: 1, ...part }] });
      const seen = async (grid: string) => {
        const read = await ctx.read('playerA', (db) => loadLevelForPlayers(db, grid));
        const kept = await ctx.stored('group_sights', { grid_id: grid, undone: false });
        return read && [read.looks.map((d) => d.open), kept.flatMap((s) => (s.rooms as { number: string }[]).map((r) => r.number))];
      };
      const store = { doors: [0], rooms: [{ number: '2', at: [3, 0] as Square }] };
      const cistern = { doors: [0], rooms: [{ number: '3', at: [5, 0] as Square }] };
      const down = { way: STAIR.id, placeId: cellar.id, arrives: { gridId: below, at: [5, 0] as Square, ...cistern } };

      await draw([[3, 0], [2, 1]], STAIR.id);
      await turn({ walked: [[3, 0]] });
      expect(await seen(gridId), `nothing sent, nothing kept (${ctx.side})`).toEqual([[false], []]);
      await draw([], STAIR.id);
      await expect(turn({ ...store, ...down }), `nobody walked (${ctx.side})`).rejects.toThrow("That turn can't be read.");
      await draw([[2, 1]], STAIR.id);
      await expect(turn({ walked: [[2, 1]], doors: [1], rooms: [], ...down }), `no such door (${ctx.side})`).rejects.toThrow("Those doors aren't on this map.");
      expect([await seen(gridId), await seen(below)], `a refused turn keeps nothing (${ctx.side})`).toEqual([[[false], []], null]);

      await turn({ walked: [[2, 1]], ...store, ...down });
      expect([await seen(gridId), await seen(below)], `the walk's and the arrival's (${ctx.side})`).toEqual([[[true], ['2']], [[true], ['3']]]);
      const [clock] = await ctx.stored('campaign_clocks', { campaign_id: campaignId });
      await ctx.undo('gm', { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'campaign_clocks', id: String(clock?.id) }, 'time.advance') });
      expect([await seen(gridId), await seen(below)], `the turn undone (${ctx.side})`).toEqual([[[false], []], null]);
    },
  },
  {
    says: "a player's read of a level holds no room number, for a room their group entered and for one it did not, and neither the ties nor the sights themselves",
    mirrors: mirrors('public.level_for_players, and the policies of public.level_door_ties and public.group_sights'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [{ number: '2', at: [4, 0] }, { number: '1', at: [1, 1] }] });
      // Rooms 1 and 2 were entered, room 3 (the cistern) was not. What was entered stays stored; none of it is sent (#2045).
      const stored = (await ctx.stored('group_sights', { grid_id: gridId })).flatMap((s) => (s.rooms as { number: string }[]).map((r) => r.number));
      expect(stored.sort(), `the rooms entered stay stored (${ctx.side})`).toEqual(['1', '2']);
      const read = await sent(ctx, gridId);
      expect(read.rooms, `no room (${ctx.side})`).toEqual([]);
      expect(readText([read]), `no number anywhere in the read (${ctx.side})`).not.toMatch(/"(number|key)"/);
      for (const table of ['level_door_ties', 'group_sights'] as const) {
        expect((await ctx.stored(table, { grid_id: gridId })).length, `${table} is kept (${ctx.side})`).toBeGreaterThan(0);
        expect(await ctx.read('playerA', async (db) => (await db.from(table).select('*').eq('grid_id', gridId)).data), `${table} (${ctx.side})`).toEqual([]);
      }
      expect((await logRead(ctx, 'playerA', t.campaign.id)).all).not.toContain('gt-cistern-way');
      // The hidden door was in the light: the sight kept of it is not of the door.
      expect((await ctx.stored('group_sights', { grid_id: gridId })).flatMap((s) => s.looks)).toEqual([{ door: 0, open: true }]);
      await ctx.refused('playerA', sendDoors, { campaignId: t.campaign.id, gridId, ties: [], ways: {} });
    },
  },
  {
    says: 'a door takes only the changes of its state, Unblock gives back the state under the block, and a tap on an old state is refused',
    mirrors: mirrors('public.set_door_state'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, { ...STORE_WAY, locked: { keyItemId: 'gt-key' } }]);
      const door = { campaignId: t.campaign.id, packId: t.packId, route: 'gt-store-way', label: 'The store’s door' };
      let under: DoorIs | null = null;
      const steps: [DoorIs, DoorIs, boolean][] = [
        ['locked', 'stuck', false],
        ['locked', 'open', true],
        ['open', 'broken', false],
        ['open', 'stuck', true],
        ['stuck', 'open', false],
        ['stuck', 'locked', false],
        ['stuck', 'blocked', true],
        ['blocked', 'open', false],
        ['blocked', 'broken', false],
        ['blocked', 'stuck', true],
        ['stuck', 'broken', true],
        ['broken', 'open', false],
        ['broken', 'stuck', false],
        ['broken', 'locked', false],
        ['broken', 'blocked', true],
        ['blocked', 'broken', true],
      ];
      for (const [seen, state, allowed] of steps) {
        const step = `${seen} to ${state} (${ctx.side})`;
        expect(doorChanges(seen, { hasLock: true, under }).some((c) => c.to === state), `the pop-up: ${step}`).toBe(allowed);
        const done = ctx.as('gm', setDoorState, { ...door, seen, state });
        if (allowed) await done;
        else await expect(done, step).rejects.toThrow("That can't be done to this door now.");
        if (allowed) under = state === 'blocked' ? seen : null;
      }
      await expect(ctx.as('gm', setDoorState, { ...door, seen: 'locked', state: 'open' })).rejects.toThrow('That door has changed since. Tap it again.');
    },
  },
  {
    says: 'a door is locked only while someone of the party carries its key, and a hidden door only once it is shown',
    mirrors: mirrors('private.key_carried and public.set_door_state'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, { ...STORE_WAY, locked: { keyItemId: 'gt-key' } }, CISTERN_WAY]);
      const on = { campaignId: t.campaign.id, packId: t.packId, label: '' };
      const lock = () => ctx.as('gm', setDoorState, { ...on, route: 'gt-store-way', seen: 'open', state: 'locked' });
      await ctx.as('gm', setDoorState, { ...on, route: 'gt-store-way', seen: 'locked', state: 'open' });
      await ctx.build.item(t.wren, { name: 'Iron key', category: 'gear' });
      await expect(lock()).rejects.toThrow('Nobody in the party carries the key to this door.');
      await ctx.build.item(t.wren, { name: 'Brass key', category: 'gear', source_pack_id: t.packId, source_entry_id: 'gt-key' });
      await lock();
      const block = () => ctx.as('gm', setDoorState, { ...on, route: 'gt-cistern-way', seen: 'open', state: 'blocked' });
      await expect(block()).rejects.toThrow('That door is still secret. Reveal it first.');
      await ctx.as('gm', revealWay, { ...on, route: 'gt-cistern-way', shown: true });
      await block();
    },
  },
  {
    says: 'the door of a hidden way that only ends on the level is sent to no player until the GM shows the way',
    mirrors: mirrors('public.level_for_players and private.hidden_doors'),
    async run(ctx) {
      // From the moor the way's point is on this level; from the cellar it is on the cellar's, where the same squares hold
      // the store's door, so the cistern's is held back as the one door that no way names by its point (#1961).
      for (const way of [{ ...CISTERN_WAY, from: 'gt-moor' }, { ...CISTERN_WAY, from: 'gt-cellar', door: STORE_WAY.door }]) {
        const t = await tower(ctx, [ROAD, STORE_WAY, way]);
        const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
        const sight = { doors: [0, 1], rooms: [] };
        await walkIn(ctx, t, gridId, sight);
        const doors = async () => linesOf((await level(ctx, gridId)).doors);
        expect(await doors(), `from ${way.from}, before the GM opens the map`).not.toContain(JSON.stringify(CISTERN_DOOR.line));
        await sendTies(ctx, t);
        expect(await doors(), `from ${way.from}, once the doors are sent`).toEqual(linesOf([STORE_DOOR]));
        await ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-cistern-way', label: '3. Cistern', shown: true, sights: [{ group: 1, grid: gridId, doors: [0, 1] }] });
        expect(await doors(), `from ${way.from}, once the way is shown`).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
      }
    },
  },
  {
    says: 'a door that no way of the pack names keeps a state of its own, by its number on the map',
    mirrors: mirrors('public.set_door_state and private.door_open'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      const set = (door: number, seen: DoorIs, state: DoorIs) =>
        ctx.as('gm', setDoorState, { campaignId: t.campaign.id, packId: t.packId, route: '', at: { gridId, door }, label: '', seen, state, sights: [{ group: 1, grid: gridId, doors: [0, 1] }] });
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
      await set(1, 'open', 'blocked');
      expect((await level(ctx, gridId)).looks.map((d) => d.open)).toEqual([true, false]);
      await set(1, 'blocked', 'open');
      await expect(set(0, 'open', 'blocked'), 'the store’s door has a way of the pack').rejects.toThrow("That door isn't on this map.");
      await expect(set(2, 'open', 'blocked')).rejects.toThrow("That door isn't on this map.");
    },
  },
];
