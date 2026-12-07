// The log-Undo check's text part, in `npm run check` (retro of the player-pack loop, #651, finding 2). Purpose, as a
// sentence: every logged command is undone from the log in some database test, or waits on the list in
// scripts/log-undo-waiting.mjs, and no entry there is stale. The database run of the same check
// (supabase/tests/m3-health.test.ts) reads the logged commands from public.logged_commands; this one reads them from
// the app's registry and the lines the database writes itself, so a stale entry is caught at commit time, not only by
// the database tests on CI (town.askFor was red there on #670 and #651).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../src/app/commandRegistry.ts';
import { commandIdentifiers, uncoveredCommands, waitingListProblems } from './log-undo-coverage.mjs';
import { NO_LOG_UNDO_TEST_YET, WRITTEN_BY_THE_DATABASE } from './log-undo-waiting.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The files under `dir` (repo-relative) whose path matches `keep`, with their text. */
function filesUnder(dir, keep) {
  return readdirSync(`${root}${dir}`, { recursive: true })
    .map((name) => `${dir}/${String(name).split('\\').join('/')}`)
    .filter((path) => keep(path))
    .map((path) => ({ path, text: readFileSync(`${root}${path}`, 'utf8') }));
}

describe('the log-Undo waiting list', () => {
  it('every logged command is undone from the log in some database test, or waits on the list; no entry is stale', () => {
    const registry = createAppRegistry();
    const logged = registry.names().filter((name) => registry.logLevel(name) !== 'none');
    const sources = filesUnder('src', (path) => /\.(ts|tsx)$/.test(path) && !/\.test\.(ts|tsx)$/.test(path));
    const dbTests = filesUnder('supabase/tests', (path) => path.endsWith('.ts') && !path.endsWith('/m3-health.test.ts'));
    const uncovered = uncoveredCommands({
      names: [...new Set([...logged, ...WRITTEN_BY_THE_DATABASE])],
      identifiers: commandIdentifiers(sources),
      testFiles: dbTests,
    });
    expect(waitingListProblems(uncovered, NO_LOG_UNDO_TEST_YET)).toEqual([]);
  });
});
