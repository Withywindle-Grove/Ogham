// The shared scenarios' four test files on the real database (databaseFiles.ts) lose no scenario and run none twice.
import { describe, expect, it } from 'vitest';
import { DATABASE_FILES, scenariosOf, type DatabaseFile } from './databaseFiles.ts';
import { collectScenarios, type ScenarioFile } from './scenario.ts';

const all = collectScenarios(import.meta.glob<ScenarioFile>('./*.scenario.ts', { eager: true }));
const names = Object.keys(DATABASE_FILES) as DatabaseFile[];
const tests = import.meta.glob<string>('../../../supabase/tests/*scenarios*.test.ts', { eager: true, query: '?raw', import: 'default' });

describe('the shared scenarios on the real database', () => {
  // Purpose: a scenario that no file runs would be green without a run, and one in two files costs its time twice.
  it('are each in one of the four files', () => {
    const run = names.flatMap((name) => scenariosOf(name, all));
    expect(run.length).toBe(all.length);
    expect(new Set(run.map(([, scenario]) => scenario)).size).toBe(all.length);
  });

  // Purpose: a file that is gone, renamed, or asks for another file's scenarios would leave its own ones without a run.
  it.each(names)('%s exists and runs its own', (name) => {
    expect(tests[`../../../supabase/tests/${name}`]).toContain(`runScenarios('${name}')`);
  });
});
