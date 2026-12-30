// What the two files that run the shared scenarios on the real database have in common (scenarios.test.ts, and the town's in
// town-scenarios.test.ts): one test world a file (its GM, Player A, Player B, outsider and newcomer, each with their own
// signed-in client); each scenario makes its own campaign through the builder, whose rows the secret key writes (so the
// default rows are proved a shape the database takes). Two files, because the database job splits its tests by file, and one
// file of every scenario took nearly all of a part's 30 minutes. TEST project or a local stack only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { collectScenarios, scenarioContext, type ScenarioContext, type ScenarioFile } from '../../src/testing/scenarios/scenario.ts';
import { sceneBuilder, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

const all = collectScenarios(import.meta.glob<ScenarioFile>('../../src/testing/scenarios/*.scenario.ts', { eager: true }));
/** A town's scenario: its file's name starts with "town". Every other one is in scenarios.test.ts. */
const ofTown = ([says]: (typeof all)[number]) => says.startsWith('town');

/** Makes the file's world, and gives its context, and the world itself, to the tests that follow. */
export function databaseContext(): { ctx: () => ScenarioContext; world: () => World } {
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
  return { ctx: () => ctx, world: () => world };
}

/** Makes the file's world, runs its scenarios there, and gives its context to the tests that follow. */
export function runScenarios(which: 'town' | 'others'): () => ScenarioContext {
  const scenarios = all.filter((s) => ofTown(s) === (which === 'town'));
  const { ctx } = databaseContext();

  describe('the shared scenarios, on the real database', () => {
    it('finds the scenario files', () => {
      expect(scenarios.length).toBeGreaterThan(0);
    });

    it.each(scenarios)('%s', async (_says, scenario) => {
      await scenario.run(ctx());
    });
  });
  return ctx;
}
