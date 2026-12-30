// What players read when a campaign's place is kept under an old id of its pack entry, and that id is in doubt, on the
// stand-in (#2077; hard rule 5). The cases, and what each one proves, are in scenarios/placeInDoubt.ts; the same ones run
// on the real database in supabase/tests/fix-2077-place-in-doubt.test.ts. Every name is invented.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';
import { placeInDoubt } from './fakeDb/bookRowShows.ts';
import type { Who } from './permissionCases.ts';
import { cases } from './scenarios/placeInDoubt.ts';
import { scenarioContext, type ScenarioContext } from './scenarios/scenario.ts';
import { sceneBuilder, standInWriter, type Row } from './scenarios/sceneBuilder.ts';

function standIn(): ScenarioContext {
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
  return scenarioContext({ side: 'stand-in', userId, signIn, stored, build: sceneBuilder(standInWriter(world), userId) });
}

describe('a place kept under an old id that is in doubt, on the stand-in (#2077)', () => {
  it.each(cases)('%s', (_says, run) => run(standIn()));

  // Purpose: an old id is in doubt only where another place claims it, not where its one place was itself taken out of the pack.
  it('an old id whose one place the pack took out is not in doubt', () => {
    const entry = (id: string, removed: boolean, replaces: string[] = []): Row => ({ id: `row-${id}`, pack_id: 'fen', kind: 'location', pack_entry_id: id, data: { replaces }, removed });
    const doubt = (...library_entries: Row[]) => placeInDoubt({ library_entries, library_entry_secrets: [] }, 'fen', 'old-gate');
    expect(doubt(entry('gate', true, ['old-gate']))).toBe(false);
    expect(doubt(entry('old-gate', true), entry('gate', false, ['old-gate']))).toBe(true);
    expect(doubt(entry('old-gate', false), entry('gate', false, ['old-gate']))).toBe(false);
  });
});
