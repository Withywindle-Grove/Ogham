// Claude Code hook (.claude/settings.json, PreToolUse on Bash): blocks a commit or merge through the check slot that
// runs in the foreground (retro of Magic 9a, finding 2). `scripts/check-slot.sh git commit` and `git merge` run the
// full check in the commit hook, about 12 to 18 minutes; the Bash tool stops a foreground call at 10 minutes, inside the
// hook, and leaves a staged half-merge. The rule (`.claude/agents/driver.md`: background, `timeout` 7200000) was in a
// long file and was not followed; this guard holds it. It lets through:
//   - the same call with `run_in_background: true`;
//   - a command whose slot run is sent to the shell's background (a single trailing `&`, as with `nohup … &`);
//   - every other use of the slot (`check-slot.sh npm run check` is the caller's own choice);
//   - a command that only mentions the words: in a comment, a heredoc's body, a quoted string with a space in it
//     (unless a shell or `eval` runs it), or a segment that starts with a reader (`echo`, `printf`, `grep`, `rg`, `cat`)
//     (retro of light, speed and charge, finding 4). Anywhere else the words block, as on `main`: in a loop, an `if`,
//     `$(…)`, after `timeout`, `env`, `time` or `bash -x` (review of PR 1396, finding 2: it must fail closed).
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MESSAGE =
  'Blocked: a commit or merge through scripts/check-slot.sh runs the full check (12 to 18 minutes), and a foreground ' +
  'Bash call stops at 10 minutes, inside the hook, with a half-done commit or merge (retro of Magic 9a, finding 2). ' +
  'Run the same command with run_in_background: true and timeout 7200000, then wait for its end line ' +
  '(.claude/agents/driver.md).';

/** The slot's commit or merge words (main's rule), after a start of word: a space, `;&|(`, a backquote or a `/`. */
const SLOT = /(?:^|[\s;&|(`/])check-slot\.sh\s+git\s+(?:commit|merge)\b/;

/** First words that only read or print their words: a segment that starts with one runs nothing it names. */
const READERS = new Set(['echo', 'printf', 'grep', 'rg', 'cat']);

/** Words that run a quoted string as a command: its text is read as a command too. */
const SHELLS = /^(?:.*\/)?(?:bash|sh|zsh|dash|eval)$/;

/**
 * The command as the shell reads its words: comments, heredoc bodies and arithmetic `$((…))` taken out, and each
 * quoted string with a space in it swapped for a mark (`\u0000<n>\u0000`); a quoted string with no space stays as its
 * words (`"$b"`, `"scripts/check-slot.sh"`). A `<<<` here-string is not a heredoc. A quote left open stays as text,
 * so its words still count (fail closed). Returns { text, quoted }.
 */
export function shellWords(command) {
  const quoted = [];
  const ends = [];
  let out = '';
  let i = 0;
  const s = String(command);
  const wordStart = () => out === '' || /[\s;&|()`]$/.test(out);
  while (i < s.length) {
    const c = s[i];
    if (c === '\n') {
      out += '\n';
      i++;
      // A heredoc's body: the lines after the line that opened it, up to its end word alone on a line.
      while (ends.length && i < s.length) {
        const eol = s.indexOf('\n', i);
        const line = s.slice(i, eol === -1 ? s.length : eol);
        i = eol === -1 ? s.length : eol + 1;
        if (line.replace(/^\t+/, '').trim() === ends[0]) ends.shift();
      }
      continue;
    }
    if (c === '\\') {
      out += s.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== c) j += c === '"' && s[j] === '\\' ? 2 : 1;
      if (j >= s.length) {
        out += s.slice(i + 1); // a quote left open: its words count
        break;
      }
      const inner = s.slice(i + 1, j);
      if (/\s/.test(inner)) {
        quoted.push(inner);
        out += `\u0000${quoted.length - 1}\u0000`;
      } else {
        out += inner;
      }
      i = j + 1;
      continue;
    }
    if (c === '#' && wordStart()) {
      const eol = s.indexOf('\n', i);
      i = eol === -1 ? s.length : eol;
      continue;
    }
    if (s.startsWith('$((', i)) {
      const close = s.indexOf('))', i + 3);
      out += ' 0 ';
      i = close === -1 ? s.length : close + 2;
      continue;
    }
    if (s.startsWith('<<<', i)) {
      out += '<<<';
      i += 3;
      continue;
    }
    if (s.startsWith('<<', i)) {
      const m = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([A-Za-z_][\w.-]*))/.exec(s.slice(i));
      if (m) {
        ends.push(m[2] ?? m[3] ?? m[4]);
        out += `<<${m[1]} HEREDOC `;
        i += m[0].length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return { text: out, quoted };
}

/**
 * Whether a command runs `check-slot.sh git commit` or `check-slot.sh git merge` in the foreground. Main's rule holds:
 * the words appear in a segment (split at `;`, `&&`, `||`, `|`, a lone `&` and new lines) not sent to the background
 * by a lone `&`. It is read after comments, heredoc bodies and quoted strings are taken out, and a segment that starts
 * with a reader (`echo`, `printf`, `grep`, `rg`, `cat`) runs nothing (retro of light, speed and charge, finding 4: a
 * heredoc or an echo that only mentioned the words was blocked twice). A quoted string after a shell or `eval` is read
 * as a command too. It fails closed: a loop, an `if`, `$(…)`, `timeout`, `env`, `time` or `bash -x` before the words
 * do not hide them (review of PR 1396, finding 2).
 */
export function slotForeground(command, depth = 0) {
  const { text, quoted } = shellWords(command);
  // The `&` of a redirect (`2>&1`, `&>file`) is not a split.
  const parts = text.split(/(&&|\|\||;|\n|\||(?<![>&])&(?![&>]))/);
  for (let i = 0; i < parts.length; i += 2) {
    if (parts[i + 1] === '&') continue;
    const words = parts[i].trim().replace(/^[({]\s*/, '').split(/\s+/).filter(Boolean);
    if (READERS.has(words[0])) continue;
    if (SLOT.test(parts[i])) return true;
    if (!words.some((w) => SHELLS.test(w))) continue;
    for (const [, n] of parts[i].matchAll(/\u0000(\d+)\u0000/g)) {
      const inner = quoted[Number(n)];
      // Past three shells deep it is not read further: the words alone block (fail closed).
      if (depth >= 3 ? SLOT.test(` ${inner}`) : slotForeground(inner, depth + 1)) return true;
    }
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
