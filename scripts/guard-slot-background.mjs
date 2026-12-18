// Claude Code hook (.claude/settings.json, PreToolUse on Bash): blocks a commit or merge through the check slot that
// runs in the foreground (retro of Magic 9a, finding 2). `scripts/check-slot.sh git commit` and `git merge` run the
// full check in the commit hook, about 12 to 18 minutes; the Bash tool stops a foreground call at 10 minutes, inside the
// hook, and leaves a staged half-merge. The rule (`.claude/agents/driver.md`: background, `timeout` 7200000) was in a
// long file and was not followed; this guard holds it. It lets through:
//   - the same call with `run_in_background: true`;
//   - a command whose slot run is sent to the shell's background (a single trailing `&`, as with `nohup … &`);
//   - every other use of the slot (`check-slot.sh npm run check` is the caller's own choice);
//   - a command that only mentions the words: in a heredoc's body, in quotes, or after another command word (`echo`,
//     `grep`, `cat`); only a simple command that starts with them counts (retro of light, speed and charge, finding 4).
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MESSAGE =
  'Blocked: a commit or merge through scripts/check-slot.sh runs the full check (12 to 18 minutes), and a foreground ' +
  'Bash call stops at 10 minutes, inside the hook, with a half-done commit or merge (retro of Magic 9a, finding 2). ' +
  'Run the same command with run_in_background: true and timeout 7200000, then wait for its end line ' +
  '(.claude/agents/driver.md).';

/** Leading words that run the next word as the command (`nohup x`, `time x`, `env A=1 x`, `exec x`). */
const PREFIXES = new Set(['nohup', 'time', 'exec', 'command', 'env', 'sudo']);

/** The lines of a command with each heredoc's body left out (the lines after `<<WORD`, up to WORD alone). */
export function withoutHeredocs(command) {
  const out = [];
  const ends = [];
  for (const line of command.split('\n')) {
    if (ends.length) {
      if (line.replace(/^\t+/, '').trim() === ends[0]) ends.shift();
      continue;
    }
    out.push(line);
    for (const m of line.matchAll(/<<-?\s*(['"]?)([\w.-]+)\1/g)) ends.push(m[2]);
  }
  return out.join('\n');
}

/** The command with each quoted string swapped for a mark (`\u0000<n>\u0000`); returns { text, quoted }. */
function maskQuotes(command) {
  const quoted = [];
  const text = command.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, (q) => {
    quoted.push(q.slice(1, -1));
    return `\u0000${quoted.length - 1}\u0000`;
  });
  return { text, quoted };
}

/** Whether one simple command (its words) starts with `check-slot.sh git commit|merge`, past env and prefix words. */
function startsWithSlot(words, quoted, depth) {
  const unq = (w) => w.replace(/\u0000(\d+)\u0000/g, (_, n) => quoted[Number(n)]);
  let i = 0;
  while (i < words.length && (/^[A-Za-z_]\w*=/.test(words[i]) || PREFIXES.has(words[i]) || /^[({]$/.test(words[i]))) i++;
  if (words[i] === 'bash' || words[i] === 'sh') {
    if (words[i + 1] === '-c' && words[i + 2] !== undefined) return depth < 3 && slotForeground(unq(words[i + 2]), depth + 1);
    i++;
  }
  return /(^|\/)check-slot\.sh$/.test(unq(words[i] ?? '')) && words[i + 1] === 'git' && /^(commit|merge)$/.test(words[i + 2] ?? '');
}

/**
 * Whether a command runs `check-slot.sh git commit` or `check-slot.sh git merge` in the foreground. Only a simple
 * command that starts with those words counts (retro of light, speed and charge, finding 4: a heredoc or an echo that
 * only mentions them was blocked twice); a heredoc's body and quoted text are not commands.
 */
export function slotForeground(command, depth = 0) {
  const { text, quoted } = maskQuotes(withoutHeredocs(command));
  // Split at `;`, `&&`, `||`, `|`, a lone `&` and new lines; a segment followed by a lone `&` runs in the background.
  // The `&` of a redirect (`2>&1`, `&>file`) is not a split.
  const parts = text.split(/(&&|\|\||;|\n|\||(?<![>&])&(?![&>]))/);
  for (let i = 0; i < parts.length; i += 2) {
    const words = parts[i].trim().replace(/^[({]\s*/, '').split(/\s+/).filter(Boolean);
    if (!startsWithSlot(words, quoted, depth)) continue;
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
