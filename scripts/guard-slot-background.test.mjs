// Tests for the Claude Code hook that stops a foreground commit or merge through the check slot
// (scripts/guard-slot-background.mjs; retro of Magic 9a, finding 2). Purposes, in plain words:
//   1. A commit or merge through check-slot.sh in a foreground Bash call is blocked, also after `cd … &&` or with
//      `2>&1 | tail` after it (the `&` of a redirect does not count as the background).
//   2. The same call with run_in_background, or sent to the shell's background with a trailing `&`, goes through.
//   3. Other uses of the slot, a plain git commit, and calls that are not Bash commands go through.
//   4. A command that only mentions the words (a heredoc's body, an echo, a quoted message) goes through.
//   5. The words at the start of a simple command are still blocked: after env words, `time`, inside `bash -c`, with a
//      heredoc as the commit's input, or on a later line.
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

  // Purpose 4 (retro of light, speed and charge, finding 4: a heredoc that only held the words was blocked twice).
  it.each([
    "python3 - <<'EOF'\nold = 'scripts/check-slot.sh git commit -m x'\nEOF\necho done",
    'cat > /tmp/brief.md <<EOF\nscripts/check-slot.sh git merge --no-ff fx-1\nEOF',
    'echo "then run scripts/check-slot.sh git commit -m x"',
    "echo 'scripts/check-slot.sh git merge --no-ff x'; ls",
    'git commit -m "docs: say scripts/check-slot.sh git commit runs in the background"',
  ])('lets %s through: it only mentions the words', (command) => {
    expect(run(command)).toBeNull();
  });

  // Purpose 5: the words at the start of a simple command still count, past env words, a prefix, or bash -c.
  it.each([
    'OGHAM_CHECK_SLOTS=1 scripts/check-slot.sh git commit -m x',
    'time scripts/check-slot.sh git merge --no-ff fx-1',
    'bash -c "scripts/check-slot.sh git commit -m x"',
    "scripts/check-slot.sh git commit -F - <<'EOF'\nthe message\nEOF",
    'echo start\nscripts/check-slot.sh git commit -m x',
  ])('still blocks %s in the foreground', (command) => {
    expect(run(command)).toBe(MESSAGE);
  });

  it('lets a call with no command through', () => {
    expect(decide({ tool_input: {} })).toBeNull();
    expect(decide(undefined)).toBeNull();
  });
});
