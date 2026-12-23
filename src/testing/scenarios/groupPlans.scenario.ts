// A group's plan on a dungeon map, and Next turn carrying every group's plan out in one call (M10 of the Scene build,
// #1790; docs/specs/scene-build.md, SB20 and SB22; hard rule 5). The first scenario is the leak: a plan is the GM's
// alone, by every read, event, log line and refusal. Then: one plan a group, with no log line and no Undo; two groups in
// one call; both doors of Undo, a new drag since or not; all or nothing; the way at a plan's end; and everything that
// takes a plan away. Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { shownInLog, type LogEntry } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import { undoChange } from '../../core/undo.ts';
import { loadGridMoves, markersOf } from '../../modules/expedition/bigMap.ts';
import { undoClockMove } from '../../modules/expedition/clockUndo.ts';
import { addLevelGrid, loadLevelForPlayers, loadLevelsForPlayers, placeParty, stepParty, type Square } from '../../modules/expedition/dungeonMaps.ts';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { clearGroupPlan, loadGroupPlans, setGroupPlan, type TurnPart } from '../../modules/expedition/groupPlans.ts';
import { loadGroupPlaces, setPlace } from '../../modules/expedition/placePlay.ts';
import { advanceTime, endExpedition, loadScene } from '../../modules/expedition/play.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261223160000_m10_1790_group_plans.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m10-1790-group-plans.test.ts' });
const registry = createAppRegistry();

/** The stair's own word: only a plan names it, for no player is ever told of a way by its pack's id. */
const STAIR = 'moth-stair-9k';
const TURN = 600;

interface Table {
  campaign: CampaignHandle;
  /** Player A's, the caller. */
  wren: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
  cellar: PlaceHandle;
  vault: PlaceHandle;
  /** The cellar's map and, down the stair, the vault's. */
  grid: string;
  below: string;
}

