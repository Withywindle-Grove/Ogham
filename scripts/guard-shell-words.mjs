// How the shell guards (scripts/guard-test-shell.mjs, scripts/guard-migrations.mjs) read a command: its segments, their
// words, the targets of its redirects, and what counts as a script that writes files.

/** The words of one command segment, quotes taken off; `quoted` lists the words that were in quotes. */
export function words(segment) {
  const out = [];
  const quoted = new Set();
  for (const match of segment.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) {
    if (match[3] === undefined) quoted.add(out.length);
    out.push(match[1] ?? match[2] ?? match[3]);
  }
  out.quoted = quoted;
  return out;
}

/** A word as a path: no redirect sign, quote or bracket round it, forward slashes, no drive letter. */
export const pathOf = (word) => word.replace(/^[<>'"({]+|['")};`]+$/g, '').replace(/\\/g, '/').replace(/^[A-Za-z]:/, '');

/** The segments of a command, split at `;`, `&&`, `||`, `|` and new lines, outside quotes. */
export function segments(command) {
  const out = [];
  let current = '';
  let quote = '';
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = '';
      current += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      current += c;
    } else if (c === '|' && command[i - 1] === '>') {
      current += c; // `>|` is a redirect, not a pipe.
    } else if (c === ';' || c === '\n' || c === '|' || (c === '&' && command[i + 1] === '&')) {
      out.push(current);
      current = '';
      if (c === '&' || (c === '|' && command[i + 1] === '|')) i += 1;
    } else current += c;
  }
  out.push(current);
  return out.filter((s) => s.trim() !== '');
}

/** The targets of the redirects in a segment's words: `> file`, `>file`, `x>file`, `x> file`, `>| file`, `&> file`. */
export function redirectTargets(w) {
  const targets = [];
  for (let i = 0; i < w.length; i++) {
    // `grep '>' a.test.ts` reads, it does not redirect; `a -> b` and `a => b` are arrows in a text.
    if (w.quoted.has(i) || /^[-=]>$/.test(w[i])) continue;
    const pieces = w[i].replace(/"[^"]*"|'[^']*'/g, (quote) => quote.replace(/>/g, ' ')).split('>');
    for (const [at, piece] of pieces.entries()) {
      if (at === 0) continue;
      const target = piece.replace(/^[|&]/, '');
      if (target !== '') targets.push(target);
      else if (at === pieces.length - 1 && w[i + 1]) targets.push(w[i + 1]);
    }
  }
  return targets;
}

export const programOf = (word) => (word.split('/').pop() ?? '').replace(/\.exe$/i, '').toLowerCase();

/** Whether the word at `verb` starts the command: only variables, wrappers, options and shell words come before it. */
export const startsCommand = (w, verb) =>
  w.slice(0, verb).every((x) => /^(?:\w+=.*|-.*|[{(!]|sudo|env|command|builtin|exec|nohup|time|xargs|then|do|else)$/.test(x));

/** A program that runs a script: `node`, `python3`, `py`, `perl`, `ruby`, `bun`, `deno`, `tsx`, `ts-node`. */
export const INTERPRETER = /^(?:node|nodejs|python[\d.]*|py|perl|ruby|bun|deno|tsx|ts-node)(?:\.exe)?$/i;

/** Code that writes, moves or deletes a file. */
export const WRITES =
  /\b(?:writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|renameSync|unlinkSync|rmSync|copyFileSync|cpSync|truncateSync|write_text|write_bytes|shutil|os\.remove|os\.replace|os\.rename|os\.unlink)\b|\.(?:rename|unlink|rm|copyFile|cp|truncate)\(|\bopen\([^)]*,\s*['"][wax]|\.write\(/;
