// The shared scenarios on the stand-in (spec docs/specs/shared-scenarios.md, SC-R): every `*.scenario.ts` in this folder,
// each on a fresh stand-in with the GM, Player A, Player B, an outsider and a newcomer. The same scenarios run on the
// real database in supabase/tests/scenarios.test.ts; a scenario green there and red here means the stand-in no longer
// copies the real rule (fix it in a part under src/testing/fakeDb/, SC-F).
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../fakeDb.ts';
import type { Who } from '../permissionCases.ts';
import { INVENTED_PACK, inventedPack } from './inventedPack.ts';
import { collectScenarios, scenarioContext, type ScenarioContext, type ScenarioFile } from './scenario.ts';
import { sceneBuilder, standInWriter, type Row } from './sceneBuilder.ts';

const scenarios = collectScenarios(import.meta.glob<ScenarioFile>('./*.scenario.ts', { eager: true }));

const PEOPLE: Who[] = ['gm', 'playerA', 'playerB', 'outsider', 'newcomer'];

function standIn(): ScenarioContext {
  const world = createFakeDb();
  const ids = Object.fromEntries(PEOPLE.map((who) => [who, world.addPerson(`${who}@reedmouth.test`)])) as Record<Who, string>;
  const userId = (who: Who) => ids[who];
  return scenarioContext({
    side: 'stand-in',
    userId,
    signIn(who) {
      world.signInAs(userId(who));
      return world.db;
    },
    async stored(table, match) {
      const rows = (world.tables as unknown as Record<string, Row[] | undefined>)[table];
      if (!rows) throw new Error(`The stand-in keeps no ${table}`);
      return rows.filter((row) => Object.entries(match).every(([column, value]) => row[column] === value)).map((row) => ({ ...row }));
    },
    build: sceneBuilder(standInWriter(world), userId),
  });
}

describe('the shared scenarios, on the stand-in', () => {
  it('finds the scenario files', () => {
    expect(scenarios.length).toBeGreaterThan(0);
  });

  // SHOW_UNMET=1 runs an unmet scenario as a plain test, so its real reason to fail can be read.
  for (const [says, scenario] of scenarios)
    (scenario.unmet && !import.meta.env.SHOW_UNMET ? it.fails : it)(says, async () => {
      await scenario.run(standIn());
    });
});

describe("the scenarios' builder and fixture, on the stand-in", () => {
  // Purpose: the builder's eight kinds each make a row the app reads back, with the scenario's values over the defaults;
  // two visits share the campaign's one expedition.
  it('makes a campaign with its GM and two players, and a character, an item, a place, its visits, a status, a file and a vote in it', async () => {
    const ctx = standIn();
    const campaign = await ctx.build.campaign();
    const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
    const rope = await ctx.build.item(wren, { qty: 3 });
    const gallery = await ctx.build.place(campaign);
    const muddy = await ctx.build.status(wren);
    const map = await ctx.build.file(campaign, { visibility: 'gm', kind: 'map' });
    const members = await ctx.stored('members', { campaign_id: campaign.id });
    expect(members.map((m) => [m.user_id, m.base_role]).sort()).toEqual(
      [
        [ctx.who('gm').userId, 'gm'],
        [ctx.who('playerA').userId, 'player'],
        [ctx.who('playerB').userId, 'player'],
      ].sort(),
    );
    expect(await ctx.stored('actors', { id: wren.id })).toMatchObject([{ name: 'Wren of the Lantern Wardens', owner_user_id: ctx.who('playerA').userId, approval: 'approved' }]);
    expect(await ctx.stored('inventory_lines', { id: rope.id })).toMatchObject([{ actor_id: wren.id, name: rope.name, qty: 3 }]);
    expect(await ctx.stored('places', { id: gallery.id })).toMatchObject([{ campaign_id: campaign.id, name: gallery.name }]);
    const visits = [await ctx.build.visit(gallery), await ctx.build.visit(gallery)];
    const [expedition] = await ctx.stored('expeditions', { campaign_id: campaign.id });
    expect(await ctx.stored('group_places', { place_id: gallery.id })).toMatchObject(visits.map((v) => ({ id: v.id, expedition_id: expedition!.id, group_number: 1 })));
    expect(await ctx.stored('character_statuses', { id: muddy.id })).toMatchObject([{ actor_id: wren.id, name: muddy.name, secret: false }]);
    expect(await ctx.stored('assets', { id: map.id })).toMatchObject([{ campaign_id: campaign.id, visibility: 'gm', storage_path: map.path }]);
    const vote = await ctx.build.vote(wren, { secondsLeft: -60, ballots: { playerA: 'yay' } });
    expect(await ctx.stored('scene_votes', { id: vote.id })).toMatchObject([{ campaign_id: campaign.id, called_by: wren.ownerId, state: 'open', result: null }]);
    expect(await ctx.stored('scene_ballots', { vote_id: vote.id })).toMatchObject([{ player_user_id: wren.ownerId, choice: 'yay' }]);
  });

  // Purpose: the shared invented pack is one the app reads, with its secret condition, plain condition, unidentified item and magic category.
  it('reads the invented pack as the app reads a pack file', () => {
    expect(() => inventedPack()).not.toThrow();
    expect(INVENTED_PACK.conditions.map((c) => c.id)).toEqual(['heron-fever', 'soaked']);
  });
});