/** Both characters in one group at the Bell Cellar, their marker at 1,1 on its map; a stair leads down to the Moth Vault. */
async function atTheStair(ctx: ScenarioContext): Promise<Table> {
  const callerId = crypto.randomUUID();
  const campaign = await ctx.build.campaign({ mode: 'adventure', settings: { caller: callerId } });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack', formatVersion: 4, meta: { id: 'bell-stair', name: 'Bell stair', version: '1.0.0', kind: 'adventure' },
      locations: [{ id: 'cellar', name: 'The Bell Cellar', type: 'location' }, { id: 'vault', name: 'The Moth Vault', type: 'location' }],
      routes: [{ id: STAIR, from: 'cellar', to: 'vault', travel: { value: 1, unit: 'turn' } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const cellar = await ctx.build.place(campaign, { name: 'The Bell Cellar', pack_id: packId, pack_entry_id: 'cellar' });
  const vault = await ctx.build.place(campaign, { name: 'The Moth Vault', pack_id: packId, pack_entry_id: 'vault' });
  await ctx.build.visit(cellar);
  const t = { campaign, wren, ash, cellar, vault, grid: '', below: '' };
  t.grid = await level(ctx, t, cellar);
  t.below = await level(ctx, t, vault);
  await ctx.as('gm', placeParty, { campaignId: campaign.id, group: 1, gridId: t.grid, at: [1, 1] });
  return t;
}
/** A place's map, 9 by 7 squares of 5 ft; kept again, it takes the place of the one before. */
async function level(ctx: ScenarioContext, t: Pick<Table, 'campaign'>, place: PlaceHandle): Promise<string> {
  const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
  return (await ctx.as('gm', addLevelGrid, { campaignId: t.campaign.id, placeId: place.id, assetId: map.id, width: 9, height: 7, feet: 5, pixels: 70, walls: [], doors: [] })).id;
}
/** Ash goes off alone, into a group with its own marker at 1,5 on the cellar's map; the group's number. */
async function split(ctx: ScenarioContext, t: Table): Promise<number> {
  const group = (await ctx.as('gm', chooseGroup, { character: { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId }, group: null })) as number;
  await ctx.as('gm', setPlace, { campaignId: t.campaign.id, group, name: t.cellar.name, placeId: t.cellar.id });
  await ctx.as('gm', placeParty, { campaignId: t.campaign.id, group, gridId: t.grid, at: [1, 5] });
  return group;
}

const PATH: Square[] = [[2, 1], [3, 1], [4, 1], [5, 2]];
const draw = (ctx: ScenarioContext, t: Table, { group = 1, path = PATH, way = null as string | null, gridId = t.grid } = {}) =>
  ctx.as('gm', setGroupPlan, { campaignId: t.campaign.id, group, gridId, path, way });
/** Each group's plan as the GM reads it: its squares and its way. */
const plans = async (ctx: ScenarioContext, t: Table, who: Who = 'gm') =>
  [...((await ctx.read(who, (db) => loadGroupPlans(db, t.campaign.id))) ?? new Map()).values()].map((p) => [p.group, p.path, p.way]);

const sceneOf = async (db: Db, t: Table) => (await loadScene(db, t.campaign.id))!;
/** Next turn as the GM's device sends it, with the clock it reads then. */
const turn = async (ctx: ScenarioContext, t: Table, parts: TurnPart[]) =>
  ctx.as('gm', advanceTime, { campaignId: t.campaign.id, clock: (await ctx.read('gm', (db) => sceneOf(db, t))).clock!, seconds: TURN, plans: parts });
/** What came of a turn that was refused: its words. */
const refusal = (ctx: ScenarioContext, t: Table, parts: TurnPart[]) => turn(ctx, t, parts).then(() => 'carried out', (e: unknown) => String(e));

/** Where everything stands: the clock, each group's marker (its map, its square), place and explored squares, and its plan. */
async function now(ctx: ScenarioContext, t: Table) {
  const read = await ctx.read('gm', async (db) => {
    const scene = await sceneOf(db, t);
    const moves = (await loadGridMoves(db, t.campaign.id))!;
    const places = scene.expedition ? (await loadGroupPlaces(db, t.campaign.id, scene.expedition.id))! : new Map();
    return { clock: scene.clock!.seconds, moves, places: [...places.values()].map((p) => [p.group, p.placeId === t.cellar.id ? 'cellar' : p.placeId === t.vault.id ? 'vault' : 'elsewhere']) };
  });
  return {
    clock: read.clock,
    markers: markersOf(read.moves).map((m) => [m.group, m.gridId === t.grid ? 'cellar' : m.gridId === t.below ? 'vault' : 'another', m.at]),
    places: read.places,
    explored: read.moves.map((m) => m.explored.length),
    plans: await plans(ctx, t),
  };
}
const undoLogged = async (ctx: ScenarioContext, t: Table, type: string, table: string) => {
  const lines = (await ctx.stored('events', { campaign_id: t.campaign.id, type, target_table: table })).sort((a, b) => Number(b.seq) - Number(a.seq));
  await ctx.undo('gm', { campaignId: t.campaign.id, eventId: String(lines[0]?.id) });
};
/** The turn taken back from the log's line. */
const undoTurn = async (ctx: ScenarioContext, t: Table) => {
  const [clock] = await ctx.stored('campaign_clocks', { campaign_id: t.campaign.id });
  await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'campaign_clocks', id: String(clock?.id) }, 'time.advance') });
};
/** The turn taken back by the Scene's own Undo (`undoClockMove`), as roll back takes each. */
const rollBack = (ctx: ScenarioContext, t: Table) =>
  ctx.read('gm', async (db, user) =>
    undoClockMove({
      db, campaignId: t.campaign.id, userId: user.id, expeditionId: (await sceneOf(db, t)).expedition!.id, split: false,
      run: ({ input }) => runCommand(registry, db, user, undoChange, input),
    }),
  );

