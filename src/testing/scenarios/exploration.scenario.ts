// The way of exploring and the Region's two switches (M4 of the Scene build, #1663; docs/specs/scene-build.md, SB1, SB8;
// scn-2, scn-12; hard rule 5). The first scenario is the leak: a player reads their own group's way and the names of the
// places it visited, and nothing else of any place: no mark, no choice, no switch, no log line, nothing of the other
// group's. The rest: the order of the answers (the case table, src/testing/wayOfExploringCases.ts), a choice kept or ended
// through a pack update, a typed place, Start expedition with a choice under one Undo, and the narrowest switch. The pack
// is imported by the GM through the app; every name is invented.
import { expect } from 'vitest';
import { chooseExploration, loadGroupWays, loadVisitedPlaces } from '../../modules/expedition/exploration.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { loadPlaceChain, loadRuleSwitches, placeCheckOf, regionAllows, setCheckInForce, setRegionSwitch } from '../../modules/expedition/placeRules.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import type { WayOfExploring } from '../../modules/expedition/wayOfExploring.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { WAY_CASES, type WayCasePlace } from '../wayOfExploringCases.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021548_m4_1663_region_switches_and_way.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m4-1663-region-switches-and-way.test.ts' });

function fenPack(locations: Row[]): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'reed-roads', name: 'Reed roads', version: '1.0.0', kind: 'adventure' }, locations }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** The fen, with the marks a pack gives (`exploration`), by place. */
const fen = (marks: Partial<Record<'fen' | 'shrine' | 'gate' | 'cellar', WayOfExploring>> = {}): Row[] =>
  [
    { id: 'fen', name: 'The Grey Fen', type: 'region' },
    { id: 'shrine', name: 'The Drowned Shrine', type: 'area', parentId: 'fen', mode: 'dungeon' },
    { id: 'gate', name: 'The Reed Gate', type: 'location', parentId: 'shrine' },
    { id: 'cellar', name: 'The Bell Cellar', type: 'location', parentId: 'shrine', encounterCheck: { name: 'Bell check', replacesScheduled: true, chance: { die: 'd6', on: [1] } } },
  ].map((place) => ({ ...place, ...(marks[place.id as 'fen'] ? { exploration: marks[place.id as 'fen'] } : {}) }));

interface Fen {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
  place(entryId: string, values?: { players_name?: string }): Promise<PlaceHandle>;
}

/** A campaign with the pack, Wren (Player A's) and Ash (Player B's), both in the party. */
async function atTheFen(ctx: ScenarioContext, locations: Row[]): Promise<Fen> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: fenPack(locations) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const nameOf = (entryId: string) => String(locations.find((l) => l.id === entryId)?.name);
  return { campaign, packId, wren, ash, place: (entryId, values) => ctx.build.place(campaign, { name: nameOf(entryId), pack_id: packId, pack_entry_id: entryId, ...values }) };
}

const waysOf = async (ctx: ScenarioContext, who: Who, campaignId: string, asPlayer?: Who) =>
  [...((await ctx.read(who, (db) => loadGroupWays(db, campaignId, asPlayer && ctx.who(asPlayer).userId))) ?? [])];
/** The first group's way, as the player in it reads it. */
const wayNow = async (ctx: ScenarioContext, f: Pick<Fen, 'campaign'>) => (await waysOf(ctx, 'playerA', f.campaign.id))[0]?.[1];
const updateTo = (ctx: ScenarioContext, f: Fen, locations: Row[]) => ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: fenPack(locations) });
const choose = (ctx: ScenarioContext, place: PlaceHandle, way: WayOfExploring) => ctx.as('gm', chooseExploration, { place, way });
const newestChoice = (ctx: ScenarioContext, f: Pick<Fen, 'campaign'>, id: unknown) => newestLine(ctx, { campaignId: f.campaign.id, table: 'exploration_choices', id: String(id) }, 'exploration.choose');

