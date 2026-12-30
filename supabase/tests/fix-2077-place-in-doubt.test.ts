// What players read when a campaign's place is kept under an old id of its pack entry, and that id is in doubt, on the real
// database (#2077; hard rule 5). The cases, and what each one proves, are in src/testing/scenarios/placeInDoubt.ts; the
// same ones run on the stand-in in src/testing/placeInDoubt.test.ts. A local stack only; every name is invented.
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { cases } from '../../src/testing/scenarios/placeInDoubt.ts';
import { scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { sceneBuilder, type Row } from '../../src/testing/scenarios/sceneBuilder.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let ctx: ScenarioContext;

beforeAll(async () => {
  world = await buildWorld();
  const person = (who: Who) => ({ gm: world.gm, playerA: world.playerA, playerB: world.playerB, outsider: world.outsider, newcomer: world.newcomer })[who];
  const userId = (who: Who) => person(who).id;
  const build = sceneBuilder(
    {
      insert: async (table, rows) => must(await world.admin.from(table).insert(rows).select()) as Row[],
      storeFile: async (path, bytes) => void must(await world.admin.storage.from(BUCKET).upload(path, bytes)),
    },
    userId,
  );
  const stored: ScenarioContext['stored'] = async (table, match) => must(await world.admin.from(table).select('*').match(match)) as Row[];
  ctx = scenarioContext({ side: 'database', userId, signIn: (who) => person(who).db as unknown as Db, stored, build });
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a place kept under an old id that is in doubt (#2077)', () => {
  it.each(cases)('%s', (_says, run) => run(ctx));
});