export const scenarios: Scenario[] = [
  {
    says: "a group's plan is the GM's alone: no table, read, event, log line or refusal tells a player there is one",
    mirrors: mirrors('the policies of public.group_plans, private.standing_plan and public.group_plans_now'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      const campaignId = t.campaign.id;
      const other = await split(ctx, t);
      // A player's own tries at the plan's calls, in the database's words: with no plan, then with one.
      const tries = (who: Who) =>
        ctx.read(who, async (db) => {
          const args = { campaign: campaignId, party_group: 1 };
          const turnArgs = { campaign: campaignId, by_seconds: TURN, seen_version: 1, plans: [{ group: 1, walked: [[2, 1]] }] };
          const answers = [await db.rpc('clear_group_plan', args), await db.rpc('set_group_plan', { ...args, grid: t.grid, path: [[2, 1]] }), await db.rpc('take_turn', turnArgs)];
          return answers.map(({ error }) => error?.message ?? 'answered');
        });
      const readers: Who[] = ['playerA', 'playerB', 'outsider'];
      const before = new Map<Who, string[]>();
      for (const who of readers) before.set(who, await tries(who));

      await draw(ctx, t, { path: [...PATH, [6, 3], [7, 4]], way: STAIR });
      await draw(ctx, t, { group: other, path: [[2, 5], [3, 5], [4, 5]] });
      // A turn that leaves part of each plan, one cleared, and a turn taken back: every kind of line there is.
      await turn(ctx, t, [{ group: 1, walked: PATH.slice(0, 2) }, { group: other, walked: [[2, 5]] }]);
      await ctx.as('gm', clearGroupPlan, { campaignId, group: other });
      await turn(ctx, t, [{ group: 1, walked: PATH.slice(2, 3) }]);
      await undoTurn(ctx, t);
      expect(await plans(ctx, t), `the GM reads what is left (${ctx.side})`).toEqual([[1, [[4, 1], [5, 2], [6, 3], [7, 4]], STAIR]]);

      const secrets = [STAIR, '[7,4]', '[4,5]', 'group_plans', 'plan.set', 'plan.clear'];
      const everything = async (who: Who) =>
        readText(
          await ctx.read(who, async (db) => ({
            table: (await db.from('group_plans').select('*').eq('campaign_id', campaignId)).data ?? [],
            now: (await db.rpc('group_plans_now', { campaign: campaignId })).data ?? [],
            moves: (await db.from('grid_moves').select('*').eq('campaign_id', campaignId)).data ?? [],
            events: (await db.from('events').select('*').eq('campaign_id', campaignId)).data ?? [],
            levels: await loadLevelsForPlayers(db, campaignId),
            level: await loadLevelForPlayers(db, t.grid),
          })),
        ) + (await logRead(ctx, who, campaignId)).all;
      expect(leaksIn(await everything('gm'), secrets), `the GM's own reads hold each (${ctx.side})`).toEqual(secrets);
      for (const who of readers) {
        expect(leaksIn(await everything(who), secrets), `${who} reads none (${ctx.side})`).toEqual([]);
        expect(await plans(ctx, t, who), `${who} is told of no plan (${ctx.side})`).toEqual([]);
        expect(await tries(who), `${who} is refused in the same words, a plan there or not (${ctx.side})`).toEqual(before.get(who));
        expect(before.get(who), `${who} is refused (${ctx.side})`).toEqual(Array(3).fill("You don't have permission to do that."));
        await ctx.refused(who, setGroupPlan, { campaignId, group: 1, gridId: t.grid, path: PATH, way: null });
        await ctx.refused(who, clearGroupPlan, { campaignId, group: 1 });
      }
    },
  },
  {
    says: 'the GM draws one plan for a group, a new one takes its place and Clear takes it away: nobody moves, no time passes, the log shows no line and there is no Undo of it',
    mirrors: mirrors('public.set_group_plan and public.clear_group_plan'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      const campaignId = t.campaign.id;
      const start = await now(ctx, t);
      expect(start).toEqual({ clock: 0, markers: [[1, 'cellar', [1, 1]]], places: [[1, 'cellar']], explored: [1], plans: [] });
      expect(await ctx.as('gm', clearGroupPlan, { campaignId, group: 1 }), `nothing to clear (${ctx.side})`).toBeNull();

      const first = await draw(ctx, t);
      await draw(ctx, t, { path: [[1, 2], [1, 3]], way: STAIR });
      expect(await now(ctx, t), `the newest (${ctx.side})`).toEqual({ ...start, plans: [[1, [[1, 2], [1, 3]], STAIR]] });
      // The stair alone, from the square it is on.
      await draw(ctx, t, { path: [], way: STAIR });
      expect(await plans(ctx, t), `a way alone (${ctx.side})`).toEqual([[1, [], STAIR]]);

      await ctx.as('gm', clearGroupPlan, { campaignId, group: 1 });
      expect(await now(ctx, t), `cleared (${ctx.side})`).toEqual(start);
      expect(await ctx.as('gm', clearGroupPlan, { campaignId, group: 1 }), `cleared twice (${ctx.side})`).toBeNull();

      const { events } = await logRead(ctx, 'gm', campaignId);
      const drawn = events.filter((e) => e.type.startsWith('plan.'));
      expect(drawn.map((e) => e.type).sort(), `each is kept (${ctx.side})`).toEqual(['plan.clear', 'plan.set', 'plan.set', 'plan.set']);
      expect(drawn.filter((main) => shownInLog({ main, events: [main] } as LogEntry, new Map())), `none is shown (${ctx.side})`).toEqual([]);
      const line = await newestLine(ctx, { campaignId, table: 'group_plans', id: String(first) }, 'plan.set');
      await expect(ctx.undo('gm', { campaignId, eventId: line }), `no Undo (${ctx.side})`).rejects.toThrow();

      // Squares that aren't a path from the marker on this map, and a way that isn't this adventure's.
      const wrong: { what: string; plan: Partial<{ path: Square[]; way: string; gridId: string; group: number }> }[] = [
        { what: 'nothing', plan: { path: [] } },
        { what: 'a square jumped', plan: { path: [[2, 1], [4, 1]] } },
        { what: 'off the map', plan: { path: [[0, 1], [-1, 1]] as Square[] } },
        { what: 'half a square', plan: { path: [[1.5, 1]] as Square[] } },
        { what: 'not from the marker', plan: { path: [[4, 1], [5, 1]] } },
        { what: "the marker's own square", plan: { path: [[1, 1], [2, 1]] } },
        { what: 'over 500 squares', plan: { path: Array.from({ length: 501 }, (_, i): Square => [i % 2 ? 1 : 2, 1]) } },
        { what: 'another way', plan: { way: 'no-such-stair' } },
        { what: "another level's map", plan: { gridId: t.below } },
        { what: 'a group of nobody', plan: { group: 2 } },
      ];
      for (const { what, plan } of wrong) await expect(draw(ctx, t, plan), `${what} (${ctx.side})`).rejects.toThrow();
      expect(await now(ctx, t), `nothing kept of them (${ctx.side})`).toEqual(start);
    },
  },
  {
    says: "Next turn carries out every group's plan on one clock, the same request sent twice does it once, and what is left waits for the turn after",
    mirrors: mirrors('public.take_turn'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      const other = await split(ctx, t);
      await draw(ctx, t);
      await draw(ctx, t, { group: other, path: [[2, 5], [3, 5]] });
      const start = await now(ctx, t);
      const clock = (await ctx.read('gm', (db) => sceneOf(db, t))).clock!;
      const requestId = crypto.randomUUID();
      const parts: TurnPart[] = [{ group: 1, walked: PATH.slice(0, 3), explored: [[3, 2]] }, { group: other, walked: [[2, 5], [3, 5]] }];
      const send = (parts_: TurnPart[]) =>
        ctx.read('gm', (db, user) => runCommand(registry, db, user, advanceTime, { campaignId: t.campaign.id, clock, seconds: TURN, plans: parts_ }, { requestId }));
      const once = await send(parts);
      const after = await now(ctx, t);
      expect(after, `both moved (${ctx.side})`).toEqual({
        clock: start.clock + TURN,
        markers: [[1, 'cellar', [4, 1]], [other, 'cellar', [3, 5]]],
        places: start.places,
        explored: [...start.explored, 4, 2],
        plans: [[1, [[5, 2]], null]],
      });
      const twice = await send(parts);
      expect([once.ok, twice.ok], `the repeat is answered (${ctx.side})`).toEqual([true, true]);
      expect(twice.ok && twice.value, `with the same clock (${ctx.side})`).toEqual(once.ok && once.value);
      expect(await now(ctx, t), `and changes nothing (${ctx.side})`).toEqual(after);
      // A second tap that saw the old clock moves nobody.
      const late = await ctx.read('gm', (db, user) => runCommand(registry, db, user, advanceTime, { campaignId: t.campaign.id, clock, seconds: TURN, plans: [{ group: 1, walked: [[5, 2]] }] }));
      expect(late.ok, `an old clock (${ctx.side})`).toBe(false);
      expect(await now(ctx, t), `nobody moved on it (${ctx.side})`).toEqual(after);
      // The turn after ends the plan; then a turn with no plan moves the clock alone.
      await turn(ctx, t, [{ group: 1, walked: [[5, 2]] }]);
      await turn(ctx, t, []);
      expect(await now(ctx, t), `the plan is done (${ctx.side})`).toMatchObject({ clock: start.clock + 3 * TURN, markers: [[1, 'cellar', [5, 2]], [other, 'cellar', [3, 5]]], plans: [] });
    },
  },
  {
    says: "one Undo of a turn, from the log or by the Scene's own, puts back every group's marker, dark, place and clock, and its plan of before the tap, a new drag since or not",
    mirrors: mirrors('public.take_turn, private.standing_plan and private.group_plan_rules'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      const other = await split(ctx, t);
      await draw(ctx, t, { path: PATH.slice(0, 2), way: STAIR });
      await draw(ctx, t, { group: other, path: [[2, 5], [3, 5]] });
      const start = await now(ctx, t);
      const parts: TurnPart[] = [{ group: 1, walked: PATH.slice(0, 2), placeId: t.vault.id, way: STAIR, arrives: { gridId: t.below, at: [3, 3] } }, { group: other, walked: [[2, 5]] }];
      const doors = [
        ['the log', undoTurn],
        ["the Scene's own", rollBack],
      ] as const;
      for (const [door, back] of doors) {
        await turn(ctx, t, parts);
        expect(await now(ctx, t), `carried out, for ${door} (${ctx.side})`).toMatchObject({ markers: [[1, 'vault', [3, 3]], [other, 'cellar', [2, 5]]], places: [[1, 'vault'], [other, 'cellar']], plans: [[other, [[3, 5]], null]] });
        // A new drag of each group since the turn never holds its Undo back; it goes with the squares it began at.
        await draw(ctx, t, { gridId: t.below, path: [[4, 3]] });
        await draw(ctx, t, { group: other, path: [[2, 4], [2, 3]] });
        await back(ctx, t);
        expect(await now(ctx, t), `put back by ${door} (${ctx.side})`).toEqual(start);
      }
    },
  },
  {
    says: "a turn refused for one group's part does nothing at all: no marker, no dark, no place, no clock and no plan changes",
    mirrors: mirrors('public.take_turn'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      const other = await split(ctx, t);
      await draw(ctx, t, { way: STAIR });
      await draw(ctx, t, { group: other, path: [[2, 5], [3, 5]] });
      const start = await now(ctx, t);
      const good: TurnPart = { group: other, walked: [[2, 5]] };
      const changed = 'A plan has changed since, so nobody moved';
      const whole = { group: 1, walked: PATH, placeId: t.vault.id, way: STAIR };
      const cases: [string, TurnPart[], string][] = [
        ['squares that do not begin the plan', [good, { group: 1, walked: [[2, 2]] }], changed],
        ['squares past the end of the plan', [good, { group: 1, walked: [...PATH, [6, 2]] }], changed],
        ['the way before the last square', [good, { ...whole, walked: PATH.slice(0, 3) }], changed],
        ["a way that isn't the plan's", [good, { ...whole, way: 'other-stair' }], changed],
        ['a group with no plan', [good, { group: 7, walked: [[2, 1]] }], changed],
        ['one group twice', [good, good], "That turn can't be read"],
        ['a way with no place', [good, { group: 1, walked: PATH, way: STAIR }], "That turn can't be read"],
        ["a place that isn't this campaign's", [good, { ...whole, placeId: crypto.randomUUID() }], "That place isn't in this campaign"],
        ['dark cleared off the map', [good, { group: 1, walked: [[2, 1]], explored: [[40, 1]] }], "Those squares aren't on this map"],
        ['coming out off the map below', [good, { ...whole, arrives: { gridId: t.below, at: [40, 3] } }], "That path isn't on this map"],
      ];
      for (const [what, parts, words] of cases) {
        expect(await refusal(ctx, t, parts), `${what} (${ctx.side})`).toContain(words);
        expect(await now(ctx, t), `${what}: nothing done (${ctx.side})`).toEqual(start);
      }
      // A new drag on the GM's other device: this one's old plan can't move the party.
      await draw(ctx, t, { path: [[1, 2], [1, 3]] });
      expect(await refusal(ctx, t, [good, { group: 1, walked: PATH.slice(0, 2) }]), `an old plan (${ctx.side})`).toContain(changed);
      expect((await now(ctx, t)).markers, `nobody moved (${ctx.side})`).toEqual(start.markers);
    },
  },
  {
    says: "the way at a plan's end is taken by the turn that walks its last square: the group comes out in the place it leads to, on its map if it has one, and the plan is done",
    mirrors: mirrors('public.take_turn'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      await draw(ctx, t, { path: PATH.slice(0, 2), way: STAIR });
      // The squares are walked and the stair waits: the turn's feet were used up.
      await turn(ctx, t, [{ group: 1, walked: PATH.slice(0, 2) }]);
      expect(await now(ctx, t), `at the stair's foot (${ctx.side})`).toMatchObject({ markers: [[1, 'cellar', [3, 1]]], places: [[1, 'cellar']], plans: [[1, [], STAIR]] });
      await turn(ctx, t, [{ group: 1, placeId: t.vault.id, way: STAIR, arrives: { gridId: t.below, at: [3, 3], explored: [[3, 4]] } }]);
      expect(await now(ctx, t), `down it (${ctx.side})`).toEqual({ clock: 2 * TURN, markers: [[1, 'vault', [3, 3]]], places: [[1, 'vault']], explored: [1, 2, 2], plans: [] });
      const down = (await ctx.stored('grid_moves', { campaign_id: t.campaign.id, grid_id: t.below })).map((m) => [m.kind, Number(m.feet)]);
      expect(down, `the stair costs one square (${ctx.side})`).toEqual([['step', 5]]);

      // Walked and taken in one turn: the marker is where it came out, not at the last square walked.
      await ctx.as('gm', setPlace, { campaignId: t.campaign.id, group: 1, name: t.cellar.name, placeId: t.cellar.id });
      await ctx.as('gm', placeParty, { campaignId: t.campaign.id, group: 1, gridId: t.grid, at: [1, 1] });
      await draw(ctx, t, { path: PATH.slice(0, 2), way: STAIR });
      await turn(ctx, t, [{ group: 1, walked: PATH.slice(0, 2), placeId: t.vault.id, way: STAIR, arrives: { gridId: t.below, at: [3, 3] } }]);
      expect(await now(ctx, t), `in one turn (${ctx.side})`).toMatchObject({ markers: [[1, 'vault', [3, 3]]], places: [[1, 'vault']], plans: [] });
      // A walk into another numbered place of the same map: the place changes, and the plan goes on.
      await draw(ctx, t, { gridId: t.below, path: [[4, 3], [5, 3]] });
      await turn(ctx, t, [{ group: 1, walked: [[4, 3]], placeId: t.cellar.id }]);
      expect(await now(ctx, t), `a new place on the way (${ctx.side})`).toMatchObject({ places: [[1, 'cellar']], plans: [[1, [[5, 3]], null]] });
    },
  },
  {
    says: "whatever moves a group by hand, replaces its map, ends the expedition or joins it to another takes its plan away; the Undo of it gives the plan back, but a plan never reaches a new group of the same number",
    mirrors: mirrors('private.standing_plan'),
    async run(ctx) {
      const t = await atTheStair(ctx);
      const campaignId = t.campaign.id;
      await draw(ctx, t);
      const drawn = [[1, PATH, null]];
      const scene = () => ctx.read('gm', (db) => sceneOf(db, t));
      const ends: { what: string; type: string; table: string; act(): Promise<unknown> }[] = [
        { what: 'Put anywhere', type: 'party.place', table: 'grid_moves', act: () => ctx.as('gm', placeParty, { campaignId, group: 1, gridId: t.grid, at: [6, 6] }) },
        // The very square it stood on: a hand on the marker ends the plan all the same.
        { what: 'Put anywhere, on its own square', type: 'party.place', table: 'grid_moves', act: () => ctx.as('gm', placeParty, { campaignId, group: 1, gridId: t.grid, at: [1, 1] }) },
        { what: 'a step by hand', type: 'party.step', table: 'grid_moves', act: () => ctx.as('gm', stepParty, { campaignId, group: 1, gridId: t.grid, path: [[2, 1]] }) },
        { what: 'Relocate party', type: 'place.set', table: 'group_places', act: () => ctx.as('gm', setPlace, { campaignId, group: 1, name: t.vault.name, placeId: t.vault.id }) },
        { what: 'a new map file', type: 'place.addGrid', table: 'level_grids', act: () => level(ctx, t, t.cellar) },
        { what: 'the end of the expedition', type: 'expedition.end', table: 'expeditions', act: async () => ctx.as('gm', endExpedition, { campaignId, expedition: (await scene()).expedition! }) },
      ];
      for (const { what, type, table, act } of ends) {
        await act();
        expect(await plans(ctx, t), `${what} ends it (${ctx.side})`).toEqual([]);
        expect(await refusal(ctx, t, [{ group: 1, walked: [[2, 1]] }]), `${what}: it can't be carried out (${ctx.side})`).toContain('A plan has changed since');
        await undoLogged(ctx, t, type, table);
        expect(await plans(ctx, t), `the Undo of ${what} (${ctx.side})`).toEqual(drawn);
      }

      // Ash's group has a plan, joins the others, and Ash goes off again under the same number: a new group, no plan.
      const other = await split(ctx, t);
      expect(await plans(ctx, t), `the split leaves the first group's (${ctx.side})`).toEqual(drawn);
      await draw(ctx, t, { group: other, path: [[2, 5]] });
      expect(await plans(ctx, t)).toEqual([...drawn, [other, [[2, 5]], null]]);
      await ctx.as('gm', joinUp, { campaignId, together: true, from: other, into: 1 });
      expect(await plans(ctx, t), `joined (${ctx.side})`).toEqual(drawn);
      const again = await ctx.as('gm', chooseGroup, { character: { id: t.ash.id, campaignId, ownerUserId: t.ash.ownerId }, group: null });
      expect([again, await plans(ctx, t)], `a new group of the same number (${ctx.side})`).toEqual([other, drawn]);
    },
  },
];
