// Tests for the Claude Code hook that stops a foreground commit or merge through the check slot
// (scripts/guard-slot-background.mjs; retro of Magic 9a, finding 2). Purposes, in plain words:
//   1. A commit or merge through check-slot.sh in a foreground Bash call is blocked, also after `cd … &&` or with
//      `2>&1 | tail` after it (the `&` of a redirect does not count as the background).
//   2. The same call with run_in_background, or sent to the shell's background with a trailing `&`, goes through.
//   3. Other uses of the slot, a plain git commit, and calls that are not Bash commands go through.
//   4. A command that only mentions the words, as text after a text carrier (a heredoc's body after `cat`, a quoted
//      string after `echo`, `grep` or `git`), goes through.
//   5. The words as a command still block: after env words, `time`, inside `bash -c`, with a heredoc as the commit's
//      input, or on a later line.
//   6. The guard fails closed (review of PR 1396, finding 2 of the first review): in a loop, an `if`, `$(…)`,
//      backquotes, after `timeout`, `env -u`, `time -p`, `bash -x`, `/bin/bash`, inside `eval "…"`, after a comment
//      with an apostrophe, after a here-string or `$((1<<3))`.
//   7. A command inside text is a command (review of PR 1396 round 2, finding 1): `$(…)`, backquotes and `<(…)` in a
//      quoted string or an unquoted heredoc body block; so does the commit form `-m "$(cat <<'EOF' … EOF)"` whose
//      message holds a `"` and then a lone `&`, since the heredoc is skipped to its end word.
//   8. Text a shell runs is a command (finding 2): a heredoc or a `-c` string after a first word that is not a carrier,
//      text piped into a shell, `(( … << n ))`, `$((slot …) 2>&1)`, and `$'…\'…'` before a quoted message.
//   9. A quoted `&`, `;` or `|` is not a cut (finding 3): `-m "R&D"` in the foreground blocks; `|&` and `<&` are no
//      background either.
//  10. Each rule that lets a call through has a twin the next rule blocks: the background against the foreground; a
//      text region against a command region; a carrier first word against any other; a carrier with no shell later in
//      the pipe against one with a shell; a comment against the line after it; a closed quote against an open one;
//      a heredoc against a here-string and against arithmetic; and the backquote in the words' start against none.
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
    'cat > /tmp/brief.md <<EOF\nscripts/check-slot.sh git merge --no-ff fx-1\nEOF',
    "cat > /tmp/brief.md <<'EOF'\nold = 'scripts/check-slot.sh git commit -m x'\nEOF\necho done",
    'echo "then run scripts/check-slot.sh git commit -m x"',
    "echo 'scripts/check-slot.sh git merge --no-ff x'; ls",
    'git commit -m "docs: say scripts/check-slot.sh git commit runs in the background"',
    'gh api repos/o/r/issues/1/comments -f body="run scripts/check-slot.sh git merge --no-ff x"',
    '( echo "scripts/check-slot.sh git commit -m x" )',
  ])('lets %s through: it only mentions the words', (command) => {
    expect(run(command)).toBeNull();
  });

  // Purpose 5: the words as a command still count, past env words, a prefix, or bash -c.
  it.each([
    'OGHAM_CHECK_SLOTS=1 scripts/check-slot.sh git commit -m x',
    'time scripts/check-slot.sh git merge --no-ff fx-1',
    'bash -c "scripts/check-slot.sh git commit -m x"',
    "scripts/check-slot.sh git commit -F - <<'EOF'\nthe message\nEOF",
    'echo start\nscripts/check-slot.sh git commit -m x',
  ])('still blocks %s in the foreground', (command) => {
    expect(run(command)).toBe(MESSAGE);
  });

  // Purpose 6: each form the first review named, in the foreground, is blocked.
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

  // Purpose 7: a command inside text blocks; the same text with no command in it goes through.
  it.each([
    ['out="$(scripts/check-slot.sh git merge --no-ff fx-1)"', MESSAGE],
    ['echo "scripts/check-slot.sh git merge --no-ff fx-1"', null],
    ['echo "$(scripts/check-slot.sh git commit -m x | tail -3)"', MESSAGE],
    ['echo "scripts/check-slot.sh git commit -m x | tail -3"', null],
    ['echo $(scripts/check-slot.sh git commit -m x)', MESSAGE],
    ['echo "(scripts/check-slot.sh git commit -m x)"', null],
    ['echo "`scripts/check-slot.sh git commit -m x`"', MESSAGE],
    ['cat <(scripts/check-slot.sh git commit -m x)', MESSAGE],
    ['cat "scripts/check-slot.sh git commit -m x"', null],
    ["printf '%s\\n' \"$(scripts/check-slot.sh git commit -m x)\"", MESSAGE],
    ["printf '%s\\n' \"scripts/check-slot.sh git commit -m x\"", null],
    ['cat <<EOF\n$(scripts/check-slot.sh git commit -m x)\nEOF', MESSAGE],
    ['cat <<EOF\nscripts/check-slot.sh git commit -m x\nEOF', null],
  ])('reads the text of %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 7: the usual commit form, its message holding a `"` and then a lone `&`, blocks in the foreground; the
  // same command sent to the background goes through, so the heredoc in the quoted message was read to its end word.
  it.each([
    ["scripts/check-slot.sh git commit -m \"$(cat <<'EOF'\nA 6\" board & a pin\nEOF\n)\"", MESSAGE],
    ["nohup scripts/check-slot.sh git commit -m \"$(cat <<'EOF'\nA 6\" board & a pin\nEOF\n)\" > /tmp/c.log 2>&1 &", null],
  ])('reads the commit message heredoc in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 8: text a shell runs blocks; the same text after a carrier, with no shell after it, goes through.
  it.each([
    ["bash <<'EOF'\nscripts/check-slot.sh git commit -m x\nEOF", MESSAGE],
    ['sh <<EOF\nscripts/check-slot.sh git commit -m x\nEOF', MESSAGE],
    ["bash -s <<'EOF'\nscripts/check-slot.sh git commit -m x\nEOF", MESSAGE],
    ["python3 - <<'EOF'\nimport os; os.system('scripts/check-slot.sh git commit -m x')\nEOF", MESSAGE],
    ["cat <<'EOF'\nscripts/check-slot.sh git commit -m x\nEOF", null],
    ['echo "scripts/check-slot.sh git commit -m x" | bash', MESSAGE],
    ['echo "scripts/check-slot.sh git commit -m x" | sudo sh', MESSAGE],
    ['echo "scripts/check-slot.sh git commit -m x" | xargs -I{} sh -c {}', MESSAGE],
    ['echo "scripts/check-slot.sh git commit -m x" | tail -1', null],
    ['python3 -c "import os; os.system(\'scripts/check-slot.sh git commit -m x\')"', MESSAGE],
    ['flock /tmp/l -c "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['su -c "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['ksh -c "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['script -qc "scripts/check-slot.sh git commit -m x" /dev/null', MESSAGE],
    ['watch "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['npx -c "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['grep -n "scripts/check-slot.sh git commit -m x" notes.md', null],
  ])('reads who runs the text in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 8: a `<<` in arithmetic is a shift, not a heredoc, so the line after is a command (with `n` later, a
  // heredoc would have hidden it); a real heredoc to `n` hides it.
  it.each([
    ['(( x = 1 << n ))\nscripts/check-slot.sh git commit -m x\nn', MESSAGE],
    ['(( x = 1 << n ))\necho "scripts/check-slot.sh git commit -m x"\nn', null],
    ['echo $((1<<n))\nscripts/check-slot.sh git commit -m x\nn', MESSAGE],
    ['cat << n\nscripts/check-slot.sh git commit -m x\nn', null],
    ['out=$((scripts/check-slot.sh git commit -m x) 2>&1)', MESSAGE],
    ['out=$(( 1 + 2 )); echo "scripts/check-slot.sh git commit -m x"', null],
  ])('reads arithmetic in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 8: `$'…'` takes `\'` as a quote inside it, so the quoted message after it does not hide the words.
  it.each([
    ["echo $'it\\'s'; scripts/check-slot.sh git commit -m 'the message'", MESSAGE],
    ["echo $'it\\'s scripts/check-slot.sh git commit -m x'", null],
  ])('reads %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 9: a quoted `&` is not the background; `|&` and `<&` are no background either.
  it.each([
    ['scripts/check-slot.sh git commit -m "R&D"', MESSAGE],
    ['scripts/check-slot.sh git commit -m "a; b | c"', MESSAGE],
    ['nohup scripts/check-slot.sh git commit -m "R&D" > /tmp/c.log 2>&1 &', null],
    ['scripts/check-slot.sh git commit -m x |& tail -5', MESSAGE],
    ['scripts/check-slot.sh git commit -m x 0<&3', MESSAGE],
  ])('reads the ampersand in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 10: a carrier first word lets quoted words through; any other first word, or the words unquoted, block.
  it.each([
    ['echo "scripts/check-slot.sh git commit -m x"', null],
    ['ls "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['echo scripts/check-slot.sh git commit -m x', MESSAGE],
    ['rg "check-slot.sh git commit"', null],
    ['rg check-slot.sh git commit', MESSAGE],
    ['"scripts/check-slot.sh" git commit -m x', MESSAGE],
  ])('reads %s by its first word and its quotes', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 10: a quoted string a shell runs is a command, whatever it starts with.
  it.each([
    ['git commit -m "run scripts/check-slot.sh git commit later"', null],
    ['sh -c "scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['bash -c "echo scripts/check-slot.sh git commit -m x"', MESSAGE],
    ['timeout 60 bash -lc "cd x && scripts/check-slot.sh git merge --no-ff y"', MESSAGE],
  ])('reads the quoted string in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 10: a comment is text, the next line is not; a heredoc's body is text, a here-string starts none.
  it.each([
    ['ls # then scripts/check-slot.sh git commit -m x', null],
    ['ls # then\nscripts/check-slot.sh git commit -m x', MESSAGE],
    ['cat <<EOF\nscripts/check-slot.sh git commit -m x\nEOF', null],
    ['cat <<< EOF\nscripts/check-slot.sh git commit -m x\nEOF', MESSAGE],
  ])('reads %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 10: a quote or heredoc left open is a command (fail closed); a closed one is text.
  it.each([
    ['git log -m "scripts/check-slot.sh git commit x"', null],
    ['git log -m "scripts/check-slot.sh git commit x', MESSAGE],
    ['cat <<EOF\nscripts/check-slot.sh git commit -m x', MESSAGE],
  ])('reads the quote in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  // Purpose 10: the backquote in the words' start decides: `check-slot.sh` on the PATH, right after a backquote,
  // blocks; right after a letter it is another word.
  it.each([
    ['echo "`check-slot.sh git commit -m x`"', MESSAGE],
    ['echo "x$(date)check-slot.sh git commit -m x"', null],
  ])('reads the start of the words in %s', (command, expected) => {
    expect(run(command)).toBe(expected);
  });

  it('lets a call with no command through', () => {
    expect(decide({ tool_input: {} })).toBeNull();
    expect(decide(undefined)).toBeNull();
  });
});
