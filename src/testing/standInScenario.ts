// The stand-in database behind a scenario's context, for a screen's test that opens on a scenario's world (#2266, #2268):
// the scenario's own helpers make the campaign, and `deviceOf` gives the screen a person's own signed-in database.
import { loadCurrentUser } from '../core/currentUser.ts';
import { createFakeDb } from './fakeDb.ts';
import type { Who } from './permissionCases.ts';
import { scenarioContext, type ScenarioContext } from './scenarios/scenario.ts';
import { sceneBuilder, standInWriter, type Row } from './scenarios/sceneBuilder.ts';

export function standInScenario() {
  const world = createFakeDb();
  const people: Who[] = ['gm', 'playerA', 'playerB', 'outsider', 'newcomer'];
  const ids = Object.fromEntries(people.map((who) => [who, world.addPerson(`${who}@reedmouth.test`)])) as Record<Who, string>;
  const userId = (who: Who) => ids[who];
  const signIn = (who: Who) => {
    world.signInAs(userId(who));
    return world.db;
  };
  const stored: ScenarioContext['stored'] = async (table, match) =>
    (world.tables as unknown as Record<string, Row[]>)[table]!.filter((row) => Object.entries(match).every(([column, value]) => row[column] === value)).map((row) => ({ ...row }));
  const ctx = scenarioContext({ side: 'stand-in', userId, signIn, stored, build: sceneBuilder(standInWriter(world), userId) });
  return {
    ctx,
    /** That read has no answer from now on; the function given back ends it. */
    noAnswer(read: string): () => void {
      const { db } = world;
      const real = db.rpc;
      const rpc = (name: string, args?: unknown) => (name === read ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : (real as (name: string, args?: unknown) => unknown).call(db, name, args));
      Object.assign(db, { rpc });
      return () => void Object.assign(db, { rpc: real });
    },
    /** A new version of each pack has no place to store coins. */
    dropStoredPlaces(): void {
      for (const { data } of world.tables.library_entries) delete (data as Row).downtime;
    },
    /** Signs that person in, the one the screen is drawn for. */
    async deviceOf(who: Who) {
      const db = signIn(who);
      return { db, user: (await loadCurrentUser(db))! };
    },
  };
}
