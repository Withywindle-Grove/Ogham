// The shared scenarios on the stand-in (spec docs/specs/shared-scenarios.md, SC-R): every `*.scenario.ts` in this folder,
// each on a fresh stand-in with the GM, Player A, Player B, an outsider and a newcomer. The same scenarios run on the
// real database in supabase/tests/scenarios.test.ts; a scenario green there and red here means the stand-in no longer
// copies the real rule (fix it in a part under src/testing/fakeDb/, SC-F).
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../fakeDb.ts';
import type { Who } from '../permissionCases.ts';
import { INVENTED_PACK, inventedPack } from './inventedPack.ts';
import { collectScenarios, leaksIn, leaksShown, scenarioContext, type ScenarioContext, type ScenarioFile } from './scenario.ts';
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

  it.each(scenarios)('%s', async (_says, scenario) => {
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

  // Purpose: a secret number is found wherever it stands as a number, and never in a random id or a time that happens to
  // hold its digits: that turned a green scenario red by chance (#1906).
  it('finds a secret number as a whole number only', () => {
    for (const read of ['{"ends_at":32417}', '{"was":[1,32417]}', '{"text":"until 32417."}', '{"text":"ends:\\n32417"}', '{"by":-32417}', 'eq.32417', '32417s']) expect(leaksIn(read, ['32417']), read).toEqual(['32417']);
    for (const read of ['"9f32417a-1b2c-4d3e-8f90-0a1b2c3d4e5f"', '"32417abc-1b2c-4d3e-8f90-0a1b2c3d4e5f"', '"0a1b2c3d-1b2c-4d3e-8f90-0a1b2c332417"', '"2026-12-23T13:05:59.32417+00:00"', '132417'])
      expect(leaksIn(read, ['32417']), read).toEqual([]);
  });

  // Purpose: a secret number with a decimal, such as a spot on a map, is found wherever it stands as a number, and never in
  // the seconds of a time that happens to hold its digits: that turned a green scenario red by chance (#2250).
  it('finds a secret decimal as a whole number only', () => {
    for (const read of ['{"x":52.5}', '{"y": 52.5,"x":1}', '["place:den",52.5]', '{"text":"at 52.5."}', '{"by":-52.5}', '{"at":"52.5"}']) expect(leaksIn(read, ['52.5']), read).toEqual(['52.5']);
    for (const read of ['"2026-12-30T19:24:52.5+00:00"', '"2026-12-30T19:24:52.518263+00:00"', '{"x":152.5}', '{"x":52.51}', '{"x":3.52.5}']) expect(leaksIn(read, ['52.5']), read).toEqual([]);
  });

  // Purpose: secret dice are found wherever they stand as dice, and never in a random id that happens to hold them: that
  // turned a green scenario red by chance (PR 2802). A word and an id are still found in the whole text, inside an id too.
  it('finds secret dice outside a random id only', () => {
    const id = '0a1bd873-1b2c-4d87-8f90-0a1b2cd8733f';
    for (const read of ['{"dice":"1d873"}', '{"dice":"d873"}', `{"id":"${id}","dice":"1d873"}`, `"${id}:1d873"`]) {
      expect(leaksIn(read, ['d873']), read).toEqual(['d873']);
      expect(leaksIn(read, ['1d873']), read).toEqual(read.includes('"d873"') ? [] : ['1d873']);
    }
    expect(leaksIn(`{"id":"${id}"}`, ['d873', '4d87', 'd8733'])).toEqual([]);
    expect(leaksIn(`{"id":"${id}"}`, [id, '4d87-8f90', 'bd873'])).toEqual([id, '4d87-8f90', 'bd873']);
  });

  // Purpose: a red check shows the text round what leaked, at the place where it leaked and not at an id before it.
  it('shows the text round a leak', () => {
    const read = `{"id":"0a1bd873-1b2c-4d87-8f90-0a1b2cd8733f","note":"${'-'.repeat(60)}","dice":"1d873","faces":873}`;
    expect(leaksShown(read, ['d873', 'd874'])).toEqual([`d873: …${'-'.repeat(49)}","dice":"1d873","faces":873}…`]);
    expect(leaksShown(read, ['d874'])).toEqual([]);
  });

  // Purpose: the shared invented pack is one the app reads, with its secret condition, plain condition, unidentified item and magic category.
  it('reads the invented pack as the app reads a pack file', () => {
    expect(() => inventedPack()).not.toThrow();
    expect(INVENTED_PACK.conditions.map((c) => c.id)).toEqual(['heron-fever', 'soaked']);
  });
});
