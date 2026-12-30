// Tests for the command a builder and the driver type, `node scripts/github-check.mjs verdict` (#2104): that it reads the
// whole run, and what it ends with. `gh` is a stand-in on the PATH; the commit is this repository's own HEAD, only read.
// The rules it judges by are in scripts/github-check-verdict.test.mjs.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { DATABASE_JOBS, DATABASE_LEFT_OUT, FULL_CHECK_JOBS } from './github-check.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const SCRIPT = fileURLToPath(new URL('./github-check.mjs', import.meta.url));
const passed = (name) => ({ name, status: 'completed', conclusion: 'success' });
const checked = FULL_CHECK_JOBS.map(passed);
let bin;
afterEach(() => rmSync(bin, { recursive: true, force: true }));

/** The command's exit code and its line, when GitHub lists one run by hand on HEAD with these jobs. */
function verdict(jobs, status = 'completed') {
  const [cwd, env] = [dirname(SCRIPT), withoutGitVariables()];
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd, env, encoding: 'utf8' }).trim();
  const runs = { workflow_runs: [{ id: 1, head_sha: sha, event: 'workflow_dispatch', status, html_url: 'https://example.invalid/run/1' }] };
  bin = mkdtempSync(join(tmpdir(), 'github-check-'));
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node\nconsole.log(process.argv[3].includes('/jobs') ? ${JSON.stringify(JSON.stringify({ jobs }))} : ${JSON.stringify(JSON.stringify(runs))});\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  const run = spawnSync(process.execPath, [SCRIPT, 'verdict'], { cwd, env: { ...env, PATH: `${bin}${delimiter}${env.PATH}` }, encoding: 'utf8' });
  return { exit: run.status, line: run.stdout };
}

// The stand-in `gh` is a script with a first line that names its interpreter, which Windows does not run.
describe.skipIf(process.platform === 'win32')('the command `verdict`', () => {
  // Purpose: a merge goes by the exit code, so 0 may come only when the database tests passed too.
  it('ends with 0 once every job passed, and with 2 while a database shard still runs', () => {
    expect(verdict([...checked, ...DATABASE_JOBS.map(passed)])).toMatchObject({ exit: 0, line: expect.stringContaining(': green (') });
    const jobs = [...checked, ...DATABASE_JOBS.slice(0, -1).map(passed), { name: DATABASE_JOBS.at(-1), status: 'in_progress', conclusion: null }];
    expect(verdict(jobs, 'in_progress')).toMatchObject({ exit: 2, line: expect.stringContaining(`not finished: ${DATABASE_JOBS.at(-1)}`) });
  });

  // Purpose: a run of the check alone holds no database result: its exit code is its own, never 0.
  it('ends with 4 when the run left the database tests out', () => {
    expect(verdict([...checked, passed(DATABASE_LEFT_OUT)])).toMatchObject({ exit: 4, line: expect.stringContaining(': check only (') });
  });

  // Purpose: a red job of the database tests ends the wait with 1.
  it('ends with 1 when a database shard failed', () => {
    const jobs = [...checked, ...DATABASE_JOBS.slice(1).map(passed), { name: 'database', status: 'completed', conclusion: 'failure' }];
    expect(verdict(jobs)).toMatchObject({ exit: 1, line: expect.stringContaining('database: failure') });
  });
});