export const scenarios: Scenario[] = [
  {
    says: "a player reads their own group's way of exploring and the names of the places it visited, and nothing else of any place: no mark, no choice, no switch, no log line, nothing of the other group's",
    mirrors: mirrors('public.group_exploration, public.visited_place_names, the policies of public.exploration_choices'),
    async run(ctx) {
      const f = await atTheFen(ctx, fen({ gate: 'waterborne' }));
      const other = await ctx.as('playerB', chooseGroup, { character: { id: f.ash.id, campaignId: f.campaign.id, ownerUserId: f.ash.ownerId }, group: null });
      const gate = await f.place('gate', { players_name: 'A gate of reeds' });
      const cellar = await f.place('cellar');
      const shrine = await f.place('shrine');
      await ctx.build.visit(gate);
      await ctx.build.visit(cellar, { group_number: other });
      await choose(ctx, gate, 'dungeon');
      await choose(ctx, shrine, 'wilderness');
      await ctx.as('gm', setRegionSwitch, { campaignId: f.campaign.id, packId: f.packId, entryId: 'fen', which: 'encounters', on: false });

      const everything = async (who: Who) => {
        const raw = await ctx.read(who, async (db) => ({
          ways: (await db.rpc('group_exploration', { campaign: f.campaign.id })).data,
          visited: (await db.rpc('visited_place_names', { campaign: f.campaign.id })).data,
          scene: (await db.rpc('scene_for_players', { campaign: f.campaign.id })).data,
          choices: (await db.from('exploration_choices').select('*').eq('campaign_id', f.campaign.id)).data,
          switches: (await db.from('place_rule_switches').select('*').eq('campaign_id', f.campaign.id)).data,
        }));
        const log = await logRead(ctx, who, f.campaign.id);
        return { ...raw, log, all: readText(raw) + log.all };
      };
      const parts = (scene: unknown) => (scene as { parts: Record<string, unknown> }).parts;

      const a = await everything('playerA');
      expect(a.ways, `the group, its way and whether that is outdoors, nothing more (${ctx.side})`).toEqual([{ group_number: 1, way: 'dungeon', outdoors: false }]);
      expect(a.visited, `the place and its name for players, nothing more (${ctx.side})`).toEqual([{ group_number: 1, at: 1, place_id: gate.id, place_name: 'A gate of reeds', place_number: null, kind: 'location', above: [] }]);
      expect([parts(a.scene).group_exploration, parts(a.scene).visited_place_names], `the same in the one read of the Scene (${ctx.side})`).toEqual([a.ways, a.visited]);
      expect([a.choices, a.switches], `no row of the GM's (${ctx.side})`).toEqual([[], []]);
      expect(leaksIn(a.all, ['Reed Gate', 'Bell Cellar', 'Drowned Shrine', 'Grey Fen', 'over_mark', 'waterborne', '"gate"', '"cellar"', '"shrine"', cellar.id, shrine.id]), `Player A holds nothing else (${ctx.side})`).toEqual([]);

      // The other group stands at a place shown to nobody: its name, as it was there (SB14), and the choice made for the
      // Area around it, whose own mark there is none.
      const b = await everything('playerB');
      expect([b.ways, b.visited], `Player B's own group's (${ctx.side})`).toEqual([[{ group_number: other, way: 'wilderness', outdoors: true }], [{ group_number: other, at: 1, place_id: cellar.id, place_name: 'The Bell Cellar', place_number: null, kind: 'location', above: [] }]]);
      expect(leaksIn(b.all, ['gate of reeds', 'Drowned Shrine', 'Grey Fen', 'over_mark', gate.id, shrine.id]), `Player B holds nothing else (${ctx.side})`).toEqual([]);
      for (const { log } of [a, b]) expect(log.events.filter((e) => ['exploration.choose', 'region.switch'].includes(e.type)), `no log line (${ctx.side})`).toEqual([]);

      // The GM reads every group's way, and as a player that player's; a player naming another reads nothing; an outsider nothing.
      expect(await waysOf(ctx, 'gm', f.campaign.id), `the GM (${ctx.side})`).toEqual([[1, 'dungeon'], [other, 'wilderness']]);
      expect(await waysOf(ctx, 'gm', f.campaign.id, 'playerB'), `the GM as Player B (${ctx.side})`).toEqual([[other, 'wilderness']]);
      expect(await waysOf(ctx, 'playerB', f.campaign.id, 'playerA'), `Player B as Player A (${ctx.side})`).toEqual([]);
      expect(await ctx.read('playerB', (db) => loadVisitedPlaces(db, f.campaign.id, ctx.who('playerA').userId)), `the names too (${ctx.side})`).toEqual([]);
      expect([await waysOf(ctx, 'outsider', f.campaign.id), await ctx.read('outsider', (db) => loadVisitedPlaces(db, f.campaign.id))], `an outsider (${ctx.side})`).toEqual([[], []]);

      await ctx.refused('playerA', chooseExploration, { place: gate, way: 'wilderness' });
      await ctx.refused('playerA', setRegionSwitch, { campaignId: f.campaign.id, packId: f.packId, entryId: 'fen', which: 'resting', on: false });
    },
  },
  {
    says: "the nearest answer up the place's chain decides, an override before the mark on the same place, a choice made where no mark was only while there is none, and with no answer the Area",
    mirrors: mirrors('private.way_of_place, private.exploration_chain, private.exploration_choice_of'),
    async run(ctx) {
      const id = (c: number, i: number) => `c${c}-p${i}`;
      const entry = (c: number, chain: WayCasePlace[]) => (p: WayCasePlace, i: number): Row => ({
        id: id(c, i),
        name: `Place ${c} ${i}`,
        type: p.type ?? 'location',
        ...(i + 1 < chain.length ? (p.parentKept ? { gmOnly: ['parentId'], parentId: ` ${id(c, i + 1)} ` } : { parentId: id(c, i + 1) }) : {}),
        ...(p.mark ? { exploration: p.mark } : {}),
        ...(p.mode ? { mode: p.mode } : {}),
      });
      // A place whose list of old ids holds an empty one is nobody's parent: a place that sits in none stays so (#1957).
      const stray: Row = { id: 'stray', name: 'The Stray Stone', type: 'location', exploration: 'waterborne', replaces: [''] };
      const f = await atTheFen(ctx, [stray, ...WAY_CASES.flatMap(({ chain }, c) => chain.map(entry(c, chain)))]);
      for (const [c, { what, chain, way }] of WAY_CASES.entries()) {
        for (const [i, { choice }] of chain.entries()) {
          const place = i === 0 || choice ? await f.place(id(c, i)) : null;
          if (place && choice) await ctx.build.wayChoice(place, { way: choice.way, over_mark: choice.overMark });
          // The newest visit is where the group is.
          if (place && i === 0) await ctx.build.visit(place, { created_at: new Date(Date.UTC(2026, 0, 1, 0, c)).toISOString() });
        }
        expect(await wayNow(ctx, f), `${what} (${ctx.side})`).toBe(way);
        // The GM's device, which works the way out itself, walks up through the same places.
        const walked = await ctx.read('gm', (db) => loadPlaceChain(db, f.packId, id(c, 0)));
        expect(walked?.map((e) => e.entryId), `${what}: the GM's device (${ctx.side})`).toEqual(chain.map((_, i) => id(c, i)));
      }
    },
  },
  {
    says: 'a mark that a pack update brings wins over a choice made where there was none, and not over an override; to pick the way the pack gives ends the override; each choice has Undo',
    mirrors: mirrors('public.choose_exploration'),
    async run(ctx) {
      const f = await atTheFen(ctx, fen({ gate: 'waterborne' }));
      const cellar = await f.place('cellar');
      const gate = await f.place('gate');
      const kept = async (id: unknown) => (await ctx.stored('exploration_choices', { id })).map((r) => [r.way, r.over_mark, r.undone]);
      await ctx.build.visit(cellar, { created_at: '2026-01-01T00:00:00.000Z' });

      // The cellar has no mark: a choice, then the pack marks it.
      const choice = await choose(ctx, cellar, 'wilderness');
      expect(await kept(choice), `made where no mark was (${ctx.side})`).toEqual([['wilderness', false, false]]);
      expect(await wayNow(ctx, f)).toBe('wilderness');
      await updateTo(ctx, f, fen({ gate: 'waterborne', cellar: 'waterborne' }));
      expect(await wayNow(ctx, f), `the later mark wins (${ctx.side})`).toBe('waterborne');
      // The same way picked again, now over the mark, is an override: a further update leaves it.
      expect(await choose(ctx, cellar, 'wilderness'), `the same row (${ctx.side})`).toBe(choice);
      expect(await kept(choice)).toEqual([['wilderness', true, false]]);
      await updateTo(ctx, f, fen({ gate: 'waterborne', cellar: 'dungeon' }));
      expect(await wayNow(ctx, f), `the override stays (${ctx.side})`).toBe('wilderness');
      // The pack's own way ends it, and the pack's next mark is followed.
      await choose(ctx, cellar, 'dungeon');
      expect(await kept(choice), `ended, not removed (${ctx.side})`).toEqual([[null, false, false]]);
      await updateTo(ctx, f, fen({ gate: 'waterborne', cellar: 'waterborne' }));
      expect(await wayNow(ctx, f)).toBe('waterborne');
      // Undo puts the override back; a repeat of what already stands writes no line.
      await ctx.undo('gm', { campaignId: f.campaign.id, eventId: await newestChoice(ctx, f, choice) });
      expect([await kept(choice), await wayNow(ctx, f)], `the override again (${ctx.side})`).toEqual([[['wilderness', true, false]], 'wilderness']);
      const lines = async () => (await ctx.stored('events', { campaign_id: f.campaign.id, target_table: 'exploration_choices' })).length;
      const before = await lines();
      await choose(ctx, cellar, 'wilderness');
      expect(await choose(ctx, gate, 'waterborne'), `the pack's own way where nothing was chosen keeps nothing (${ctx.side})`).toBeNull();
      expect(await lines(), `no line (${ctx.side})`).toBe(before);

      // Under an override of the Area above, the pack's way for this place is kept as its own.
      await updateTo(ctx, f, fen({ shrine: 'dungeon' }));
      const shrine = await f.place('shrine');
      await choose(ctx, shrine, 'waterborne');
      await ctx.build.visit(gate, { created_at: '2026-01-01T00:01:00.000Z' });
      expect(await wayNow(ctx, f), `the Area's override reaches the gate (${ctx.side})`).toBe('waterborne');
      const own = await choose(ctx, gate, 'dungeon');
      expect([await kept(own), await wayNow(ctx, f)], `the gate's own (${ctx.side})`).toEqual([[['dungeon', true, false]], 'dungeon']);
      await ctx.undo('gm', { campaignId: f.campaign.id, eventId: await newestChoice(ctx, f, own) });
      expect([await kept(own), await wayNow(ctx, f)], `a first choice undone (${ctx.side})`).toEqual([[['dungeon', true, true]], 'waterborne']);
    },
  },
  {
    says: 'Start expedition keeps the way of exploring for its place in its own request, a place made at Start too, and one Undo takes both back',
    mirrors: mirrors('public.choose_exploration, public.group_exploration'),
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      await ctx.build.character(campaign, { owner: 'playerA' });
      // A typed place with no choice: the database doesn't say, and the expedition's method does.
      const plain = await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'dungeon', place: 'The Moth Gallery' });
      expect(await wayNow(ctx, { campaign }), `no choice (${ctx.side})`).toBeNull();
      const lineOf = async (id: string) => newestLine(ctx, { campaignId: campaign.id, table: 'expeditions', id }, 'expedition.start');
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await lineOf(plain.id) });

      const started = await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'dungeon', place: 'The Eel Weir', exploration: 'waterborne' });
      expect(await wayNow(ctx, { campaign }), `kept for the place made at Start (${ctx.side})`).toBe('waterborne');
      const [choice] = await ctx.stored('exploration_choices', { campaign_id: campaign.id });
      expect([choice?.way, choice?.over_mark]).toEqual(['waterborne', false]);
      const requests = new Set((await ctx.stored('events', { campaign_id: campaign.id, type: 'expedition.start' })).filter((e) => [started.id, choice?.id].includes(e.target_id as string)).map((e) => e.request_id));
      expect(requests.size, `one request (${ctx.side})`).toBe(1);
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await lineOf(started.id) });
      expect((await ctx.stored('exploration_choices', { campaign_id: campaign.id })).map((c) => c.undone), `one Undo takes the choice back (${ctx.side})`).toEqual([true]);
      expect((await ctx.stored('expeditions', { id: started.id })).map((x) => x.undone)).toEqual([true]);
    },
  },
  {
    says: "from point to point another way of exploring changes the place's way and the expedition's method in one request, one Undo puts both back, and a player reads the method alone, never the way; where the place has that way already the method alone changes, with its own Undo",
    mirrors: mirrors('public.choose_exploration, public.change_expedition_method'),
    async run(ctx) {
      const campaign = await ctx.build.campaign();
      await ctx.build.character(campaign, { owner: 'playerA' });
      const trip = await ctx.as('gm', startExpedition, { campaignId: campaign.id, mode: 'app:point-to-point', place: 'The Eel Weir' });
      const [visit] = await ctx.stored('group_places', { campaign_id: campaign.id });
      const place = { id: String(visit!.place_id), campaignId: campaign.id };
      const now = async () => {
        const choice = (await ctx.stored('exploration_choices', { campaign_id: campaign.id })).find((c) => !c.undone);
        return [(await ctx.stored('expeditions', { id: trip.id }))[0]!.mode, choice?.way ?? null];
      };
      const leave = (way: WayOfExploring) => ctx.as('gm', chooseExploration, { place, way, method: { expeditionId: trip.id, mode: 'wilderness' } });
      expect(await now(), `as started (${ctx.side})`).toEqual(['app:point-to-point', null]);

      const choice = await leave('waterborne');
      expect(await now(), `both changed (${ctx.side})`).toEqual(['wilderness', 'waterborne']);
      const written = async () => (await ctx.stored('events', { campaign_id: campaign.id, type: 'exploration.choose' })).filter((e) => !e.reverts_event_id);
      expect([(await written()).map((e) => e.target_table).sort(), new Set((await written()).map((e) => e.request_id)).size], `one request (${ctx.side})`).toEqual([['expeditions', 'exploration_choices'], 1]);
      const theirs = (await logRead(ctx, 'playerA', campaign.id)).events.filter((e) => e.type === 'exploration.choose');
      expect([theirs.map((e) => e.targetTable), leaksIn(readText(theirs), ['waterborne', String(choice), place.id])], `a player reads the method, as with a change of it alone (${ctx.side})`).toEqual([['expeditions'], []]);
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestChoice(ctx, { campaign }, choice) });
      expect(await now(), `one Undo puts both back (${ctx.side})`).toEqual(['app:point-to-point', null]);

      // The place's way stands already: the method alone changes, and its line undoes it.
      await ctx.as('gm', chooseExploration, { place, way: 'waterborne' });
      await leave('waterborne');
      expect(await now(), `the method alone (${ctx.side})`).toEqual(['wilderness', 'waterborne']);
      await ctx.undo('gm', { campaignId: campaign.id, eventId: await newestLine(ctx, { campaignId: campaign.id, table: 'expeditions', id: trip.id }, 'exploration.choose') });
      expect(await now(), `back to point to point (${ctx.side})`).toEqual(['app:point-to-point', 'waterborne']);
    },
  },
  {
    says: "of the Region's Encounters and Resting switches the narrowest set one counts, either way round; off, the check in play never comes due, and the place's own check keeps its own toggle; each has Undo",
    mirrors: mirrors('public.set_place_rule_switch'),
    async run(ctx) {
      const f = await atTheFen(ctx, fen());
      const set = (entryId: string, which: 'encounters' | 'resting', on: boolean) => ctx.as('gm', setRegionSwitch, { campaignId: f.campaign.id, packId: f.packId, entryId, which, on });
      const now = () =>
        ctx.read('gm', async (db) => {
          const chain = (await loadPlaceChain(db, f.packId, 'cellar'))!;
          const switches = (await loadRuleSwitches(db, f.campaign.id))!;
          const check = placeCheckOf(chain, switches)!;
          return { encounters: regionAllows(chain, switches, 'encounters').on, resting: regionAllows(chain, switches, 'resting').on, check: check.none ? 'none' : check.name, inForce: check.inForce };
        });
      const usual = { encounters: true, resting: true, check: 'Bell check', inForce: true };
      expect(await now(), `none set: on (${ctx.side})`).toEqual(usual);

      const wide = await set('fen', 'encounters', false);
      expect(await now(), `off for the region reaches the place inside (${ctx.side})`).toEqual({ ...usual, encounters: false, check: 'none' });
      await set('shrine', 'encounters', true);
      expect(await now(), `on for the Area wins over off for the region (${ctx.side})`).toEqual(usual);
      await set('fen', 'encounters', true);
      await set('shrine', 'encounters', false);
      expect(await now(), `off for the Area wins over on for the region (${ctx.side})`).toEqual({ ...usual, encounters: false, check: 'none' });
      const rest = await set('fen', 'resting', false);
      expect(await now(), `resting is its own switch (${ctx.side})`).toEqual({ encounters: false, resting: false, check: 'none', inForce: true });

      // The place's own toggle still works beside it, and is what counts once encounters are on again.
      await ctx.as('gm', setCheckInForce, { campaignId: f.campaign.id, packId: f.packId, entryId: 'cellar', on: false });
      await set('shrine', 'encounters', true);
      expect(await now(), `the place's own toggle (${ctx.side})`).toEqual({ encounters: true, resting: false, check: 'Bell check', inForce: false });

      const lineOf = (id: string | null) => newestLine(ctx, { campaignId: f.campaign.id, table: 'place_rule_switches', id: String(id) }, 'region.switch');
      await ctx.undo('gm', { campaignId: f.campaign.id, eventId: await lineOf(rest) });
      expect((await now()).resting, `a first switch undone (${ctx.side})`).toBe(true);
      await ctx.undo('gm', { campaignId: f.campaign.id, eventId: await lineOf(wide) });
      expect((await ctx.stored('place_rule_switches', { id: wide })).map((s) => [s.which, s.rule_id, s.value, s.undone]), `a later change undone (${ctx.side})`).toEqual([['encounters', 'encounters', false, false]]);
    },
  },
];
