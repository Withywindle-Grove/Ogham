// The players' ways on where only rows of the book's text are shown (the final review of the Scene, N7; mc-28b, mc-28c,
// #1924; hard rule 5). The new Scene has no eye for a place's old description, so no scenario here shows an old piece. A
// town: townOpens.scenario.ts. The world: heron.ts, with ways between its places. Every name is invented.
import { expect } from 'vitest';
import { apart, arrive, atTheHeron, type Heron, heron, hide, moveOn, row, show } from './heron.ts';
import type { Row } from './sceneBuilder.ts';
import type { Scenario, ScenarioContext, Who } from './scenario.ts';

const mirrors = { rule: 'private.place_shown in public.campaign_ways_on, in supabase/migrations/20261227000032_scene_review_ways_on_book_rows.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' };

const WALK = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
/** The hut has a players' name and a loft in it: a Location that holds another, not an Area. */
const PLACES: Row[] = [
  ...heron().map((p) => (p.id === 'hut' ? { ...p, playerView: { name: 'A low hut' } } : p)),
  { id: 'loft', name: 'The Net Loft', type: 'location', key: '5', parentId: 'hut', gm: { text: { blocks: [row('moths', 'Moths fill the rafters.')] } } },
];
const ROUTES: Row[] = [
  { id: 'gate-cellar', from: 'gate', to: 'cellar', type: 'path', travel: WALK },
  { id: 'gate-loft', from: 'gate', to: 'loft', type: 'path', travel: WALK },
  { id: 'gate-crypt', from: 'gate', to: 'crypt', type: 'path', hidden: true, travel: WALK },
];
const atTheFen = (ctx: ScenarioContext) => atTheHeron(ctx, PLACES, { routes: ROUTES });

/** The ways a player is sent (or the GM as a player), by the pack's id: the far place's name and the name of what it is in; never a map number. */
async function ways(ctx: ScenarioContext, who: Who, h: Heron, asPlayer?: Who): Promise<Record<string, { to: unknown; area: unknown }>> {
  const sent = await ctx.read(who, async (db) => {
    const { data, error } = await db.rpc('campaign_ways_on', { campaign: h.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) });
    if (error) throw new Error(`campaign_ways_on (${ctx.side}): ${error.message}`);
    return data as Row[];
  });
  expect(sent.filter((w) => w.to_number !== null), `no map number is sent (${ctx.side})`).toEqual([]);
  const entries = await ctx.stored('library_entries', { pack_id: h.packId, kind: 'route' });
  const found = sent.map((w) => [String(entries.find((e) => e.id === w.route_id)?.pack_entry_id), { to: w.to_name, area: w.to_area_name }] as const);
  return Object.fromEntries(found);
}

export const scenarios: Scenario[] = [
  {
    says: "one row of the book's text shown at a place brings its ways on with no old piece shown, never a hidden one; hidden again they go, and the other group and an outsider get none",
    mirrors,
    async run(ctx) {
      const h = await atTheFen(ctx);
      const gate = await h.place('gate');
      const other = await apart(ctx, h);
      await arrive(ctx, gate);
      await arrive(ctx, gate, { group_number: other });
      expect(await ways(ctx, 'playerA', h), `nothing shown (${ctx.side})`).toEqual({});

      await show(ctx, h, gate, 'posts');
      const open = await ways(ctx, 'playerA', h);
      expect(Object.keys(open).sort(), `one row shown (${ctx.side})`).toEqual(['gate-cellar', 'gate-loft']);
      expect(Object.values(open).map((w) => w.to), `no far place named (${ctx.side})`).toEqual([null, null]);
      expect(await ways(ctx, 'gm', h, 'playerA'), `the GM as Player A (${ctx.side})`).toEqual(open);
      expect(await ways(ctx, 'playerB', h), `the other group, there too (${ctx.side})`).toEqual({});
      expect(await ways(ctx, 'outsider', h), `an outsider (${ctx.side})`).toEqual({});
      expect(await ctx.stored('piece_shows', { campaign_id: h.campaign.id }), `no old piece shown (${ctx.side})`).toEqual([]);

      await hide(ctx, h, gate, 'posts');
      expect(await ways(ctx, 'playerA', h), `the row hidden again (${ctx.side})`).toEqual({});
    },
  },
  {
    says: "a way names its far place once a row of the book's text has been shown there, and the place that one is in once a row of its own has; a visit alone names neither, and a group split off keeps the names its old group read",
    mirrors,
    async run(ctx) {
      const h = await atTheFen(ctx);
      const [gate, cellar, hut] = [await h.place('gate'), await h.place('cellar'), await h.place('hut')];
      await arrive(ctx, cellar);
      await moveOn(ctx, h, hut, 1);
      await moveOn(ctx, h, gate, 1);
      await show(ctx, h, gate, 'posts');
      const far = async (who: Who) => {
        const w = await ways(ctx, who, h);
        return [w['gate-cellar']?.to, w['gate-loft']?.area];
      };
      expect(await far('playerA'), `visited, nothing shown there (${ctx.side})`).toEqual([null, null]);
      await show(ctx, h, cellar, 'bell');
      expect(await far('playerA'), `a row of the cellar (${ctx.side})`).toEqual(['The Bell Cellar', null]);
      await show(ctx, h, hut, 'nets');
      expect(await far('playerA'), `a row of the hut (${ctx.side})`).toEqual(['The Bell Cellar', 'A low hut']);

      // Ash sets off alone and stays at the gate: the rows came along, the old visits are not the new group's own.
      const two = await apart(ctx, h);
      await moveOn(ctx, h, gate, two);
      expect((await far('playerB'))[0], `the group split off (${ctx.side})`).toBe('The Bell Cellar');
      await hide(ctx, h, cellar, 'bell');
      expect([(await far('playerA'))[0], (await far('playerB'))[0]], `hidden from the old group alone (${ctx.side})`).toEqual([null, 'The Bell Cellar']);
    },
  },
];
