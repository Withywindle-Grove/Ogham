// Tests for the Claude Code hook that stops a foreground commit or merge through the check slot
// (scripts/guard-slot-background.mjs; retro of Magic 9a, finding 2). Purposes, in plain words:
//   1. A commit or merge through check-slot.sh in a foreground Bash call is blocked, also after `cd … &&` or with
//      `2>&1 | tail` after it (the `&` of a redirect does not count as the background).
//   2. The same call with run_in_background, or sent to the shell's background with a trailing `&`, goes through.
//   3. Other uses of the slot, a plain git commit, and calls that are not Bash commands go through.
//   4. A command that only mentions the words (a heredoc's body, an echo, a quoted message) goes through.
//   5. The words at the start of a simple command are still blocked: after env words, `time`, inside `bash -c`, with a
//      heredoc as the commit's input, or on a later line.
//   6. The guard fails closed (review of PR 1396, finding 2): the words anywhere in a segment still block, as on
//      `main`: in a loop, an `if`, `$(…)`, backquotes, after `timeout`, `env -u`, `time -p`, `bash -x`, `/bin/bash`,
//      inside `eval "…"`, after a comment with an apostrophe, after a here-string or `$((1<<3))`.
//   7. Each rule that lets a call through has a twin the next rule blocks: a reader first word against any other
//      first word; a quoted string with a space against one a shell or `eval` runs, and one with no space; a comment
//      against the line after it; a heredoc body against a here-string; a closed quote against one left open.
import { describe, expect, it } from 'vitest';
import { decide, MESSAGE, slotForeground } from './guard-slot-background.mjs';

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

  // Purpose 6: each form the review named, in the foreground, is blocked.
  it.each([
    'for b in a b; do scripts/check-slot.sh git merge --no-ff "$b"; done',
    'if scripts/check-slot.sh git commit -m x; then echo ok; fi',
    'out=$(scripts/check-slot.sh git commit -m x)',
    'out=`scripts/check-slot.sh git commit -m x`',
    'timeout 7200 scripts/check-slot.sh git merge --no-ff fx-1',
    'env -u GIT_DIR scripts/check-slot.sh git commit -m x',
    'time -p scripts/check-slot.sh git commit -m x',
    'bash -x scripts/check-slot.sh git commit -m x',
    '/bin/bash scripts/check-slot.sh git merge --no-ff fx-1',
    'eval "scripts/check-slot.sh git commit -m x"',
    "# don't forget\nscripts/check-slot.sh git commit -m 'the message'",
    'cat <<< "a line"\nscripts/check-slot.sh git commit -m x',
    'echo $((1<<3))\nscripts/check-slot.sh git commit -m x',
  ])('blocks %s in the foreground', (command) => {
    expect(run(command)).toBe(MESSAGE);
  });

  // Purpose 7: a reader first word lets the words through; any other first word does not.
  it.each([
    ['echo scripts/check-slot.sh git commit -m x', null],
    ['printf "%s\\n" scripts/check-slot.sh git merge x', null],
    ['rg check-slot.sh git commit', null],
    ['ls scripts/check-slot.sh git commit -m x', MESSAGE],
  ])('reads %s by its first word', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 7: a quoted string with a space is text; a shell or eval runs it; one with no space stays as words.
  it.each([
    ['git commit -m "run scripts/check-slot.sh git commit later"', null],
    ['sh -c "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['timeout 60 bash -lc "cd x && scripts/check-slot.sh git merge --no-ff y"', MESSAGE],
    ['"scripts/check-slot.sh" git commit -m x', MESSAGE],
  ])('reads the quoted string in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 7: a comment is text, the next line is not; a heredoc's body is text, a here-string starts none.
  it.each([
    ['ls # then scripts/check-slot.sh git commit -m x', null],
    ['ls # then\nscripts/check-slot.sh git commit -m x', MESSAGE],
    ['cat <<EOF\nscripts/check-slot.sh git commit -m x\nEOF', null],
    ['cat <<< EOF\nscripts/check-slot.sh git commit -m x\nEOF', MESSAGE],
  ])('reads %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 7: a quote left open stays as words, so they still count (fail closed); a closed one is text.
  it.each([
    ['git log -m "scripts/check-slot.sh git commit x"', null],
    ['git log -m "scripts/check-slot.sh git commit x', MESSAGE],
  ])('reads the quote in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Past three shells deep the guard reads no further, and the words alone block (fail closed): a reader first word
  // that lets the string through at the top is not read there.
  it('blocks the words past three shells deep, even after a reader', () => {
    const command = 'bash -c "echo scripts/check-slot.sh git commit -m x"';
    expect(slotForeground(command, 0)).toBe(false);
    expect(slotForeground(command, 3)).toBe(true);
  });

  it('lets a call with no command through', () => {
    expect(decide({ tool_input: {} })).toBeNull();
    expect(decide(undefined)).toBeNull();
  });
});
