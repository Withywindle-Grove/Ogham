// The players' drawing of a level that the app draws (#1863; docs/specs/crosshatch-maps.md, CM3; hard rule 5): one for each
// level and group, read by that group's players through their read of the level alone, emptied by a take-back. The leak
// comes first. Every name is invented ("The Gull Tower"): the ground floor from the pack's squares, the hall and the
// store, and behind a secret door in the store's east wall a cistern with steps of a hidden way.
import { expect } from 'vitest';
import { loadBigMapLevels, loadGridMoves } from '../../modules/expedition/bigMap.ts';
import { drawLevelGrid, sendLevelDrawing } from '../../modules/expedition/drawnGrid.ts';
import { hideGridReveal, placeParty, revealGrid, stepParty, type Square } from '../../modules/expedition/dungeonMaps.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { levelDrawing, type LevelDrawing } from '../../modules/expedition/levelDrawing.ts';
import { readLevelMap } from '../../modules/expedition/levelMap.ts';
import { openSquares } from '../../modules/expedition/levelReach.ts';
import type { WayOnLevel } from '../../modules/expedition/levelSquares.ts';
import { packGrid } from '../../modules/expedition/packGrid.ts';
import { asOfGrid, loadTakeBacks } from '../../modules/expedition/takeBacks.ts';
import { CISTERN_WAY, HALL_AND_STORE, ROAD, reveal, sendCopy, sendTies, STORE_WAY, tower, type Entry, type Tower } from './gullTower.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102001070_maps_1590_1619_1863.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** Steps in the cistern, of a hidden way from the moor: the GM's alone until the way is shown. */
const HIDDEN_STEPS: Entry = { id: 'gt-hidden-steps', from: 'gt-moor', to: 'gt-cistern', type: 'stairs', hidden: true, toSquare: { x: 8, y: 1 }, travel: { value: 1, unit: 'turn' } };
/** Steps in the store, of a hidden way from the moor: they are at no door. */
const LOFT_STEPS: Entry = { id: 'gt-loft-steps', from: 'gt-moor', to: 'gt-store', type: 'stairs', hidden: true, toSquare: { x: 4, y: 0 }, travel: { value: 1, unit: 'turn' } };

/** The floor's squares as the pack writes them; `secret`: with the cistern, and a pit in the store that players may not see. */
const squaresOf = (secret: boolean) => ({
  columns: 9,
  rows: 2,
  squareFeet: 5,
  rooms: [{ key: '1', squares: [[0, 0, 3, 2]] }, { key: '2', squares: [[3, 0, 6, 2]] }, ...(secret ? [{ key: '3', squares: [[6, 0, 9, 2]] }] : [])],
  doors: [{ x: 3, y: 0.5 }],
  features: secret ? [{ kind: 'pit', squares: [4, 0, 5, 1] }] : [],
});

interface Floor {
  t: Tower;
  gridId: string;
  secret: boolean;
}

/** The floor's grid made from the pack's squares, the GM's device having looked at its doors (`looked`); `more`: other ways. */
async function floor(ctx: ScenarioContext, secret: boolean, looked = true, more: Entry[] = []): Promise<Floor> {
  const t = await tower(ctx, [...(secret ? [ROAD, STORE_WAY, CISTERN_WAY, HIDDEN_STEPS] : [ROAD, STORE_WAY]), ...more]);
  const hiddenDoors = secret ? [{ x: 6, y: 0.5 }] : [];
  const grid = packGrid(readLevelMap({ vtt: squaresOf(secret) })!, { hiddenDoors, waySquares: waysOn(secret, false) })!;
  const { id } = await ctx.as('gm', drawLevelGrid, { campaignId: t.campaign.id, placeId: t.ground.id, ...grid });
  if (looked) await sendTies(ctx, t);
  return { t, gridId: id, secret };
}
const waysOn = (secret: boolean, shown: boolean): WayOnLevel[] => [{ x: 0, y: 0, hidden: false }, ...(secret ? [{ x: 8, y: 1, hidden: !shown }] : [])];

