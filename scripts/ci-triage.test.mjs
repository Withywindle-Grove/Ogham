// Tests for the CI triage's two helpers (.github/scripts/triage-collect.sh and triage-why.mjs) and how the triage
// job in .github/workflows/check.yml calls them. The collect script is bash with a stand-in gh: skipped on Windows
// (CI runs it on Linux); the reason helper is plain JavaScript and runs everywhere.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { TEXT_LIMIT, whyFailed, whyFailedFromFile } from '../.github/scripts/triage-why.mjs';

const collect = fileURLToPath(new URL('../.github/scripts/triage-collect.sh', import.meta.url));
const workflow = readFileSync(fileURLToPath(new URL('../.github/workflows/check.yml', import.meta.url)), 'utf8')
  // A Windows checkout has CRLF line endings; CI's has LF. Read both the same.
  .replace(/\r\n/g, '\n');
const triageJob = workflow.slice(workflow.indexOf('\n  triage:\n'), workflow.indexOf('\n  redraw:\n'));

let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

// A stand-in for gh: lists two failed jobs, and serves job 1's log as GitHub does (a timestamp and colour codes on
// each line, 500 lines). FAKE_GH=new refuses that log unless --allow-escape-sequences is passed, as gh 2.102 does;
// FAKE_GH=old knows no such flag and fails on it; FAKE_GH_FAIL_JOB names a job whose log can't be fetched.
const fakeGh = String.raw`#!/usr/bin/env bash
if [ "$1 $2" = "api --help" ]; then
  echo "Flags:"
  [ "$FAKE_GH" = new ] && echo "      --allow-escape-sequences   Print terminal escape sequences"
  exit 0
fi
flag=no
n=0
path=
for a in "$@"; do
  if [ "$a" = --allow-escape-sequences ]; then
    [ "$FAKE_GH" = old ] && { echo "unknown flag: --allow-escape-sequences" >&2; exit 1; }
    flag=yes
  else
    n=$((n + 1))
    [ "$n" = 2 ] && path=$a
  fi
done
case "$path" in
  */attempts/*/jobs) printf '1\tdatabase shard 1/3\n2\tcheck\n' ;;
  */jobs/*/logs)
    id=$(basename "$(dirname "$path")")
    [ "$id" = "$FAKE_GH_FAIL_JOB" ] && { echo "HTTP 404" >&2; exit 1; }
    [ "$FAKE_GH" = new ] && [ "$flag" = no ] && {
      echo "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway" >&2
      exit 1
    }
    for i in $(seq 1 500); do printf '2026-12-02T12:10:00.1234567Z \033[31mline %s of job %s\033[0m\n' "$i" "$id"; done ;;
  *) echo "unexpected: $*" >&2; exit 1 ;;
esac
`;

/** Runs the collect script with the stand-in gh first on PATH; returns its result and the two files it wrote. */
function runCollect(env) {
  root = mkdtempSync(join(tmpdir(), 'triage-collect-'));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), fakeGh);
  chmodSync(join(bin, 'gh'), 0o755);
  const out = join(root, 'triage');
  const result = spawnSync('bash', [collect, out], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      GITHUB_REPOSITORY: 'owner/repo',
      GITHUB_RUN_ID: '7',
      GITHUB_RUN_ATTEMPT: '1',
      FAKE_GH_FAIL_JOB: '',
      ...env,
    },
  });
  const read = (name) => readFileSync(join(out, name), 'utf8');
  return { result, log: read('failed.log'), jobs: read('jobs.tsv') };
}

