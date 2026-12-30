// The shared scenarios' own worlds (src/testing/scenarios/) for a screen's test: the same towns and characters, on a
// stand-in that the test draws the app from. The scenario runner keeps its own (standIn.test.ts).
import type { CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';
import type { Who } from './permissionCases.ts';
import { scenarioContext, type ScenarioContext } from './scenarios/scenario.ts';
import { sceneBuilder, standInWriter, type Row } from './scenarios/sceneBuilder.ts';

export interface StandInWorld {
  world: FakeWorld;
  ctx: ScenarioContext;
  /** That person signs in on this device: what a screen needs to be drawn for them. */
  signIn: (who: Who) => Promise<{ db: Db; user: CurrentUser }>;
}

const PEOPLE: readonly Who[] = ['gm', 'playerA', 'playerB', 'outsider', 'newcomer'];

export function standInWorld(): StandInWorld {
  const world = createFakeDb();
  const ids = new Map(PEOPLE.map((who) => [who, world.addPerson(`${who}@reedmouth.test`)]));
  const userId = (who: Who) => ids.get(who)!;
  const as = (who: Who): Db => {
    world.signInAs(userId(who));
    return world.db;
  };
  const ctx = scenarioContext({
    side: 'stand-in',
    userId,
    signIn: as,
    stored: async (table, match) => {
      const rows = (world.tables as unknown as Record<string, Row[] | undefined>)[table] ?? [];
      return rows.filter((row) => Object.entries(match).every(([column, value]) => row[column] === value)).map((row) => ({ ...row }));
    },
    build: sceneBuilder(standInWriter(world), userId),
  });
  return {
    world,
    ctx,
    async signIn(who) {
      const db = as(who);
      return { db, user: (await loadCurrentUser(db))! };
    },
  };
}