/** The party walks from the hall into the store. */
async function walk(ctx: ScenarioContext, { t, gridId, secret }: Floor, path: Square[] = HALL_AND_STORE) {
  await ctx.as('gm', placeParty, { campaignId: t.campaign.id, group: 1, gridId, at: [0, 0] });
  return ctx.as('gm', stepParty, { campaignId: t.campaign.id, group: 1, gridId, path, sight: { doors: secret ? [0, 1] : [0], rooms: [] } });
}

const asOf = async (ctx: ScenarioContext, { t, gridId }: Floor) => asOfGrid(await ctx.read('gm', (db) => loadTakeBacks(db, t.campaign.id)), gridId);
const dungeonOf = async (ctx: ScenarioContext, { t }: Floor) => {
  const dungeon = await ctx.read('gm', (db) => loadBigMapLevels(db, t.campaign.id, { pack: { packId: t.packId, entryId: 'gt-ground' } }));
  if (!dungeon || dungeon === 'none') throw new Error('The GM reads no dungeon.');
  return dungeon;
};
/** The squares of the whole level, as Reveal sends them. */
const wholeLevel = async (ctx: ScenarioContext, f: Floor) => {
  const dungeon = await dungeonOf(ctx, f);
  return openSquares(dungeon, dungeon.at, (await ctx.read('gm', (db) => loadGridMoves(db, f.t.campaign.id))) ?? []);
};
/** What the GM's device draws of these squares for the players. */
async function drawingOf(ctx: ScenarioContext, f: Floor, known: readonly Square[]): Promise<LevelDrawing> {
  const dungeon = await dungeonOf(ctx, f);
  const { grid, unfound } = dungeon.levels[dungeon.at]!;
  return levelDrawing({ grid: grid!, map: readLevelMap({ vtt: squaresOf(f.secret) })!, ways: waysOn(f.secret, false) }, { kind: 'players', known, unfound });
}
const send = async (ctx: ScenarioContext, f: Floor, drawing: LevelDrawing, more: { group?: number; asOf?: number | null } = {}) =>
  ctx.as('gm', sendLevelDrawing, { campaignId: f.t.campaign.id, gridId: f.gridId, group: 1, drawing, asOf: await asOf(ctx, f), ...more });

/** All that a person is sent of the level; null: they do not know it. */
async function sent(ctx: ScenarioContext, f: Floor, who: Who = 'playerA'): Promise<Record<string, unknown> | null> {
  const { data, error } = await ctx.read(who, async (db) => await db.rpc('level_for_players', { grid: f.gridId }));
  if (error) throw new Error(error.message);
  return data as Record<string, unknown> | null;
}
/** Without what is each campaign's own. */
const same = (read: Record<string, unknown> | null) => ({ ...read, grid: null, place: null, fresh: typeof read?.fresh });

