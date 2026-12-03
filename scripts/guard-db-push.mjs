// Claude Code hook (.claude/settings.json, PreToolUse on Bash and PowerShell): blocks a typed `supabase db push`, to any
// target, and `npm run db:push`. The push to the main database is Francis's. `npm run db:push:test` and
// `npm run db:dry-run` start the CLI from node, so they go through. It reads words, not text: a search or a commit
// message with "db push" inside quotes is one word, and is no push. It stops a mistake; it is not a lock.
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const MESSAGE =
  'Blocked: Claude never types a database push. The test project: `npm run db:push:test`. ' +
  'A list of what main lacks: `npm run db:dry-run`. The push to main is Francis\'s (CLAUDE.md, Database changes).';

/** Programs that run a quoted text as a command. */
const SHELL = /^(?:bash|sh|zsh|powershell|pwsh|cmd|eval|iex|invoke-expression|start-process)$/;

/** The commands in a line, each as its words: split at ; & | brackets and new lines, quotes taken off, comments dropped. */
export function commands(text) {
  const found = [[]];
  let word = null;
  let quote = '';
  const endWord = () => {
    if (word !== null) found.at(-1).push(word);
    word = null;
  };
  const line = text.replace(/[\\`]\r?\n/g, ' ');
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && line[i + 1] === '"') word += line[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= '';
    } else if (c === '#' && word === null) {
      while (i + 1 < line.length && line[i + 1] !== '\n') i++;
    } else if (/[;&|(){}`\n]/.test(c)) {
      endWord();
      found.push([]);
    } else if (/\s/.test(c)) endWord();
    else word = (word ?? '') + c;
  }
  endWord();
  return found.filter((words) => words.length > 0);
}

/** A program's plain name: no folder, version or file ending. */
function program(word) {
  return word
    .replace(/^.*[\\/]/, '')
    .replace(/@.*$/, '')
    .replace(/\.(?:cmd|exe|ps1|bat|[cm]?js)$/i, '')
    .toLowerCase();
}

/** True when the line would run a database push. */
export function pushes(text) {
  return commands(text).some((words) => {
    const names = words.map(program);
    const cli = names.indexOf('supabase');
    const db = cli < 0 ? -1 : words.indexOf('db', cli + 1);
    if (db > 0 && words.includes('push', db + 1)) return true;
    if (words.includes('db:push') && names.some((name) => /^(?:npm|pnpm|yarn|node)$/.test(name))) return true;
    return names.some((name) => SHELL.test(name)) && words.some((word) => /\s/.test(word) && pushes(word));
  });
}

/** The block message, or null to let the call through. */
export function decide(input) {
  const command = input?.tool_input?.command;
  return typeof command === 'string' && pushes(command) ? MESSAGE : null;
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
