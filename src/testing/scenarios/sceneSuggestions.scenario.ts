// A player's suggestion of a Rest, a Wait or a way on (M8 part 2 of the Scene build, #1661; docs/specs/scene-build.md,
// SB16; hard rule 5). The first scenario is the leak: a suggestion is read by its writer, the caller of their group and
// the GM, and by nobody else. The second: no answer tells where a hidden wall, door or way is. The rest: one at a time
// with its Undo, passing on and putting away, every way one ends, and a split party. Every name is invented.
import { expect } from 'vitest';
import type { Command } from '../../core/commands.ts';
import { groupEntries } from '../../core/events.ts';
import type { Db } from '../../core/supabase.ts';
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { addLevelGrid, hideGridReveal, placeParty, revealGrid, stepParty } from '../../modules/expedition/dungeonMaps.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { moveOn } from '../../modules/expedition/placeMove.ts';
import { addPiece, setPlace, showPiece } from '../../modules/expedition/placePlay.ts';
import { advanceTime, advanceTimeBy, endExpedition, loadScene, nextPartOfDay, setTime, startDowntime } from '../../modules/expedition/play.ts';
import { loadSceneSuggestions, passOnSceneSuggestion, putAwaySceneSuggestion, sendSceneSuggestion, type SceneSuggestion, type Suggested } from '../../modules/expedition/sceneSuggestions.ts';
import { chooseRest } from '../../modules/expedition/statusPlay.ts';
import { forceMarch, loadTravelGroups, startTravelDay, travelMove } from '../../modules/expedition/travelPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import { sendRequest } from '../../modules/requests/requests.ts';
import { MODES_READ, MODES_WRITTEN } from '../wayModeCases.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

type Row = Record<string, unknown>;

const MIGRATION = 'supabase/migrations/20261226021550_m8s_1661_suggestions.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m8s-1661-suggestions.test.ts' });

const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });

interface Table {
  campaign: CampaignHandle;
  /** Player A's, the caller. */
  wren: CharacterHandle;
  /** Player B's. */
  ash: CharacterHandle;
}

