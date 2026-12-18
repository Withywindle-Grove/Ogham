// Claude Code hook (.claude/settings.json, PreToolUse on Bash): blocks a commit or merge through the check slot that
// runs in the foreground (retro of Magic 9a, finding 2). `scripts/check-slot.sh git commit` and `git merge` run the
// full check in the commit hook, about 12 to 18 minutes; the Bash tool stops a foreground call at 10 minutes, inside the
// hook, and leaves a staged half-merge. The rule (`.claude/agents/driver.md`: background, `timeout` 7200000) was in a
// long file and was not followed; this guard holds it.
//
// It is a guard against accidents, not a shell parser, and it fails closed (review of PR 1396, findings 1 to 3). The
// slot's commit or merge words in a command block it, unless:
//   - the call has `run_in_background: true`, or the pipeline that holds the words is sent to the shell's background
//     with a single trailing `&` (as with `nohup … &`);
//   - the words are in a comment;
//   - the words are only text: inside a quoted string or a heredoc's body, AND the segment's first word is a plain text
//     carrier (`echo`, `printf`, `cat`, `grep`, `rg`, `git`, `gh`), AND that text holds no `$(`, backquote, `<(` or
//     `>(`, AND no later segment of the same pipe is a shell (`bash`, `sh`, `eval`, `python3`, `xargs`, `su`, `flock`,
//     `watch`, `script`, `npx` and the like). So a heredoc fed to a shell (`bash <<EOF`) is a command, and so is
//     `echo "…" | bash`. A carrier's segment can still run a command: a `$(…)`, backquote or `<(…)` anywhere is read
//     as a command, quoted or not (retro of light, speed and charge, finding 4: a note that only mentioned the words
//     was blocked twice).
// Every use of the slot that is not a commit or merge goes through (`check-slot.sh npm run check`).
// What it cannot read from text, and lets through: a variable that holds the command (`S=…; $S git commit`), a line
// continuation inside the words, and `slot … & wait` (a background `&` followed by a wait). The last two are tickets
// (docs/09-new/retro-lsc-tooling.md).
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

/** First words that only carry text: a quoted string or heredoc body after one is text, if nothing runs it. */
const CARRIERS = new Set(['echo', 'printf', 'cat', 'grep', 'rg', 'git', 'gh']);

/** Words that run text as a command: in a later segment of the same pipe, they make the carrier's text a command. */
const SHELLS =
  /^(?:.*\/)?(?:bash|sh|zsh|dash|ksh|mksh|fish|eval|exec|source|\.|python[\d.]*|node|perl|ruby|su|sudo|doas|flock|xargs|parallel|watch|script|npx|busybox)$/;

