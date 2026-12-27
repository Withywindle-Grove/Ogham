// Tests for scripts/guard-stop-slot.mjs (#2294). Purposes, as sentences:
// - A run of this session in the check slot keeps the turn going, found by the session's id or by its worktree; no run,
//   or another session's run in another worktree, does not. In a cloud thread every run on the machine is the thread's.
// - One run keeps a session's turn going MAX_BLOCKS times, then no more; a later run with the same process number, or
//   another session, starts anew, and a count that can't be written lets the turn end.
// - Only a shell that runs check-slot.sh is a run: a command that names it, or an editor that opens it, is not.
// - From end to end (Linux): a real slot run blocks with exit 2 and its message, a run that has gone does not, and input
//   it can't read lets the turn end; in a cloud thread a run blocks whose id is another and whose folder is no checkout.
// - Both settings files start the hook on Stop.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { decide, isSlotRun, MAX_BLOCKS, ownRuns, slotRuns } from './guard-stop-slot.mjs';

const SCRIPT = resolve('scripts/guard-stop-slot.mjs');
let folder;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'stop-slot-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const run = { pid: '41', started: '900', session: 'marsh', cwd: '/marsh/moss' };
const worktree = (cwd) => cwd.split('/').slice(0, 2).join('/');

describe('whose run it is', () => {
  it("takes a run with this session's id, or in its worktree, and no other", () => {
    expect(ownRuns([run], { session: 'marsh', cwd: '/tower' }, worktree)).toEqual([run]);
    expect(ownRuns([run], { session: 'other', cwd: '/marsh/deep' }, worktree)).toEqual([run]);
    expect(ownRuns([run], { session: 'other', cwd: '/tower' }, worktree)).toEqual([]);
    expect(ownRuns([{ ...run, session: null }], { cwd: '/tower' }, worktree)).toEqual([]);
    expect(ownRuns([run], { session: 'other', cwd: '/tower' }, () => null)).toEqual([]);
  });

  it('takes every run in a cloud thread', () => {
    expect(ownRuns([run], { session: 'other', cwd: '/tower', cloud: true }, () => null)).toEqual([run]);
  });

  it('reads only a shell that runs check-slot.sh as a run', () => {
    expect(isSlotRun(['/bin/bash', 'scripts/check-slot.sh', 'git', 'commit'])).toBe(true);
    expect(isSlotRun(['bash', '/marsh/scripts/check-slot.sh', 'npm', 'test'])).toBe(true);
    expect(isSlotRun(['/bin/bash', '-c', 'scripts/check-slot.sh git commit'])).toBe(false);
    expect(isSlotRun(['cat', 'scripts/check-slot.sh'])).toBe(false);
    expect(isSlotRun([''])).toBe(false);
  });
});

describe('the block and its limit', () => {
  const stop = (runs, { into = folder, session = 'marsh', cloud = false } = {}) =>
    decide({ session_id: session, cwd: '/tower' }, { runs, folder: into, worktree, cloud });

  it('blocks while a run is live, and not with none', () => {
    expect(stop([run])).toContain('while kill -0 41 ');
    expect(stop([])).toBeNull();
    expect(stop([{ ...run, session: 'other' }])).toBeNull();
  });

  it('lets the turn end after MAX_BLOCKS blocks for one run, and counts a new run or session anew', () => {
    for (let i = 0; i < MAX_BLOCKS; i++) expect(stop([run])).not.toBeNull();
    expect(stop([run])).toBeNull();
    expect(stop([{ ...run, started: '950' }])).not.toBeNull();
    expect(stop([run], { session: 'helper', cloud: true })).not.toBeNull();
  });

  it("lets the turn end when it can't count", () => {
    const file = join(folder, 'a-file');
    writeFileSync(file, 'x');
    expect(stop([run], { into: join(file, 'under') })).toBeNull();
  });
});

describe.skipIf(!existsSync('/proc/self/stat'))('the hook, from end to end', () => {
  const env = (more) => withoutGitVariables(process.env, { TMPDIR: folder, CLAUDE_CODE_REMOTE: '', ...more });
  const hook = (input, more) => spawnSync(process.execPath, [SCRIPT], { input, env: env(more), encoding: 'utf8' });

  it('blocks on a live run, and not once it has gone', async () => {
    mkdirSync(join(folder, 'scripts'));
    // A stand-in with the slot script's name: the hook knows a run by its process, not by what it does.
    writeFileSync(join(folder, 'scripts/check-slot.sh'), 'echo up\nread -r wait\n');
    const session = `lantern-${process.pid}`;
    const input = JSON.stringify({ session_id: session, cwd: folder });
    const slot = spawn('bash', ['scripts/check-slot.sh', 'git', 'commit'], { cwd: folder, env: env({ CLAUDE_CODE_SESSION_ID: session }) });
    const gone = new Promise((done) => slot.on('close', done));
    await new Promise((done) => slot.stdout.once('data', done));
    expect(slotRuns().find(({ pid }) => pid === String(slot.pid))).toMatchObject({ session, cwd: folder });
    const blocked = hook(input);
    expect(blocked.status).toBe(2);
    expect(blocked.stderr).toContain(`process ${slot.pid}`);
    const another = JSON.stringify({ session_id: 'another', cwd: folder });
    expect(hook(another).status).toBe(0);
    expect(hook(another, { CLAUDE_CODE_REMOTE: 'true' }).status).toBe(2);
    slot.stdin.end('\n');
    await gone;
    expect(hook(input)).toMatchObject({ status: 0, stderr: '' });
  });

  it("lets the turn end on input it can't read", () => {
    expect(hook('not JSON').status).toBe(0);
    expect(hook('').status).toBe(0);
  });
});

describe('where it is set', () => {
  it('starts on Stop in the project settings and in the cloud set-up script', () => {
    const settings = JSON.parse(readFileSync('.claude/settings.json', 'utf8'));
    expect(settings.hooks.Stop[0].hooks[0].command).toContain('scripts/guard-stop-slot.mjs');
    cpSync('.claude/cloud/setup.sh', join(folder, 'setup.sh'));
    const out = spawnSync('bash', ['setup.sh'], { cwd: folder, env: withoutGitVariables(process.env, { HOME: folder }), encoding: 'utf8' });
    expect(out.status).toBe(0);
    const cloud = JSON.parse(readFileSync(join(folder, '.claude/settings.json'), 'utf8'));
    expect(cloud.hooks.Stop[0].hooks[0].command).toContain('ogham-guard.sh guard-stop-slot.mjs');
  });
});
