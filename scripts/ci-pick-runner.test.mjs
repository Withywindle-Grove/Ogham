// Tests for scripts/ci-pick-runner.mjs and the pick jobs: every workflow run uses GitHub's machines. The PC's
// self-hosted runners were retired for good on 2026-12-02 (docs/09-decisions-log.md): the repository is public.
// Purposes, as sentences:
// - The pick names GitHub's machines and nothing else.
// - The pick gives the same answer whatever the old switches (CI_RUNNER, CI_LOCAL_SLOTS, DB_RUNNER) hold, because the
//   script reads no environment variable and calls no API.
// - Every workflow's pick job runs on GitHub's machines itself, reads no switch and needs only contents: read.
// - No workflow and not the pick script can name the PC: no self-hosted label, no switch variable, no heavy answer or
//   heavy queue, no target or overflow answer.
// - The pick step still fails when the script fails (pipefail), and its one-file checkout stays in its own folder.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GITHUB_LABELS, outputLines } from './ci-pick-runner.mjs';

const script = fileURLToPath(new URL('./ci-pick-runner.mjs', import.meta.url));
const WORKFLOWS = ['check', 'preview', 'review', 'changelog-draft'];
const OLD_SWITCHES = ['CI_RUNNER', 'CI_LOCAL_SLOTS', 'DB_RUNNER'];

describe("the pick names GitHub's machines", () => {
  it("prints GitHub's label list and nothing else", () => {
    expect(GITHUB_LABELS).toEqual(['ubuntu-latest']);
    expect(outputLines()).toEqual(['runs_on=["ubuntu-latest"]']);
  });

  it('gives the same answer whatever the old switches hold', () => {
    const settings = [
      {},
      { CI_RUNNER: '' },
      { CI_RUNNER: 'pc' },
      { CI_RUNNER: 'auto', CI_LOCAL_SLOTS: '3' },
      { CI_RUNNER: 'github' },
      { DB_RUNNER: 'self' },
    ];
    for (const extra of settings) {
      const env = { ...process.env };
      for (const name of OLD_SWITCHES) delete env[name];
      const out = execFileSync(process.execPath, [script], {
        env: { ...env, ...extra },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      expect(out.trim().split(/\r?\n/), JSON.stringify(extra)).toEqual(['runs_on=["ubuntu-latest"]']);
    }
  });
});

describe('the workflows read the pick', () => {
  const read = (name) =>
    readFileSync(fileURLToPath(new URL(`../.github/workflows/${name}.yml`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const pickJob = (name) => read(name).split('\n  pick:\n')[1].split(/\n {2}[a-z][\w-]*:\n/)[0];
  /** The text without its comment lines (# in YAML, // in the script), so history in a comment doesn't count. */
  const code = (text) =>
    text
      .split('\n')
      .filter((line) => !/^\s*(#|\/\/)/.test(line))
      .join('\n');

  it("runs pick itself on GitHub's machines, reading no switch and needing only contents: read", () => {
    for (const name of WORKFLOWS) {
      const job = pickJob(name);
      expect(job, name).toMatch(/^ {4}runs-on: ubuntu-latest$/m);
      expect(job, name).toContain('\n    permissions:\n      contents: read\n    outputs:\n      runs_on: ${{ steps.pick.outputs.runs_on }}\n    steps:\n');
      expect(job, name).not.toContain('env:');
    }
  });

  it('fails the pick step when the script fails (pipefail)', () => {
    for (const name of WORKFLOWS) {
      expect(pickJob(name), name).toContain(
        '      - id: pick\n        run: |\n          set -o pipefail\n          node .pick/scripts/ci-pick-runner.mjs | tee -a "$GITHUB_OUTPUT"\n',
      );
    }
  });

  // On the PC a reused folder kept a sparse setting and the next job's full checkout came out almost empty (19 Nov 2026).
  it("the pick job's one-file checkout lives in its own folder, so it never changes the main folder's checkout", () => {
    for (const name of WORKFLOWS) {
      expect(pickJob(name), name).toContain(
        '      - uses: actions/checkout@v7\n        with:\n          path: .pick\n          sparse-checkout: scripts/ci-pick-runner.mjs\n',
      );
    }
  });

  // Audit of 2026-12-02: with CI_RUNNER unset the workflows fell back to the PC's runners, and the repository is public.
  it('names the PC nowhere: no self-hosted label, no switch, no heavy answer or queue, no target or overflow', () => {
    const banned = ['self-hosted', ...OLD_SWITCHES, 'heavy', 'outputs.target', 'outputs.overflow'];
    const texts = [...WORKFLOWS.map((name) => [name, code(read(name))]), ['the script', code(readFileSync(script, 'utf8'))]];
    for (const [name, text] of texts) {
      for (const word of banned) expect(text, `${name}: ${word}`).not.toContain(word);
    }
    // The script reads nothing from its surroundings, so no variable can change its answer.
    expect(code(readFileSync(script, 'utf8'))).not.toContain('process.env');
  });
});
