// Which test file runs which shared scenarios on the real database. There are four files because GitHub's database job
// splits its tests over its parts by file, and a file of too many scenarios takes most of a part's 30 minutes. The town's
// scenarios and the others each go to two files, every second one to each, so that both take about as long.
// The job gives a file to a part by the hash of its path: under these names the four fall in parts that have room.
import type { Scenario } from './scenario.ts';

/** A test file in supabase/tests/, by its name there: whose scenarios it runs, and which half of them. */
export const DATABASE_FILES = {
  'scenarios.test.ts': { town: false, half: 0 },
  'scenarios-half-two.test.ts': { town: false, half: 1 },
  'town-scenarios.test.ts': { town: true, half: 0 },
  'town-scenarios-half-two.test.ts': { town: true, half: 1 },
} as const;

export type DatabaseFile = keyof typeof DATABASE_FILES;

/** The scenarios one of the files runs, out of all of them. A town's scenario: its file's name starts with "town". */
export function scenariosOf(file: DatabaseFile, all: Array<[string, Scenario]>): Array<[string, Scenario]> {
  const { town, half } = DATABASE_FILES[file];
  return all.filter(([says]) => says.startsWith('town') === town).filter((_, i) => i % 2 === half);
}
