// Tests for the Claude Code hook that stops a foreground commit or merge through the check slot
// (scripts/guard-slot-background.mjs; retro of Magic 9a, finding 2). Purposes, in plain words:
//   1. A commit or merge through check-slot.sh in a foreground Bash call is blocked, also after `cd … &&` or with
//      `2>&1 | tail` after it (the `&` of a redirect does not count as the background).
//   2. The same call with run_in_background, or sent to the shell's background with a trailing `&`, goes through.
//   3. Other uses of the slot, a plain git commit, and calls that are not Bash commands go through.
//   4. The slot finds its own call among the noted ones: the longest command that its parents run, and the newest of
//      equal ones; an old note is dropped (#1397). The whole path, hook to slot: scripts/check-slot.test.mjs.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { decide, inForeground, MESSAGE, noteCall } from './guard-slot-background.mjs';

const run = (command, extra = {}) => decide({ tool_name: 'Bash', tool_input: { command, ...extra } });

describe('the foreground check slot guard', () => {
  // Purpose 1.
  it.each([
    'scripts/check-slot.sh git commit -m "fix the sheet"',
    './scripts/check-slot.sh git merge --no-ff fx-1',
    'bash scripts/check-slot.sh git commit -F msg.txt',
    'cd /home/user/Ogham && scripts/check-slot.sh git merge --no-ff --fixes-red fx-2',
    'scripts/check-slot.sh git commit -m x 2>&1 | tail -5',
    'scripts/check-slot.sh git commit -m x &> /tmp/out.log',
  ])('blocks %s in the foreground', (command) => {
    expect(run(command)).toBe(MESSAGE);
  });

  // Purpose 2.
  it.each([
    ['scripts/check-slot.sh git commit -m x', { run_in_background: true, timeout: 7200000 }],
    ['nohup scripts/check-slot.sh git commit -m x > /tmp/c.log 2>&1 &', {}],
    ['nohup scripts/check-slot.sh git merge --no-ff fx-1 & echo started', {}],
  ])('lets %s through in the background', (command, extra) => {
    expect(run(command, extra)).toBeNull();
  });

  // Purpose 3.
  it.each([
    'scripts/check-slot.sh npm run check',
    'git commit -m "docs: a line"',
    'git merge --no-ff fx-1',
    'grep -n "check-slot.sh git commit" .claude/agents/driver.md',
  ])('lets %s through', (command) => {
    expect(run(command)).toBeNull();
  });

  it('lets a call with no command through', () => {
    expect(decide({ tool_input: {} })).toBeNull();
    expect(decide(undefined)).toBeNull();
  });
});

// Purpose 4.
describe('the noted calls', () => {
  let folder;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'slot-calls-'));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const note = (command, background, now = Date.now()) => noteCall({ tool_input: { command, run_in_background: background } }, { folder, now });
  const shell = (command) => `bash check.sh git commit\n/bin/bash -c set -f && eval '${command}' < /dev/null && pwd -P\nclaude\n`;

  it('takes the longest command that fits, not a shorter one it holds', () => {
    note('$S git commit', false);
    note('S=x; $S git commit -m "a < b"', true);
    note('a < b', false);
    expect(inForeground(shell('S=x; $S git commit -m "a < b"'), folder)).toBe(false);
    expect(inForeground(shell('$S git commit'), folder)).toBe(true);
  });

  it('takes the newest of equal commands', () => {
    const now = Date.now();
    note('$S git commit', false, now - 2);
    expect(inForeground(shell('$S git commit'), folder)).toBe(true);
    note('$S git commit', true, now - 1);
    expect(inForeground(shell('$S git commit'), folder)).toBe(false);
  });

  it('goes ahead with no note that fits, and drops a note after an hour', () => {
    expect(inForeground(shell('$S git commit'), join(folder, 'none'))).toBe(false);
    note('ls', false, Date.now() - 61 * 60 * 1000);
    note('pwd', false);
    expect(inForeground(shell('$S git commit'), folder)).toBe(false);
    expect(readdirSync(folder)).toHaveLength(1);
  });
});