describe.skipIf(process.platform === 'win32')('collecting the failed logs (triage-collect.sh)', () => {
  // With a gh that refuses coloured output unless told to (the cause of the empty triage/failed.log), the logs
  // still arrive: the last 400 lines of each job, colour codes and timestamps gone.
  it('passes --allow-escape-sequences to a gh that knows it, and keeps the last 400 clean lines', () => {
    const { result, log, jobs } = runCollect({ FAKE_GH: 'new' });
    expect(result.status, result.stderr).toBe(0);
    expect(jobs).toBe('1\tdatabase shard 1/3\n2\tcheck\n');
    expect(log).toContain('===== Job: database shard 1/3 =====\nline 101 of job 1\n');
    expect(log).toContain('line 500 of job 1\n===== Job: check =====\nline 101 of job 2\n');
    expect(log).not.toContain('line 100 of job');
    expect(log).not.toContain('\u001b');
    expect(log).not.toContain('2026-12-02T');
    expect(log.split('\n').filter((line) => line.startsWith('line ')).length).toBe(800);
  });

  // A gh older than the flag gets no flag, and its logs come through the same way.
  it('leaves the flag out for a gh that does not know it', () => {
    const { result, log } = runCollect({ FAKE_GH: 'old' });
    expect(result.status, result.stderr).toBe(0);
    expect(log).toContain('line 500 of job 2\n');
  });

  // A log that can't be fetched leaves a line saying so and a warning on the run's page, not an empty section,
  // and the other jobs' logs still arrive.
  it('says so when a job log cannot be fetched, and carries on', () => {
    const { result, log } = runCollect({ FAKE_GH: 'new', FAKE_GH_FAIL_JOB: '1' });
    expect(result.status, result.stderr).toBe(0);
    expect(log).toContain('===== Job: database shard 1/3 =====\n(No log could be fetched for this job.)\n===== Job: check =====');
    expect(log).toContain('line 500 of job 2\n');
    expect(result.stdout).toContain('::warning title=CI triage::No log could be fetched for the job "database shard 1/3".');
  });
});

describe('why the triage gave no answer (triage-why.mjs)', () => {
  // The 2 December failure: a result marked as an error after one turn, with no structured_output. The reason the
  // action hides (the API error on the assistant message, the result's text) is printed.
  it('names the API error, the result status and its text', () => {
    const lines = whyFailed([
      { type: 'system', subtype: 'init' },
      { type: 'assistant', error: 'billing_error', message: { content: [] } },
      { type: 'result', subtype: 'success', is_error: true, num_turns: 1, result: 'Credit balance is too low' },
    ]);
    expect(lines).toEqual([
      'API error: billing_error',
      'Result: subtype success, is_error true, turns 1',
      'Text: Credit balance is too low',
      'No structured_output in the result.',
    ]);
  });

  // The result's errors list and its HTTP status, when the result has them, are named too.
  it('names the errors list and the API status when present', () => {
    const lines = whyFailed([
      { type: 'result', subtype: 'error_max_turns', is_error: true, num_turns: 16, api_error_status: 429, errors: ['a', 'b'] },
    ]);
    expect(lines).toContain('Result: subtype error_max_turns, is_error true, api_error_status 429, turns 16');
    expect(lines).toContain('Errors: a; b');
  });

  // The repository is public: the result's text is cut short, never printed whole.
  it('cuts a long text short', () => {
    const [, text] = whyFailed([{ type: 'result', subtype: 'success', is_error: false, num_turns: 3, result: 'x'.repeat(5000) }]);
    expect(text).toBe(`Text: ${'x'.repeat(TEXT_LIMIT)}…`);
  });

  // A run that ended with no result, a file that is not a list, or no file at all each get a line, not a crash.
  it('says what is missing when there is no result or no file', () => {
    expect(whyFailed([{ type: 'system' }])).toEqual(['No result message: Claude stopped before it finished.']);
    expect(whyFailed({})).toEqual(['The execution file holds no list of messages.']);
    expect(whyFailedFromFile('')).toEqual(['No execution file at (none given).']);
  });
});

describe('the triage job (check.yml)', () => {
  // Purpose: the triage is switched off (Francis, 24 Dec 2026): no failed check starts a paid call.
  it('never runs', () => {
    expect(triageJob.replace(/\s+/g, ' ')).toContain(' if: >- false && failure() && ');
  });

  // The job collects the logs with the script the tests above cover, not a copy of it inline.
  it('collects the logs with triage-collect.sh', () => {
    expect(triageJob).toContain('run: bash .github/scripts/triage-collect.sh triage');
    expect(triageJob).not.toContain('actions/jobs/$id/logs');
  });

  // The reason is printed only when the Claude step failed, from the execution file the action names.
  it('prints the reason only when the Claude step failed', () => {
    expect(triageJob).toContain("if: failure() && steps.triage.outcome == 'failure'");
    expect(triageJob).toContain('EXECUTION_FILE: ${{ steps.triage.outputs.execution_file }}');
    expect(triageJob).toContain('run: node .github/scripts/triage-why.mjs "$EXECUTION_FILE"');
  });
});
