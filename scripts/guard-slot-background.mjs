// Claude Code hook (.claude/settings.json, PreToolUse on Bash): blocks a commit or merge through the check slot that
// runs in the foreground (retro of Magic 9a, finding 2). `scripts/check-slot.sh git commit` and `git merge` run the
// full check in the commit hook, about 12 to 18 minutes; the Bash tool stops a foreground call at 10 minutes, inside the
// hook, and leaves a staged half-merge. The rule (`.claude/agents/driver.md`: background, `timeout` 7200000) was in a
// long file and was not followed; this guard holds it. It lets through:
//   - the same call with `run_in_background: true`;
//   - a command whose slot run is sent to the shell's background (a single trailing `&`, as with `nohup … &`);
//   - every other use of the slot (`check-slot.sh npm run check` is the caller's own choice).
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { resolve } from 'node:path';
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

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let input = {};
  try {
    // Read stdin as a stream: a plain synchronous read can fail on Windows pipes.
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    const BOM = String.fromCharCode(0xfeff);
    input = JSON.parse(text.replace(BOM, '').trim() || '{}');
  } catch {
    process.exit(0); // Not a tool call we understand: let it through.
  }
  const message = decide(input);
  if (message) {
    console.error(message);
    process.exit(2);
  }
  process.exit(0);
}