/** Text that runs a command even inside a quoted string or a heredoc's body. */
const RUNS = /\$\(|`|<\(|>\(/;

/** A heredoc's start: `<<` or `<<-`, then its end word, plain or quoted. */
const HEREDOC = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([A-Za-z_][\w.-]*))/;

/**
 * Reads the bodies of the heredocs waiting in `ends`, from `i` (the start of a line), each up to its end word alone on
 * a line (after tabs, for `<<-`). Adds each body line to its region, if it has one. Returns the index after them.
 */
function readBodies(s, i, ends) {
  while (ends.length && i < s.length) {
    const eol = s.indexOf('\n', i);
    const line = s.slice(i, eol === -1 ? s.length : eol);
    i = eol === -1 ? s.length : eol + 1;
    const [end] = ends;
    if ((end.strip ? line.replace(/^\t+/, '') : line) === end.word) {
      if (end.region) end.region.closed = true;
      ends.shift();
    } else if (end.region) {
      end.region.raw += `${line}\n`;
    }
  }
  return i;
}

/** The index of the closing `"` of a double-quoted string whose text starts at `j` (s.length when left open). */
function endOfDquote(s, j) {
  while (j < s.length) {
    if (s[j] === '\\') j += 2;
    else if (s[j] === '"') return j;
    else if (s.startsWith('$((', j)) j = endOfParens(s, j + 3, 2, true);
    else if (s.startsWith('$(', j)) j = endOfParens(s, j + 2, 1, false);
    else if (s[j] === '`') j = endOfBackquote(s, j + 1);
    else j++;
  }
  return s.length;
}

/** The index after the closing backquote of a backquoted command whose text starts at `j`. */
function endOfBackquote(s, j) {
  while (j < s.length) {
    if (s[j] === '\\') j += 2;
    else if (s[j] === '`') return j + 1;
    else j++;
  }
  return s.length;
}

/**
 * The index after the `)` that closes `depth` open parentheses, from `j`. A heredoc inside is skipped to its end word
 * (a heredoc opened in `$(cat <<'EOF' … EOF)` inside a quoted message: its body may hold a `"` or a `&`). In arithmetic
 * (`$((…))`, `((…))`) a `<<` is a shift, never a heredoc.
 */
function endOfParens(s, j, depth, arith) {
  const ends = [];
  while (j < s.length) {
    const c = s[j];
    if (c === '\n') {
      j = readBodies(s, j + 1, ends);
      continue;
    }
    if (c === '\\') {
      j += 2;
      continue;
    }
    if (c === "'") {
      const k = s.indexOf("'", j + 1);
      if (k === -1) return s.length;
      j = k + 1;
      continue;
    }
    if (c === '"') {
      j = endOfDquote(s, j + 1) + 1;
      continue;
    }
    if (c === '`') {
      j = endOfBackquote(s, j + 1);
      continue;
    }
    if (s.startsWith('$((', j)) {
      j = endOfParens(s, j + 3, 2, true);
      continue;
    }
    if (s.startsWith('$(', j)) {
      j = endOfParens(s, j + 2, 1, false);
      continue;
    }
    if (!arith && s.startsWith('<<<', j)) {
      j += 3;
      continue;
    }
    if (!arith && s.startsWith('<<', j)) {
      const m = HEREDOC.exec(s.slice(j));
      if (m) {
        ends.push({ word: m[2] ?? m[3] ?? m[4], strip: m[1] === '-' });
        j += m[0].length;
        continue;
      }
    }
    if (c === '(') depth++;
    if (c === ')' && --depth === 0) return j + 1;
    j++;
  }
  return s.length;
}

/**
 * The command as the shell reads its words: comments taken out, and each quoted string, heredoc body, `$(…)`,
 * backquoted command, `<(…)`, `>(…)` and arithmetic `$((…))` or `((…))` swapped for a mark (`\u0000<n>\u0000`) naming
 * its region. A region is `text` when it may be only text: a quoted string or heredoc body, closed, with no `$(`,
 * backquote, `<(` or `>(` in it. Any other region (a command inside, arithmetic, or left open) is read as a command.
 * A `<<<` here-string is not a heredoc. Returns { text, regions: [{ raw, text }] }.
 */
export function shellWords(command) {
  const s = String(command);
  const regions = [];
  const ends = [];
  let out = '';
  let i = 0;
  const wordStart = () => out === '' || /[\s;&|()`]$/.test(out);
  const mark = (region) => {
    regions.push(region);
    out += `\u0000${regions.length - 1}\u0000`;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '\n') {
      out += '\n';
      i = readBodies(s, i + 1, ends);
      continue;
    }
    if (c === '\\') {
      out += s.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (c === '#' && wordStart()) {
      const eol = s.indexOf('\n', i);
      i = eol === -1 ? s.length : eol;
      continue;
    }
    if (s.startsWith("$'", i)) {
      // `$'…'`: a backslash escapes the next character, `\'` included.
      let j = i + 2;
      while (j < s.length && s[j] !== "'") j += s[j] === '\\' ? 2 : 1;
      mark({ raw: s.slice(i + 2, j), closed: j < s.length, kind: 'quote' });
      i = j + 1;
      continue;
    }
    if (c === "'") {
      const j = s.indexOf("'", i + 1);
      const end = j === -1 ? s.length : j;
      mark({ raw: s.slice(i + 1, end), closed: j !== -1, kind: 'quote' });
      i = end + 1;
      continue;
    }
    if (c === '"') {
      const j = endOfDquote(s, i + 1);
      mark({ raw: s.slice(i + 1, j), closed: j < s.length, kind: 'quote' });
      i = j + 1;
      continue;
    }
    if (s.startsWith('$((', i) || (s.startsWith('((', i) && wordStart())) {
      const j = endOfParens(s, i + (c === '$' ? 3 : 2), 2, true);
      mark({ raw: s.slice(i, j), kind: 'command' });
      i = j;
      continue;
    }
    if (s.startsWith('$(', i) || s.startsWith('<(', i) || s.startsWith('>(', i)) {
      const j = endOfParens(s, i + 2, 1, false);
      mark({ raw: s.slice(i, j), kind: 'command' });
      i = j;
      continue;
    }
    if (c === '`') {
      const j = endOfBackquote(s, i + 1);
      mark({ raw: s.slice(i, j), kind: 'command' });
      i = j;
      continue;
    }
    if (s.startsWith('<<<', i)) {
      out += '<<<';
      i += 3;
      continue;
    }
    if (s.startsWith('<<', i)) {
      const m = HEREDOC.exec(s.slice(i));
      if (m) {
        const region = { raw: '', closed: false, kind: 'quote' };
        ends.push({ word: m[2] ?? m[3] ?? m[4], strip: m[1] === '-', region });
        out += `<<${m[1]} `;
        mark(region);
        i += m[0].length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return {
    text: out,
    regions: regions.map(({ raw, closed, kind }) => ({ raw, text: kind === 'quote' && closed && !RUNS.test(raw) })),
  };
}

const MARK = /\u0000(\d+)\u0000/g;

/** A segment's words, its leading `(` or `{` taken off. */
const wordsOf = (text) => text.trim().replace(/^(?:[({]\s*)+/, '').split(/\s+/).filter(Boolean);

/**
 * Whether a command runs `check-slot.sh git commit` or `check-slot.sh git merge` in the foreground (the rule is in the
 * header comment). The command is cut into pipelines at `;`, `&&`, `||`, a lone `&` and new lines (the `&` of a
 * redirect, `2>&1`, `&>file`, `<&3`, and `|&` are not a cut), and each pipeline into segments at `|` and `|&`.
 */
export function slotForeground(command) {
  const { text, regions } = shellWords(command);
  const parts = text.split(/(&&|\|\||\|&|;|\n|\||(?<![<>&|])&(?![&>]))/);
  const pipelines = [];
  let segments = [];
  for (let i = 0; i < parts.length; i += 2) {
    segments.push(parts[i]);
    const cut = parts[i + 1];
    if (cut === '|' || cut === '|&') continue;
    pipelines.push({ segments, background: cut === '&' });
    segments = [];
  }
  const fill = (segment, asText) => segment.replace(MARK, (_, n) => (regions[n].text ? asText(regions[n]) : ` ${regions[n].raw} `));
  const flat = (segment) => segment.replace(MARK, (_, n) => regions[n].raw);
  for (const pipeline of pipelines) {
    if (pipeline.background) continue;
    for (const [k, segment] of pipeline.segments.entries()) {
      // A region that runs a command: its words block wherever it stands.
      if ([...segment.matchAll(MARK)].some(([, n]) => !regions[n].text && SLOT.test(` ${regions[n].raw}`))) return true;
      // The words outside any text region: a command.
      if (SLOT.test(fill(segment, () => ' '))) return true;
      // The words inside a text region (or across its edge): text only after a carrier, with no shell later in the pipe.
      if (!SLOT.test(flat(segment))) continue;
      if (!CARRIERS.has(wordsOf(flat(segment))[0])) return true;
      if (pipeline.segments.slice(k + 1).some((later) => wordsOf(flat(later)).some((w) => SHELLS.test(w)))) return true;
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
