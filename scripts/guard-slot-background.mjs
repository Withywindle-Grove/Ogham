// Claude Code hook (.claude/settings.json, PreToolUse on Bash): blocks a commit or merge through the check slot that
// runs in the foreground (retro of Magic 9a, finding 2). `scripts/check-slot.sh git commit` and `git merge` run the
// full check in the commit hook, about 12 to 18 minutes; the Bash tool stops a foreground call at 10 minutes, inside the
// hook, and leaves a staged half-merge. The rule (`.claude/agents/driver.md`: background, `timeout` 7200000) was in a
// long file and was not followed; this guard holds it, in two steps:
// 1. The hook reads the command's text, and blocks a call that names the slot's commit or merge, unless it has
//    `run_in_background: true` or a single `&` after it. It lets every other use of the slot through
//    (`check-slot.sh npm run check` is the caller's own choice).
// 2. A text can hide the words (`S=scripts/check-slot.sh; $S git commit`, a script, `-m "R&D"`, `… & wait`), and no
//    reading finds them all. So the hook also notes each Bash call and whether it is a background one, and the slot
//    itself asks `caller` which call it runs in: in a noted foreground call it refuses, an `&` or not (#1397). A note and
//    the shell that runs are matched by the command's own words. With no match (an older hook, no /proc, a person's own
//    terminal) the slot goes ahead, and step 1 is the only guard.
//   node scripts/guard-slot-background.mjs           the hook: the tool call as JSON on stdin; exit 2 blocks it and
//                                                    shows the message on stderr
//   node scripts/guard-slot-background.mjs caller    the slot: its parents' command lines on stdin, one on a line; exit
//                                                    2 and the message on stdout when they are a noted foreground call
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MESSAGE =
  'Blocked: a commit or merge through scripts/check-slot.sh runs the full check (12 to 18 minutes), and a foreground ' +
  'Bash call stops at 10 minutes, inside the hook, with a half-done commit or merge (retro of Magic 9a, finding 2). ' +
  'Run the same command with run_in_background: true and timeout 7200000, then wait for its end line ' +
  '(.claude/agents/driver.md).';

/** Whether a command runs `check-slot.sh git commit` or `check-slot.sh git merge` in the foreground. */
export function slotForeground(command) {
  const pattern = /(?:^|[\s;&|(/])check-slot\.sh\s+git\s+(?:commit|merge)\b/;
  if (!pattern.test(command)) return false;
  // Split at `;`, `&&`, `||`, `|`, a lone `&` and new lines; a segment followed by a lone `&` runs in the background.
  // The `&` of a redirect (`2>&1`, `&>file`) is not a split.
  const parts = command.split(/(&&|\|\||;|\n|\||(?<![>&])&(?![&>]))/);
  for (let i = 0; i < parts.length; i += 2) {
    if (!pattern.test(` ${parts[i]}`)) continue;
    if (parts[i + 1] !== '&') return true;
  }
  return false;
}

/** The block message, or null to let the call through. */
export function decide(input) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return null;
  if (input.tool_input.run_in_background === true) return null;
  return slotForeground(command) ? MESSAGE : null;
}

/** A note is kept this long; a foreground call lasts 10 minutes at most. */
const KEEP_MS = 60 * 60 * 1000;
const notesFolder = () => join(homedir(), '.claude', 'ogham-bash-calls');

/** A command without the characters that quoting it for a shell adds or changes. */
const bare = (text) => text.replace(/[\s'"\\]/g, '');

/** Notes one Bash call for the slot, and drops the old notes. */
export function noteCall(input, { folder = notesFolder(), now = Date.now() } = {}) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return;
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    for (const name of readdirSync(folder)) if (now - Number(name.split('-')[0]) > KEEP_MS) rmSync(join(folder, name), { force: true });
    const note = { at: now, background: input.tool_input.run_in_background === true, command: bare(command) };
    writeFileSync(join(folder, `${now}-${randomUUID()}.json`), JSON.stringify(note), { mode: 0o600 });
  } catch {
    // No note: the slot can't tell, and goes ahead.
  }
}

/**
 * Whether the slot whose parents have these command lines runs in a noted foreground call. Claude Code runs a call as
 * `bash -c "… eval '<command>' < /dev/null …"`. Of the notes that fit, the longest command is the call's own; of equal
 * ones the newest is (a refused call is sent again in the background).
 */
export function inForeground(parents, folder = notesFolder()) {
  const lines = bare(parents);
  let names = [];
  try {
    names = readdirSync(folder);
  } catch {
    // No note was ever written.
  }
  const notes = names.flatMap((name) => {
    try {
      const note = JSON.parse(readFileSync(join(folder, name), 'utf8'));
      return lines.includes(`eval${note.command}<`) ? [note] : [];
    } catch {
      return []; // Half written, or dropped since.
    }
  });
  notes.sort((a, b) => b.command.length - a.command.length || b.at - a.at);
  return notes.length > 0 && !notes[0].background;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  // Read stdin as a stream: a plain synchronous read can fail on Windows pipes.
  let text = '';
  let input = {};
  try {
    for await (const chunk of process.stdin) text += chunk;
    if (process.argv[2] !== 'caller') input = JSON.parse(text.replace(String.fromCharCode(0xfeff), '').trim() || '{}');
  } catch {
    process.exit(0); // Not a tool call we understand: let it through.
  }
  if (process.argv[2] === 'caller') {
    if (!inForeground(text)) process.exit(0);
    console.log(MESSAGE);
    process.exit(2);
  }
  noteCall(input);
  const message = decide(input);
  if (message) {
    console.error(message);
    process.exit(2);
  }
  process.exit(0);
}
