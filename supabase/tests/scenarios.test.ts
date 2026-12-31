// The shared scenarios on the real database (spec docs/specs/shared-scenarios.md, SC-R; ap6-9): every
// src/testing/scenarios/*.scenario.ts, the same ones src/testing/scenarios/standIn.test.ts runs on the stand-in. One test
// world for the file (its GM, Player A, Player B, outsider and newcomer, each with their own signed-in client); each
// scenario makes its own campaign through the builder, whose rows the secret key writes (so the default rows are proved
// a shape the database takes). A scenario red here and green on the stand-in means the stand-in copies a rule the real
// database does not have. TEST project or a local stack only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { collectScenarios, scenarioContext, type ScenarioContext, type ScenarioFile } from '../../src/testing/scenarios/scenario.ts';
import { sceneBuilder, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

const scenarios = collectScenarios(import.meta.glob<ScenarioFile>('../../src/testing/scenarios/*.scenario.ts', { eager: true }));

let world: World;
let ctx: ScenarioContext;

const person = (who: Who) => ({ gm: world.gm, playerA: world.playerA, playerB: world.playerB, outsider: world.outsider, newcomer: world.newcomer })[who];

/** The real writer: the secret key inserts the rows (past the access rules) and reads back the made rows. */
const realWriter = (): SceneWriter => ({
  async insert(table, rows) {
    return must(await world.admin.from(table).insert(rows).select()) as Row[];
  },
  async storeFile(path, bytes) {
    must(await world.admin.storage.from(BUCKET).upload(path, bytes));
  },
});

beforeAll(async () => {
  world = await buildWorld();
  const userId = (who: Who) => person(who).id;
  ctx = scenarioContext({
    side: 'database',
    userId,
    signIn: (who) => person(who).db as unknown as Db,
    async stored(table, match) {
      const rows = must(await world.admin.from(table).select('*').match(match)) as Row[];
      // A read stops at 1,000 rows without a word, so a scenario's own rows can be missing from it (#2552).
      if (rows.length >= 1000) throw new Error(`stored('${table}') came back full: match on the scenario's own campaign or pack`);
      return rows;
    },
    build: sceneBuilder(realWriter(), userId),
  });
}, 120_000);

// Every campaign the builder made was made by the world's GM, so the world's tear-down removes it and its files.
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the shared scenarios, on the real database', () => {
  it('finds the scenario files', () => {
    expect(scenarios.length).toBeGreaterThan(0);
  });

  it.each(scenarios)('%s', async (_says, scenario) => {
    await scenario.run(ctx);
  });
});

describe("the scenarios' builder, on the real database", () => {
  // Purpose: the builder's eight kinds each make a row the database takes, with the scenario's values over the defaults;
  // two visits share the campaign's one expedition.
  it('makes a campaign with its GM and two players, and a character, an item, a place, its visits, a status, a file and a vote in it', async () => {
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
    const kept = await ctx.stored('group_places', { place_id: gallery.id });
    expect(kept.map((v) => [v.id, v.expedition_id, v.group_number]).sort()).toEqual(visits.map((v) => [v.id, expedition!.id, 1]).sort());
    expect(await ctx.stored('character_statuses', { id: muddy.id })).toMatchObject([{ actor_id: wren.id, name: muddy.name, secret: false }]);
    expect(await ctx.stored('assets', { id: map.id })).toMatchObject([{ campaign_id: campaign.id, visibility: 'gm', storage_path: map.path }]);
    const vote = await ctx.build.vote(wren, { secondsLeft: -60, ballots: { playerA: 'yay' } });
    expect(await ctx.stored('scene_votes', { id: vote.id })).toMatchObject([{ campaign_id: campaign.id, called_by: wren.ownerId, state: 'open', result: null }]);
    expect(await ctx.stored('scene_ballots', { vote_id: vote.id })).toMatchObject([{ player_user_id: wren.ownerId, choice: 'yay' }]);
  });
});
