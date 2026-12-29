// A place that its pack marks outdoors or indoors (#2438; spec big-test-repairs, BT10; tsr-12, tsr-24; hard rule 5). What a
// player's device is told of its group's place: whether it is outdoors, and never where the answer comes from. The order
// of the marks is the case table, src/testing/outdoorsCases.ts. The pack is imported by the GM through the app; every
// name is invented. And the GM's own mark (#2432): it goes before the pack's, an Update keeps it, one Undo takes it back,
// the answer the place has without it ends it, and players neither set it nor read that it is the GM's.
import { expect } from 'vitest';
import { chooseExploration, loadGroupSkies, loadGroupWays, markOutdoors } from '../../modules/expedition/exploration.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { OUTDOORS_CASES, outdoorsPlaces } from '../outdoorsCases.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const mirrors = (rule: string) => ({
  rule: `${rule} in supabase/migrations/20270102000430_scene_2432_outdoors_by_hand.sql`,
  test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/scene-2438-outdoors.test.ts; supabase/tests/scene-2432-outdoors-by-hand.test.ts',
});

function heathPack(locations: Row[]): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'heath-walls', name: 'Heath walls', version: '1.0.0', kind: 'adventure' }, locations }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** A campaign with the pack and Player A's character in the party. */
async function onTheHeath(ctx: ScenarioContext, locations: Row[]) {
  const campaign = await ctx.build.campaign();
  await ctx.build.character(campaign, { owner: 'playerA' });
  const packId = await ctx.as('gm', importPack, { pack: heathPack(locations) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const place = (entryId: string) => ctx.build.place(campaign, { name: String(locations.find((l) => l.id === entryId)?.name), pack_id: packId, pack_entry_id: entryId });
  const goTo = async (entryId: string, minute: number) => {
    const here = await place(entryId);
    await ctx.build.visit(here, { created_at: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString() });
    return here;
  };
  /** What a player's device is sent, as it stands. */
  const sent = async () =>
    ctx.read('playerA', async (db) => ({
      rows: (await db.rpc('group_exploration', { campaign: campaign.id })).data as Row[],
      scene: ((await db.rpc('scene_for_players', { campaign: campaign.id })).data as { parts: Record<string, unknown> }).parts.group_exploration,
      sky: [...((await loadGroupSkies(db, campaign.id)) ?? [])][0]?.[1],
      way: [...((await loadGroupWays(db, campaign.id)) ?? [])][0]?.[1],
    }));
  return { campaign, packId, place, goTo, sent };
}

const mark = (ctx: ScenarioContext, place: PlaceHandle, outdoors: boolean) => ctx.as('gm', markOutdoors, { place, outdoors });
const yard = (more: Row = {}): Row[] => [{ id: 'yard', name: 'The Broken Yard', type: 'location', exploration: 'dungeon', ...more }];

export const scenarios: Scenario[] = [
  {
    says: "the nearest mark up the place's chain says whether it is outdoors, else whether it is played as a Dungeon; a player is told that answer and the way, and nothing of the mark",
    mirrors: mirrors('public.group_exploration (20270102000290), private.outdoors_of_place'),
    async run(ctx) {
      const id = (c: number) => (i: number) => `o${c}-p${i}`;
      const f = await onTheHeath(ctx, OUTDOORS_CASES.flatMap(({ chain }, c) => outdoorsPlaces(chain, id(c))));
      for (const [c, { what, chain, outdoors, sky }] of OUTDOORS_CASES.entries()) {
        for (const [i, { gm }] of [...chain.entries()].reverse()) if (i > 0 && gm !== undefined) await mark(ctx, await f.place(id(c)(i)), gm);
        const here = await f.goTo(id(c)(0), c);
        if (chain[0]?.gm !== undefined) await mark(ctx, here, chain[0].gm);
        const { rows, scene, sky: read } = await f.sent();
        expect([rows[0]?.outdoors, read], `${what} (${ctx.side})`).toEqual([outdoors, sky]);
        // The whole of what is sent, in the Scene's one read too.
        expect(rows.map((r) => Object.keys(r).sort()), `${what}: nothing more (${ctx.side})`).toEqual([['group_number', 'outdoors', 'way']]);
        expect(scene, `${what}: the same in the Scene's read (${ctx.side})`).toEqual(rows);
      }
    },
  },
  {
    says: 'an Update of the pack brings a new mark to a place that is there already, and takes it away again; the way of exploring stays',
    mirrors: mirrors('private.outdoors_of_place'),
    async run(ctx) {
      const f = await onTheHeath(ctx, yard());
      const updateTo = (locations: Row[]) => ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: heathPack(locations) });
      const now = async () => {
        const { sky, way } = await f.sent();
        return [way, sky];
      };
      await f.goTo('yard', 0);
      expect(await now(), `no mark (${ctx.side})`).toEqual(['dungeon', 'dungeon']);
      await updateTo(yard({ outdoors: true }));
      expect(await now(), `the mark (${ctx.side})`).toEqual(['dungeon', 'wilderness']);
      await updateTo(yard());
      expect(await now(), `gone again (${ctx.side})`).toEqual(['dungeon', 'dungeon']);
    },
  },
  {
    says: "the GM's mark outdoors or indoors is told to players at once as that answer, one Undo takes it back, an Update of the pack keeps it, and a player can neither set it nor read it",
    mirrors: mirrors('public.mark_outdoors, private.outdoors_of_place; the policies of public.exploration_choices (20261226021548)'),
    async run(ctx) {
      const f = await onTheHeath(ctx, yard());
      const here = await f.goTo('yard', 0);
      const sky = async () => (await f.sent()).sky;
      await ctx.refused('playerA', markOutdoors, { place: here, outdoors: true });
      expect(await sky(), `a player's mark is no mark (${ctx.side})`).toBe('dungeon');

      const row = await mark(ctx, here, true);
      expect((await f.sent()).rows, `the answer alone, and the way stays (${ctx.side})`).toEqual([{ group_number: 1, way: 'dungeon', outdoors: true }]);
      expect(await ctx.read('playerA', async (db) => (await db.from('exploration_choices').select('*').eq('campaign_id', f.campaign.id)).data), `no row (${ctx.side})`).toEqual([]);
      expect(await ctx.stored('exploration_choices', { campaign_id: f.campaign.id }), `one row, with no way in it (${ctx.side})`).toMatchObject([{ way: null, over_mark: false, outdoors: true }]);

      // The pack comes to say indoors: the GM's mark is theirs until they end it.
      const updateTo = (locations: Row[]) => ctx.as('gm', updatePack, { packId: f.packId, ownerUserId: ctx.who('gm').userId, pack: heathPack(locations) });
      await updateTo(yard({ outdoors: false }));
      expect(await sky(), `kept over an Update (${ctx.side})`).toBe('wilderness');
      await updateTo(yard());

      const line = await newestLine(ctx, { campaignId: f.campaign.id, table: 'exploration_choices', id: String(row) }, 'exploration.outdoors');
      await ctx.undo('gm', { campaignId: f.campaign.id, eventId: line });
      expect(await sky(), `taken back (${ctx.side})`).toBe('dungeon');
    },
  },
  {
    says: 'the answer a place has without the mark ends the mark, so the pack decides again; the mark and the way of exploring share a row and neither changes the other',
    mirrors: mirrors('public.mark_outdoors; public.choose_exploration (20261226021548)'),
    async run(ctx) {
      const f = await onTheHeath(ctx, yard());
      const here = await f.goTo('yard', 0);
      const choices = async () => (await ctx.stored('exploration_choices', { campaign_id: f.campaign.id })).map(({ way, outdoors }) => ({ way, outdoors }));
      const said = async () => { const { way, sky } = await f.sent(); return [way, sky]; };

      // Indoors is what a Dungeon is without a mark: nothing to keep.
      expect(await mark(ctx, here, false), `no row for the answer it has (${ctx.side})`).toBeNull();
      expect(await choices()).toEqual([]);

      await mark(ctx, here, true);
      await ctx.as('gm', chooseExploration, { place: here, way: 'waterborne' });
      expect([await choices(), await said()], `one row, both (${ctx.side})`).toEqual([[{ way: 'waterborne', outdoors: true }], ['waterborne', 'waterborne']]);
      await mark(ctx, here, false);
      expect([await choices(), await said()], `indoors on the water (${ctx.side})`).toEqual([[{ way: 'waterborne', outdoors: false }], ['waterborne', 'dungeon']]);
      // Outdoors is what the water is without a mark: the mark ends, and the way stays.
      await mark(ctx, here, true);
      expect([await choices(), await said()], `the mark ended (${ctx.side})`).toEqual([[{ way: 'waterborne', outdoors: null }], ['waterborne', 'waterborne']]);
    },
  },
  {
    says: "a place of no pack takes the GM's mark, though it has no way of its own; without one, the method says it",
    mirrors: mirrors('public.mark_outdoors, private.outdoors_of_place; public.group_exploration (20270102000290)'),
    async run(ctx) {
      const f = await onTheHeath(ctx, yard());
      const typed = await ctx.build.place(f.campaign, { name: 'The Cold Ford' });
      await ctx.build.visit(typed);
      const said = async () => { const { way, sky } = await f.sent(); return [way, sky]; };
      expect(await said(), `the method says it (${ctx.side})`).toEqual([null, null]);
      await mark(ctx, typed, true);
      expect(await said(), `outdoors (${ctx.side})`).toEqual([null, 'wilderness']);
      await mark(ctx, typed, false);
      expect(await said(), `indoors (${ctx.side})`).toEqual([null, 'dungeon']);
    },
  },
];