export const scenarios: Scenario[] = [
  {
    says: 'before the first drawing is sent, a drawn level with a secret way reads as the same level without it: no squares, no walls, and not that it was shown whole',
    mirrors: { ...mirrors('public.level_for_players'), rule: 'public.level_for_players in supabase/migrations/20270102002180_maps_1865_drawn_before_sent.sql' },
    async run(ctx) {
      const reads: unknown[][] = [];
      for (const secret of [true, false]) {
        const f = await floor(ctx, secret);
        await walk(ctx, f);
        const walked = same(await sent(ctx, f));
        const squares = await wholeLevel(ctx, f);
        await ctx.as('gm', revealGrid, { campaignId: f.t.campaign.id, gridId: f.gridId, label: 'The whole Ground floor', squares, whole: true });
        reads.push([walked, same(await sent(ctx, f))]);
      }
      expect(reads[0], ctx.side).toEqual(reads[1]);
      for (const read of reads[0]!) expect(read, ctx.side).toMatchObject({ drawn: true, found: false, squares: [], walls: [], view: null, held: false, views: [] });
    },
  },
  {
    says: "a drawn level whose players have a picture of the pack's reads as any level with a picture",
    mirrors: { ...mirrors('public.level_for_players'), rule: 'public.level_for_players in supabase/migrations/20270102002180_maps_1865_drawn_before_sent.sql' },
    async run(ctx) {
      const f = await floor(ctx, true);
      await walk(ctx, f);
      const picture = await sendCopy(ctx, f.t.campaign.id, f.gridId, 'the ground floor, painted');
      const read = (await sent(ctx, f))!;
      expect(read, ctx.side).toMatchObject({ drawn: false, view: picture, views: [{ group: 1, view: picture, held: false }] });
      expect(read.squares, ctx.side).toHaveLength(6);
    },
  },
  {
    says: 'a drawn level with a secret way reads as the same level without it: walked past the door, and shown whole',
    mirrors: mirrors('public.level_for_players and public.send_level_drawing'),
    async run(ctx) {
      const reads: unknown[][] = [];
      for (const secret of [true, false]) {
        const f = await floor(ctx, secret);
        await walk(ctx, f);
        await send(ctx, f, await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]));
        const walked = same(await sent(ctx, f));
        const squares = await wholeLevel(ctx, f);
        await ctx.as('gm', revealGrid, { campaignId: f.t.campaign.id, gridId: f.gridId, label: 'The whole Ground floor', squares, whole: true });
        await send(ctx, f, await drawingOf(ctx, f, squares));
        reads.push([walked, same(await sent(ctx, f))]);
      }
      expect(reads[0], ctx.side).toEqual(reads[1]);
      for (const read of reads[0]!) expect(read, ctx.side).toMatchObject({ drawn: true, found: false, squares: [], walls: [], view: null, held: false, views: [{ group: 1, view: null, held: false, drawing: { features: [] } }] });
      const [walked, whole] = reads[0]!.map((read) => (read as { views: { drawing: LevelDrawing }[] }).views[0]!.drawing.floor);
      expect(walked, ctx.side).toEqual([[0, 0, 6]]);
      expect(whole, ctx.side).toEqual([[0, 0, 6], [0, 1, 6]]);
    },
  },
  {
    says: 'a take-back empties the drawing at once: a move undone, a room hidden again, and a found secret way hidden again; one made before it is refused',
    mirrors: mirrors('private.hide_level_copies and public.send_level_drawing'),
    async run(ctx) {
      const f = await floor(ctx, true);
      const campaignId = f.t.campaign.id;
      const waits = { drawn: true, held: true, squares: [], walls: [], views: [{ group: 1, view: null, held: true, drawing: null }] };
      const move = await walk(ctx, f);
      const drawing = await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]);
      const takenBack = async (what: string, takeBack: () => Promise<unknown>) => {
        const before = await asOf(ctx, f);
        await send(ctx, f, drawing);
        expect(await sent(ctx, f), `${what}, before (${ctx.side})`).toMatchObject({ held: false, views: [{ drawing }] });
        await takeBack();
        expect(await sent(ctx, f), `${what} (${ctx.side})`).toMatchObject(waits);
        expect((await ctx.stored('level_drawings', { grid_id: f.gridId })).map((d) => d.drawing), `${what}, the row (${ctx.side})`).toEqual([null]);
        await expect(send(ctx, f, drawing, { asOf: before }), `${what}, sent late (${ctx.side})`).rejects.toThrow();
        await expect(send(ctx, f, drawing, { asOf: null }), `${what}, with no count (${ctx.side})`).rejects.toThrow();
        expect(await sent(ctx, f), `${what}, after the late one (${ctx.side})`).toMatchObject(waits);
      };
      await reveal(ctx, f.t, 'gt-cistern-way', true);
      await takenBack('the way hidden again', () => reveal(ctx, f.t, 'gt-cistern-way', false));
      const room = await ctx.as('gm', revealGrid, { campaignId, gridId: f.gridId, label: '2. Store', squares: [[3, 1], [4, 1]] });
      await takenBack('the room hidden again', () => ctx.as('gm', hideGridReveal, { campaignId, revealId: room.id }));
      const [made] = (await ctx.stored('events', { target_id: move.id })).filter((e) => !e.before);
      await takenBack('the move undone', () => ctx.undo('gm', { campaignId, eventId: String(made!.id) }));
      // Drawn again from what is so now, it is shown.
      await send(ctx, f, await drawingOf(ctx, f, [[0, 0]]));
      expect(await sent(ctx, f), ctx.side).toMatchObject({ held: false, views: [{ drawing: { floor: [[0, 0, 1]] } }] });
    },
  },
  {
    says: 'hidden steps shown and hidden again empty the drawing, on a level with no secret door at all; one made before that is refused',
    mirrors: mirrors('private.empty_drawings_when_way_hidden'),
    async run(ctx) {
      const f = await floor(ctx, false, true, [LOFT_STEPS]);
      await walk(ctx, f);
      await reveal(ctx, f.t, LOFT_STEPS.id, true);
      const drawing: LevelDrawing = { ...(await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE])), stairs: [{ squares: { x0: 4, y0: 0, x1: 5, y1: 1 }, down: null }] };
      const before = await asOf(ctx, f);
      await send(ctx, f, drawing);
      expect(await sent(ctx, f), `shown (${ctx.side})`).toMatchObject({ held: false, views: [{ drawing }] });
      await reveal(ctx, f.t, LOFT_STEPS.id, false);
      const waits = { drawn: true, held: true, views: [{ group: 1, view: null, held: true, drawing: null }] };
      expect(await sent(ctx, f), `hidden again (${ctx.side})`).toMatchObject(waits);
      await expect(send(ctx, f, drawing, { asOf: before }), ctx.side).rejects.toThrow();
      expect(await sent(ctx, f), `after the late one (${ctx.side})`).toMatchObject(waits);
    },
  },
  {
    says: "a group's players read their own group's drawing alone, and nobody but the GM reads the table",
    mirrors: mirrors('public.level_for_players and the policy of public.level_drawings'),
    async run(ctx) {
      const f = await floor(ctx, true);
      const campaignId = f.t.campaign.id;
      const tam = await ctx.build.character(f.t.campaign, { owner: 'playerB', name: 'Tam of the Reeds' });
      await walk(ctx, f);
      const two = Number(await ctx.as('playerB', chooseGroup, { character: { id: tam.id, campaignId, ownerUserId: ctx.who('playerB').userId }, group: null }));
      await ctx.as('gm', placeParty, { campaignId, group: two, gridId: f.gridId, at: [1, 1] });
      const ours = await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]);
      const theirs = await drawingOf(ctx, f, [[1, 1]]);
      await send(ctx, f, ours);
      await send(ctx, f, theirs, { group: two });
      expect((await sent(ctx, f))!.views, ctx.side).toEqual([{ group: 1, view: null, held: false, drawing: ours }]);
      expect((await sent(ctx, f, 'playerB'))!.views, ctx.side).toEqual([{ group: two, view: null, held: false, drawing: theirs }]);
      expect(await sent(ctx, f, 'outsider'), ctx.side).toBeNull();
      for (const [who, rows] of [['gm', 2], ['playerA', 0], ['playerB', 0], ['outsider', 0]] as const)
        expect((await ctx.read(who, async (db) => await db.from('level_drawings').select('group_number').eq('grid_id', f.gridId))).data, `${who} (${ctx.side})`).toHaveLength(rows);
      // A move taken back empties its own group's alone.
      const moves = await ctx.stored('grid_moves', { grid_id: f.gridId, group_number: two });
      const [made] = (await ctx.stored('events', { target_id: moves[0]!.id })).filter((e) => !e.before);
      await ctx.undo('gm', { campaignId, eventId: String(made!.id) });
      expect((await sent(ctx, f))!.views, ctx.side).toEqual([{ group: 1, view: null, held: false, drawing: ours }]);
      expect((await ctx.stored('level_drawings', { grid_id: f.gridId, group_number: two }))[0]!.drawing, ctx.side).toBeNull();
    },
  },
  {
    says: 'a group has a picture or a drawing of a level, never both: sending one takes the other off',
    mirrors: mirrors('public.send_level_drawing and private.picture_for_drawing'),
    async run(ctx) {
      const f = await floor(ctx, true);
      const campaignId = f.t.campaign.id;
      await walk(ctx, f);
      const drawing = await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]);
      const picture = await sendCopy(ctx, campaignId, f.gridId, 'the ground floor, painted');
      expect(await sent(ctx, f), `the picture (${ctx.side})`).toMatchObject({ drawn: false, view: picture, views: [{ group: 1, view: picture, held: false }] });
      await send(ctx, f, drawing);
      expect(await sent(ctx, f), `the drawing (${ctx.side})`).toMatchObject({ drawn: true, view: null, views: [{ group: 1, view: null, held: false, drawing }] });
      expect((await ctx.stored('assets', { id: picture }))[0]!.visibility, `the picture held back (${ctx.side})`).toBe('gm');
      const next = await sendCopy(ctx, campaignId, f.gridId, 'the ground floor, painted again');
      const read = (await sent(ctx, f))!;
      expect(read, `a picture again (${ctx.side})`).toMatchObject({ drawn: false, view: next });
      expect(read.views, ctx.side).toEqual([{ group: 1, view: next, held: false }]);
      expect((await ctx.stored('level_drawings', { grid_id: f.gridId })).map((d) => d.drawing), ctx.side).toEqual([null]);
    },
  },
  {
    says: "a drawing waits until the GM's device has looked at the level's hidden ways, and a door that proves to be hidden empties it",
    mirrors: mirrors('public.level_for_players'),
    async run(ctx) {
      const f = await floor(ctx, true, false);
      await walk(ctx, f);
      await send(ctx, f, await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]));
      expect(await sent(ctx, f), ctx.side).toMatchObject({ drawn: true, held: true, views: [{ group: 1, view: null, held: true, drawing: null }] });
      await sendTies(ctx, f.t);
      expect((await sent(ctx, f))!.squares, ctx.side).toEqual([]);
      await send(ctx, f, await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]));
      expect(await sent(ctx, f), ctx.side).toMatchObject({ drawn: true, held: false });
    },
  },
  {
    says: 'a drawing with any part but its own, or for no group, is refused; one that is kept is in no event',
    mirrors: mirrors('public.send_level_drawing'),
    async run(ctx) {
      const f = await floor(ctx, true);
      await walk(ctx, f);
      const drawing = await drawingOf(ctx, f, [[0, 0], ...HALL_AND_STORE]);
      const { walls, ...lacking } = drawing;
      for (const wrong of [{ ...drawing, hidden: [[6, 0]] }, lacking, { ...drawing, walls: walls.length }, [], { ...drawing, floor: Array.from({ length: 40_000 }, () => [0, 0, 1]) }])
        await expect(send(ctx, f, wrong as unknown as LevelDrawing), `${Object.keys(wrong).join()} (${ctx.side})`).rejects.toThrow("That drawing can't be read.");
      await expect(send(ctx, f, drawing, { group: 7 }), ctx.side).rejects.toThrow("That group isn't in this campaign.");
      expect(await ctx.stored('level_drawings', { grid_id: f.gridId }), ctx.side).toEqual([]);
      await send(ctx, f, drawing);
      const events = await ctx.stored('events', { campaign_id: f.t.campaign.id });
      expect(events.length, ctx.side).toBeGreaterThan(0);
      expect(events.filter((e) => e.target_table === 'level_drawings' || JSON.stringify(e).includes('"rounds"')), ctx.side).toEqual([]);
    },
  },
];
