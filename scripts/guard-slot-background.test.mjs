// Tests for the Claude Code hook that stops a foreground commit or merge through the check slot
// (scripts/guard-slot-background.mjs; retro of Magic 9a, finding 2). Purposes, in plain words:
//   1. A commit or merge through check-slot.sh in a foreground Bash call is blocked, also after `cd … &&` or with
//      `2>&1 | tail` after it (the `&` of a redirect does not count as the background).
//   2. The same call with run_in_background, or sent to the shell's background with a trailing `&`, goes through.
//   3. Other uses of the slot, a plain git commit, and calls that are not Bash commands go through.
import { describe, expect, it } from 'vitest';
import { decide, MESSAGE } from './guard-slot-background.mjs';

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