/** A campaign with Wren (Player A's, the caller unless `caller` is false) and Ash (Player B's), on an expedition at an unnamed place. */
async function atTheTable(ctx: ScenarioContext, { caller = true } = {}): Promise<Table> {
  const callerId = crypto.randomUUID();
  const campaign = await ctx.build.campaign({ mode: 'adventure', ...(caller ? { settings: { caller: callerId } } : {}) });
  const wren = await ctx.build.character(campaign, { owner: 'playerA', id: callerId, name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  await ctx.build.visit(await ctx.build.place(campaign, { name: 'The Eel Weir' }));
  return { campaign, wren, ash };
}

interface Weir extends Table {
  cellar: PlaceHandle;
  /** The shown level, with a wall and a secret door on it; and one nobody has shown. */
  grid: string;
  darkGrid: string;
  /** The route rows: the open way, and the one the pack hides. */
  open: string;
  hidden: string;
}

const WALK: [number, number][] = [[2, 1], [3, 1], [4, 1]];
const ALL_SQUARES = Array.from({ length: 63 }, (_, i): [number, number] => [i % 9, Math.floor(i / 9)]);
const DUE: Suggested = { kind: 'rest', rest: 'due' };
const MORNING: Suggested = { kind: 'rest', rest: 'morning' };
const DUSK: Suggested = { kind: 'wait', wait: 'dusk' };
const pathOn = (grid: string, path = WALK, doors: [number, number][] = []): Suggested => ({ kind: 'travel', path: { grid, path, doors } });

/** The table, at a pack's place with one open way, one hidden way and a map with secrets on it. */
async function atTheWeir(ctx: ScenarioContext): Promise<Weir> {
  const t = await atTheTable(ctx);
  const campaignId = t.campaign.id;
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack', formatVersion: 4, meta: { id: 'weir-roads', name: 'Weir roads', version: '1.0.0', kind: 'adventure' },
      locations: [{ id: 'gate', name: 'The Reed Gate', type: 'location' }, { id: 'cellar', name: 'The Bell Cellar', type: 'location' }, { id: 'loft', name: 'The Moth Loft', type: 'location' }],
      routes: [
        { id: 'gate-cellar', from: 'gate', to: 'cellar', travel: MODES_WRITTEN },
        { id: 'gate-loft', from: 'gate', to: 'loft', hidden: true, travel: [{ by: 'ladder', name: 'The rotten ladder', value: 1, unit: 'turn', mode: 'waterborne' }] },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId, packId });
  const gate = await ctx.build.place(t.campaign, { name: 'The Reed Gate', pack_id: packId, pack_entry_id: 'gate' });
  const cellar = await ctx.build.place(t.campaign, { name: 'The Bell Cellar', pack_id: packId, pack_entry_id: 'cellar' });
  const visit = await ctx.build.visit(gate, { created_at: new Date(Date.now() + 1000).toISOString() });
  const piece = await ctx.as('gm', addPiece, { campaignId, placeId: gate.id, kind: 'description', text: 'Reeds hiss in the wind.' });
  await ctx.as('gm', showPiece, { campaignId, row: { id: visit.id }, piece: { id: piece } });
  const level = async (place: PlaceHandle) => {
    const map = await ctx.build.file(t.campaign, { visibility: 'gm', kind: 'map' });
    const walls = [{ line: [[2, 0], [2, 3]] as const, squares: [[1, 1], [2, 1]] as const }];
    const doors = [{ line: [[4, 1], [4, 2]] as const, squares: [[3, 1], [4, 1]] as const, closed: true, secret: true }];
    return (await ctx.as('gm', addLevelGrid, { campaignId, placeId: place.id, assetId: map.id, width: 9, height: 7, feet: 5, pixels: 70, walls, doors })).id;
  };
  const [grid, darkGrid] = [await level(gate), await level(cellar)];
  await ctx.as('gm', revealGrid, { campaignId, gridId: grid, label: '', squares: ALL_SQUARES });
  const routeOf = async (entry: string) => String((await ctx.stored('library_entries', { pack_id: packId, kind: 'route', pack_entry_id: entry }))[0]?.id);
  return { ...t, cellar, grid, darkGrid, open: await routeOf('gate-cellar'), hidden: await routeOf('gate-loft') };
}

/** Player A as Wren, Player B as Ash. */
const send = (ctx: ScenarioContext, who: 'playerA' | 'playerB', t: Table, what: Suggested) => ctx.as(who, sendSceneSuggestion, { character: refOf(who === 'playerA' ? t.wren : t.ash), what });
/** An act on one suggestion, as that person's own screen would ask it. */
const on = (t: Table, id: string, who: Who, mine = false) => ({ suggestion: { id, campaignId: t.campaign.id, mine }, caller: who === 'playerA' ? refOf(t.wren) : null });
const standing = async (ctx: ScenarioContext, who: Who, t: Table): Promise<SceneSuggestion[]> => (await ctx.read(who, (db) => loadSceneSuggestions(db, t.campaign.id))) ?? [];
/** The ids a person reads, the newest first. */
const ids = async (ctx: ScenarioContext, who: Who, t: Table) => (await standing(ctx, who, t)).map((s) => s.id);
/** What each person reads: Player A (the caller), Player B, the GM. */
const readBy = async (ctx: ScenarioContext, t: Table) => ({ a: await ids(ctx, 'playerA', t), b: await ids(ctx, 'playerB', t), gm: await ids(ctx, 'gm', t) });
/** The words a command is refused with, or 'taken'. */
const answer = async <I, T, O>(ctx: ScenarioContext, who: Who, command: Command<I, T, O>, input: I): Promise<string> =>
  ctx.as(who, command, input).then(() => 'taken', (e: unknown) => String(e));
/** The newest line of a command on a table of its own (never the line of a suggestion it ended). */
const lineOf = async (ctx: ScenarioContext, t: Table, type: string, table?: string) => {
  const lines = (await ctx.stored('events', { campaign_id: t.campaign.id, type })).filter((e) => (table ? e.target_table === table : e.target_table !== 'scene_suggestions'));
  return { campaignId: t.campaign.id, eventId: String([...lines].sort((a, b) => Number(b.seq) - Number(a.seq))[0]?.id) };
};
const undoSend = async (ctx: ScenarioContext, who: Who, t: Table, id: string) => {
  const [made] = (await ctx.stored('events', { target_id: id, type: 'sceneSuggestion.send' })).filter((e) => e.before === null);
  await ctx.undo(who, { campaignId: t.campaign.id, eventId: String(made?.id) });
};

/** Everything a person's device can get of the suggestions: both tables asked directly, the read, the events and the log. */
async function everything(ctx: ScenarioContext, who: Who, t: Table): Promise<string> {
  const raw = await ctx.read(who, async (db: Db) => ({
    suggestions: (await db.from('scene_suggestions').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
    putAway: (await db.from('scene_suggestions_put_away').select('*').eq('campaign_id', t.campaign.id)).data ?? [],
    now: await loadSceneSuggestions(db, t.campaign.id),
    events: ((await db.from('events').select('*').eq('campaign_id', t.campaign.id)).data ?? []) as Row[],
  }));
  return readText(raw) + (await logRead(ctx, who, t.campaign.id)).all;
}

export const scenarios: Scenario[] = [
  {
    says: "a suggestion is read by its writer, the caller of their group and the GM, and by no other player: not a co-player, not the caller's own by the rest, not a player of another group, in the tables, the read, the events or the log",
    mirrors: mirrors('the policies of public.scene_suggestions and public.scene_suggestions_put_away, private.scene_caller, private.log_audience_scene_suggestions and public.scene_suggestions_now'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const ashs = await send(ctx, 'playerB', t, MORNING);
      const [seen] = await standing(ctx, 'playerA', t);
      expect(seen, `whole, to the caller (${ctx.side})`).toMatchObject({ id: ashs, actorId: t.ash.id, group: 1, mine: false, to: 'caller', passed: false, rest: 'morning', wait: null, way: null, path: null });
      expect(await readBy(ctx, t), `the writer, the caller and the GM (${ctx.side})`).toEqual({ a: [ashs], b: [ashs], gm: [ashs] });
      expect((await standing(ctx, 'gm', t))[0], `the GM reads whom it is with (${ctx.side})`).toMatchObject({ to: 'caller', passed: false });

      // The caller's own goes to the GM, and a co-player reads nothing of it.
      const wrens = await send(ctx, 'playerA', t, DUSK);
      expect((await standing(ctx, 'gm', t)).find((s) => s.id === wrens), `the caller's own (${ctx.side})`).toMatchObject({ to: 'gm', wait: 'dusk' });
      expect(leaksIn(await everything(ctx, 'playerB', t), [wrens, 'dusk']), `Player B, a co-player (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everything(ctx, 'outsider', t), [wrens, ashs, 'dusk', 'morning']), `an outsider (${ctx.side})`).toEqual([]);
      for (const act of [passOnSceneSuggestion, putAwaySceneSuggestion]) {
        await ctx.refused('playerB', act, on(t, wrens, 'playerB', true));
        await ctx.refused('outsider', act, on(t, wrens, 'outsider', true));
      }

      // The caller goes to another group: Ash's is then the GM's and its writer's alone.
      await undoSend(ctx, 'playerA', t, wrens);
      await ctx.as('playerA', chooseGroup, { character: { id: t.wren.id, campaignId: t.campaign.id, ownerUserId: t.wren.ownerId }, group: null });
      expect(await readBy(ctx, t), `the caller, now in another group (${ctx.side})`).toEqual({ a: [], b: [ashs], gm: [ashs] });
      expect((await standing(ctx, 'gm', t))[0]?.to, `with no caller it is the GM's (${ctx.side})`).toBe('gm');
      const raw = await ctx.read('playerA', async (db) => (await db.from('scene_suggestions').select('*').eq('id', ashs)).data);
      expect(raw, `the table, asked by the player of another group (${ctx.side})`).toEqual([]);
      await ctx.refused('playerA', putAwaySceneSuggestion, on(t, ashs, 'playerA'));
      // One sent from there on is not even in the log of the other group's player.
      const later = await send(ctx, 'playerB', t, { kind: 'wait', wait: 'dawn' });
      expect(leaksIn(await everything(ctx, 'playerA', t), [later, 'dawn']), `sent after the split (${ctx.side})`).toEqual([]);

      // Nobody writes the tables themselves, and nobody suggests as another's character.
      await ctx.refused('playerA', sendSceneSuggestion, { character: { ...refOf(t.ash), ownerUserId: t.wren.ownerId }, what: DUE });
      await ctx.refused('gm', sendSceneSuggestion, { character: refOf(t.ash), what: DUE });
      await ctx.read('playerB', async (db) => await db.from('scene_suggestions').update({ to_gm: false }).eq('id', later));
      expect((await ctx.stored('scene_suggestions', { id: later }))[0]?.to_gm, `a direct write (${ctx.side})`).toBe(true);
    },
  },
  {
    says: "no answer tells where a hidden wall, door or way is: a path over them is taken like any other, and a hidden way or an unshown map gets the answer of one that isn't there",
    mirrors: mirrors('private.suggested_travel, and private.route_ways for the mode'),
    async run(ctx) {
      const t = await atTheWeir(ctx);
      const missing = crypto.randomUUID();
      const travel = (what: Suggested) => answer(ctx, 'playerB', sendSceneSuggestion, { character: refOf(t.ash), what });

      const [way, ...others] = (await ctx.read('playerB', (db) => loadWaysOn(db, t.campaign.id))) ?? [];
      expect([way?.routeId, others], `the open way alone (${ctx.side})`).toEqual([t.open, []]);
      const raw = await ctx.read('playerB', async (db) => (await db.rpc('campaign_ways_on', { campaign: t.campaign.id })).data);
      expect([raw?.[0]?.ways, way?.ways], `with the mode its time is for, where the pack names one of the three (${ctx.side})`).toEqual([MODES_READ, MODES_READ]);

      const wayAnswer = await travel({ kind: 'travel', way: { routeId: missing, by: '' } });
      expect(wayAnswer, ctx.side).toContain("That way isn't open to your group.");
      for (const routeId of [t.hidden, 'the rotten ladder']) expect(await travel({ kind: 'travel', way: { routeId, by: '' } }), `a hidden way, and no way's id (${ctx.side})`).toBe(wayAnswer);
      expect(await travel({ kind: 'travel', way: { routeId: t.hidden, by: 'ladder' } }), `with its way of moving (${ctx.side})`).toBe(wayAnswer);

      const mapAnswer = await travel(pathOn(missing));
      expect(mapAnswer, ctx.side).toContain("That path isn't on a map.");
      for (const grid of [t.darkGrid, 'the cellar']) expect(await travel(pathOn(grid)), `an unshown map, and no map's id (${ctx.side})`).toBe(mapAnswer);
      expect(await travel(pathOn(t.darkGrid, [[99, 99]])), `whatever the path (${ctx.side})`).toBe(mapAnswer);

      // From (1, 1) the walk goes through the wall and the secret door, and says a door where there is none: all taken.
      await send(ctx, 'playerB', t, { kind: 'travel', way: { routeId: t.open, by: 'way-2' }, path: { grid: t.grid, path: WALK, doors: [[2, 1]] } });
      expect((await standing(ctx, 'playerA', t))[0], `the way, the path and the feet worked out (${ctx.side})`).toMatchObject({ way: { routeId: t.open, by: 'way-2' }, path: { grid: t.grid, path: WALK, doors: [[2, 1]], feet: 15 } });
      expect(await travel(pathOn(t.grid, [[1, 1], [5, 5]])),`a jump is no path (${ctx.side})`).toContain("That path isn't on this map.");
      expect(await travel(pathOn(t.grid, [])), `nor is an empty one (${ctx.side})`).toContain("That path isn't on this map.");

      // The other level, shown and then taken from the players again: the answer of one that isn't there.
      const reveal = await ctx.as('gm', revealGrid, { campaignId: t.campaign.id, gridId: t.darkGrid, label: '', squares: ALL_SQUARES });
      expect(await travel(pathOn(t.darkGrid)), `shown (${ctx.side})`).toBe('taken');
      await ctx.as('gm', hideGridReveal, { campaignId: t.campaign.id, revealId: reveal.id });
      expect(await travel(pathOn(t.darkGrid)), `hidden again (${ctx.side})`).toBe(mapAnswer);
    },
  },
  {
    says: 'a player has one suggestion at a time: a new one takes the place of the last, one Undo gives the last back, the Undo is theirs alone, and a rest is suggested on an expedition only',
    mirrors: mirrors('public.send_scene_suggestion, private.scene_suggestion_rules and private.undoes_own_suggestion'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const first = await send(ctx, 'playerB', t, DUE);
      const wrens = await send(ctx, 'playerA', t, DUE);
      const second = await send(ctx, 'playerB', t, DUSK);
      expect(await readBy(ctx, t), `the newest alone, and nobody else's touched (${ctx.side})`).toEqual({ a: [second, wrens], b: [second], gm: [second, wrens] });
      expect((await ctx.stored('scene_suggestions', { id: first })).map((s) => [s.ended_by, s.undone]), `ended, not removed (${ctx.side})`).toEqual([['replaced', false]]);

      await expect(undoSend(ctx, 'gm', t, second), `the GM can't undo what is not theirs (${ctx.side})`).rejects.toThrow();
      await expect(undoSend(ctx, 'playerA', t, second), `nor the caller (${ctx.side})`).rejects.toThrow();
      await undoSend(ctx, 'playerB', t, second);
      expect(await ids(ctx, 'playerB', t), `the last one again (${ctx.side})`).toEqual([first]);

      // Taken back, then another sent: the Undo of the taking back leaves the player one, the newer.
      await ctx.as('playerB', putAwaySceneSuggestion, on(t, first, 'playerB', true));
      expect(await readBy(ctx, t), `taken back, for everyone (${ctx.side})`).toEqual({ a: [wrens], b: [], gm: [wrens] });
      const third = await send(ctx, 'playerB', t, MORNING);
      const takingBack = (await ctx.stored('events', { target_id: first, type: 'sceneSuggestion.putAway' }))[0];
      await ctx.undo('playerB', { campaignId: t.campaign.id, eventId: String(takingBack?.id) });
      expect(await ids(ctx, 'playerB', t), `one at a time (${ctx.side})`).toEqual([third]);

      const { expedition } = (await ctx.read('gm', (db) => loadScene(db, t.campaign.id)))!;
      await ctx.as('gm', endExpedition, { campaignId: t.campaign.id, expedition: expedition! });
      expect(await answer(ctx, 'playerB', sendSceneSuggestion, { character: refOf(t.ash), what: DUE }), ctx.side).toContain('You can suggest a rest only on an expedition.');
      await send(ctx, 'playerB', t, DUSK);
    },
  },
  {
    says: "the caller passes one on to the GM, and may take that back; one the caller or the GM puts away leaves their own view alone and nobody else is told; with no caller a suggestion goes to the GM",
    mirrors: mirrors('public.pass_on_scene_suggestion, public.put_away_scene_suggestion and public.scene_suggestions_now'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const ashs = await send(ctx, 'playerB', t, MORNING);
      await ctx.refused('playerB', passOnSceneSuggestion, { ...on(t, ashs, 'playerB', true), caller: refOf(t.ash) });
      await ctx.refused('gm', passOnSceneSuggestion, on(t, ashs, 'gm'));

      await ctx.as('playerA', passOnSceneSuggestion, on(t, ashs, 'playerA'));
      expect((await standing(ctx, 'gm', t))[0], `passed on (${ctx.side})`).toMatchObject({ id: ashs, to: 'gm', passed: true });
      await ctx.undo('playerA', await lineOf(ctx, t, 'sceneSuggestion.passOn', 'scene_suggestions'));
      expect((await standing(ctx, 'gm', t))[0], `the caller's Undo (${ctx.side})`).toMatchObject({ id: ashs, to: 'caller', passed: false });

      // The GM's: out of the GM's view, back with the GM's own Undo; the players' devices hold nothing of it.
      const [before, wrensBefore] = [await everything(ctx, 'playerB', t), await everything(ctx, 'playerA', t)];
      await ctx.as('gm', putAwaySceneSuggestion, on(t, ashs, 'gm'));
      expect(await readBy(ctx, t), `put away by the GM (${ctx.side})`).toEqual({ a: [ashs], b: [ashs], gm: [] });
      expect([await everything(ctx, 'playerB', t), await everything(ctx, 'playerA', t)], `nobody is told (${ctx.side})`).toEqual([before, wrensBefore]);
      const away = await lineOf(ctx, t, 'sceneSuggestion.putAway');
      await expect(ctx.undo('playerA', away), `not a player's to undo (${ctx.side})`).rejects.toThrow();
      await ctx.undo('gm', away);
      expect(await ids(ctx, 'gm', t), `the GM's Undo (${ctx.side})`).toEqual([ashs]);

      // Put away by the GM and then passed on: the caller's word is a new one, so the GM reads it again.
      await ctx.as('gm', putAwaySceneSuggestion, on(t, ashs, 'gm'));
      await ctx.as('playerA', passOnSceneSuggestion, on(t, ashs, 'playerA'));
      expect(await ids(ctx, 'gm', t), `passed on since (${ctx.side})`).toEqual([ashs]);

      // The caller's: out of the caller's view, and of the GM's as the caller had passed it on. Its writer is not told.
      const ashReads = await everything(ctx, 'playerB', t);
      await ctx.as('playerA', putAwaySceneSuggestion, on(t, ashs, 'playerA'));
      expect(await readBy(ctx, t), `put away by the caller (${ctx.side})`).toEqual({ a: [], b: [ashs], gm: [] });
      expect(await everything(ctx, 'playerB', t), `its writer is not told (${ctx.side})`).toBe(ashReads);
      expect(await answer(ctx, 'playerA', passOnSceneSuggestion, on(t, ashs, 'playerA')), ctx.side).toContain('That suggestion is over.');
      const callers = await lineOf(ctx, t, 'sceneSuggestion.putAway');
      await expect(ctx.undo('gm', callers), `the GM can't undo the caller's (${ctx.side})`).rejects.toThrow();
      await ctx.undo('playerA', callers);
      expect(await readBy(ctx, t), `the caller's own Undo (${ctx.side})`).toEqual({ a: [ashs], b: [ashs], gm: [ashs] });

      const free = await atTheTable(ctx, { caller: false });
      const lone = await send(ctx, 'playerB', free, DUE);
      expect((await ctx.stored('scene_suggestions', { id: lone }))[0]?.to_gm, `with no caller (${ctx.side})`).toBe(true);
      expect(await readBy(ctx, free), `the writer and the GM (${ctx.side})`).toEqual({ a: [], b: [lone], gm: [lone] });
    },
  },
  {
    says: "a suggestion ends when the party moves by any way, rests or waits, and one with a path at any move of the clock; the GM's one Undo of that move gives it back",
    mirrors: mirrors('private.end_scene_suggestions and private.end_scene_suggestions_at'),
    async run(ctx) {
      const t = await atTheWeir(ctx);
      const campaignId = t.campaign.id;
      const scene = async () => (await ctx.read('gm', (db) => loadScene(db, campaignId)))!;
      const time = async (seconds: number) => ({ campaignId, clock: (await scene()).clock!, seconds });
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 0, total: 10, pace: 'foot', gmPerDay: null });
      const travel = async (cost: number) => {
        const row = (await ctx.read('gm', async (db) => loadTravelGroups(db, campaignId, (await loadScene(db, campaignId))!.expedition!.id)))!.get(1)!;
        await ctx.as('gm', travelMove, { campaignId, row, cost, terrainId: null, routeId: null, placeName: 'The Heron Stair', placeId: null });
      };

      // Wren suggests a path and Ash a rest; `left`: whether Ash's still stands after it.
      const endings: { what: string; type: string; left?: true; act(): Promise<unknown> }[] = [
        { what: 'Where now?', type: 'place.set', act: () => ctx.as('gm', setPlace, { campaignId, group: 1, name: 'The Heron Stair' }) },
        { what: 'Move on', type: 'place.moveOn', act: async () => ctx.as('gm', moveOn, { campaignId, placeId: t.cellar.id, turns: 1, seconds: 600, clock: (await scene()).clock! }) },
        { what: 'a step on the map', type: 'party.step', act: () => ctx.as('gm', stepParty, { campaignId, group: 1, gridId: t.grid, path: [[1, 1]] }) },
        { what: 'a placing on the map', type: 'party.place', act: () => ctx.as('gm', placeParty, { campaignId, group: 1, gridId: t.grid, at: [2, 2] }) },
        { what: 'a move by travel that arrives', type: 'travel.move', act: () => travel(3) },
        { what: 'setting out by travel', type: 'travel.move', act: () => travel(40) },
        { what: 'Advance by…', type: 'time.advanceBy', act: async () => ctx.as('gm', advanceTimeBy, await time(1800)) },
        { what: 'Next part of day', type: 'time.partOfDay', act: async () => ctx.as('gm', nextPartOfDay, await time(3600)) },
        { what: 'Next turn', type: 'time.advance', left: true, act: async () => ctx.as('gm', advanceTime, await time(600)) },
        { what: 'a corrected time', type: 'time.set', left: true, act: async () => ctx.as('gm', setTime, { campaignId, clock: (await scene()).clock!, to: 36000 }) },
        {
          what: 'a rest taken with Next turn',
          type: 'time.advance',
          act: async () => {
            await ctx.as('gm', chooseRest, { target: { campaignId, characters: [refOf(t.ash)] }, resting: true });
            await ctx.as('gm', advanceTime, { ...(await time(600)), rest: { actors: [t.ash.id], condition: null, nextDue: null } });
          },
        },
        { what: 'the end of the expedition', type: 'expedition.end', act: async () => ctx.as('gm', endExpedition, { campaignId, expedition: (await scene()).expedition! }) },
      ];
      const path = await send(ctx, 'playerA', t, pathOn(t.grid));
      const rest = await send(ctx, 'playerB', t, MORNING);
      for (const { what, type, left, act } of endings) {
        await act();
        expect(await readBy(ctx, t), `after ${what} (${ctx.side})`).toEqual(left ? { a: [rest], b: [rest], gm: [rest] } : { a: [], b: [], gm: [] });
        await ctx.undo('gm', await lineOf(ctx, t, type));
        expect(await ids(ctx, 'gm', t), `given back after ${what} (${ctx.side})`).toEqual([rest, path]);
        // The two newest log lines, the Undo's and its move's, are still led by the move's own row.
        const lines = groupEntries((await logRead(ctx, 'gm', campaignId)).events).slice(0, 2);
        expect(lines.map((e) => e.main.targetTable), `the log after ${what} and its Undo (${ctx.side})`).not.toContain('scene_suggestions');
      }
      expect(leaksIn(await everything(ctx, 'playerB', t), ['tripEnded', 'waited', 'moved"']), `no player's log says what ended one (${ctx.side})`).toEqual([]);

      // One taken back stays gone once the party has moved: its writer's Undo can't give it back.
      await ctx.as('playerB', putAwaySceneSuggestion, on(t, rest, 'playerB', true));
      const back = { campaignId, eventId: String((await ctx.stored('events', { target_id: rest, type: 'sceneSuggestion.putAway' }))[0]?.id) };
      await ctx.as('gm', setPlace, { campaignId, group: 1, name: 'The Heron Stair' });
      await expect(ctx.undo('playerB', back), `taken back before the move (${ctx.side})`).rejects.toThrow();
      expect(await readBy(ctx, t), ctx.side).toEqual({ a: [], b: [], gm: [] });

      // Start downtime is a rest for everyone, and moves no clock.
      await ctx.as('gm', endExpedition, { campaignId, expedition: (await scene()).expedition! });
      const wait = await send(ctx, 'playerB', t, DUSK);
      await ctx.as('gm', startDowntime, { campaignId, refills: {} });
      expect(await ids(ctx, 'gm', t), `Start downtime (${ctx.side})`).toEqual([]);
      await ctx.undo('gm', await lineOf(ctx, t, 'downtime.start'));
      expect(await ids(ctx, 'gm', t), `its Undo (${ctx.side})`).toEqual([wait]);
    },
  },
  {
    says: "a move by travel closes the group's waiting ask to move on, and its one Undo reopens it; a player's forced march that arrives ends the suggestions, and that player's Undo gives them back",
    mirrors: { rule: `private.undo_own_march in ${MIGRATION}; private.request_rules in supabase/migrations/20261124160000_account_deletion_keeps_rows.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/fm1-group-log-audience.test.ts' },
    async run(ctx) {
      const t = await atTheWeir(ctx);
      const campaignId = t.campaign.id;
      await ctx.as('gm', startTravelDay, { campaignId, group: 1, day: 0, total: 10, pace: 'foot', gmPerDay: null });
      const rowFor = async (who: Who) => (await ctx.read(who, async (db) => loadTravelGroups(db, campaignId, (await loadScene(db, campaignId))!.expedition!.id)))!.get(1)!;
      const travel = async (cost: number) => ctx.as('gm', travelMove, { campaignId, row: await rowFor('gm'), cost, terrainId: null, routeId: null, placeName: 'The Heron Stair', placeId: null });
      const ask = await ctx.as('playerA', sendRequest, {
        character: { id: t.wren.id, campaignId, ownerUserId: t.wren.ownerId }, kind: 'moveOn', text: 'Down to the cellar', callerId: t.wren.id,
        prompt: { to: t.cellar.id, place: 'Unexplored', way: `${t.open}:foot`, word: 'On foot', time: '1 turn', by: 'foot' },
      });
      const asked = async () => (await ctx.stored('requests', { id: ask.id })).map((r) => [r.status, r.answer]);

      for (const [what, cost] of [['arriving', 3], ['setting out', 40]] as const) {
        await travel(cost);
        expect(await asked(), `closed on ${what} (${ctx.side})`).toEqual([['answered', { kind: 'yesNo', yes: false, turns: 0, note: '' }]]);
        await ctx.undo('gm', await lineOf(ctx, t, 'travel.move', 'travel_groups'));
        expect(await asked(), `waiting again after the Undo of ${what} (${ctx.side})`).toEqual([['waiting', null]]);
      }

      // The party has set out; what is suggested on the way ends when a forced march arrives.
      await travel(14);
      const rest = await send(ctx, 'playerB', t, DUE);
      await ctx.as('playerB', forceMarch, { target: { campaignId, group: 1, mine: true }, row: await rowFor('playerB'), added: 5 });
      expect(await readBy(ctx, t), `the march arrives (${ctx.side})`).toEqual({ a: [], b: [], gm: [] });
      await ctx.undo('playerB', await lineOf(ctx, t, 'travel.forceMarch', 'travel_groups'));
      expect(await readBy(ctx, t), `the marcher's own Undo (${ctx.side})`).toEqual({ a: [rest], b: [rest], gm: [rest] });
    },
  },
  {
    says: "in a split party a group's move ends its own suggestions alone, and going to another group ends none",
    mirrors: mirrors('private.end_scene_suggestions_at and private.scene_player_group'),
    async run(ctx) {
      const t = await atTheTable(ctx);
      const wrens = await send(ctx, 'playerA', t, DUE);
      const ashs = await send(ctx, 'playerB', t, MORNING);
      const other = await ctx.as('playerB', chooseGroup, { character: { id: t.ash.id, campaignId: t.campaign.id, ownerUserId: t.ash.ownerId }, group: null });
      expect((await standing(ctx, 'gm', t)).map((s) => [s.id, s.group]), `both stand after the split (${ctx.side})`).toEqual([[ashs, other], [wrens, 1]]);
      await ctx.as('gm', setPlace, { campaignId: t.campaign.id, group: 1, name: 'The Heron Stair' });
      expect(await ids(ctx, 'gm', t), `the party moved (${ctx.side})`).toEqual([ashs]);
      await ctx.as('gm', setPlace, { campaignId: t.campaign.id, group: other, name: 'The Moth Gallery' });
      expect(await ids(ctx, 'gm', t), `then the other group (${ctx.side})`).toEqual([]);
    },
  },
];
