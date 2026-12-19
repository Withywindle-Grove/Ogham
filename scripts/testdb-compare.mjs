// Compares two `test:db` fails files from the TEST project (retro of speed at the table, finding 1b). The TEST pass
// compares main's reds with a branch's: a red both share is "noise", and a shared red in a hidden-data test (hard
// rule 5) was left untraced for days. This prints the reds only the branch has, and lists each shared red that looks
// like a hard rule 5 test as "trace before the MAIN push".
//
// Usage: npm run testdb:compare -- <main fails file> <branch fails file>
// A fails file is the Markdown Home One writes: under a heading that names test:db ("## test:db on TEST: ..."), one
// line per red, `- supabase/tests/<file>.test.ts > <describe> > <test>` (or `- <file> [ <file> ]` for a file that
// failed to load). Lines under any other heading (the WebKit list) are not read.
// Exit 0: the branch has no red of its own and no shared red looks like hard rule 5.
// Exit 1: it has a red of its own, or a shared red that looks like hard rule 5 (each is printed).
// Exit 2: a file could not be read, or one holds no test:db section.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The words that mark a test of hidden data: what must never reach a player, or what a player may read. */
const HIDDEN =
  /never (?:reach|sends?)|players? get only|player-facing|private rows|gm-only|gm only|hidden|can'?t read|cannot read|not readable|reference panels?/i;

/** The reds a fails file lists under its test:db heading, trimmed, in file order. */
export function readReds(text) {
  const reds = [];
  let inSection = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^#{1,6}\s/.test(line)) inSection = /test:db/i.test(line);
    else if (inSection && line.startsWith('- ')) reds.push(line.slice(2).trim());
  }
  return reds;
}

/** Whether a red looks like a hard rule 5 test: by the words of its test name. */
export const looksHidden = (red) => HIDDEN.test(red);

/** { own: reds only the branch has, shared: reds both have, hidden: the shared ones that look like hard rule 5 }. */
export function compare(mainReds, branchReds) {
  const onMain = new Set(mainReds);
  const own = branchReds.filter((r) => !onMain.has(r));
  const shared = branchReds.filter((r) => onMain.has(r));
  return { own, shared, hidden: shared.filter(looksHidden) };
}

/** Runs the command; returns the exit code. */
export function run(argv, { log = console.log, read = (file) => readFileSync(file, 'utf8') } = {}) {
  if (argv.length !== 2) {
    log('Usage: npm run testdb:compare -- <main fails file> <branch fails file>');
    return 2;
  }
  const reds = [];
  for (const file of argv) {
    let text;
    try {
      text = read(file);
    } catch (error) {
      log(`testdb:compare: could not read ${file}: ${error?.message ?? error}`);
      return 2;
    }
    const found = readReds(text);
    if (found.length === 0 && !/^#{1,6}\s.*test:db/im.test(text)) {
      log(`testdb:compare: ${file} has no "test:db" section, so nothing was compared.`);
      return 2;
    }
    reds.push(found);
  }
  const { own, shared, hidden } = compare(reds[0], reds[1]);
  log(`Main ${reds[0].length} reds, branch ${reds[1].length}: ${own.length} only on the branch, ${shared.length} shared.`);
  if (own.length > 0) log(['', 'Only on the branch (the branch\'s own fault until shown otherwise):', ...own.map((r) => `- ${r}`)].join('\n'));
  if (hidden.length > 0) {
    log(['', 'Shared reds that look like hard rule 5 tests: trace each to the migration that causes it before the MAIN push:', ...hidden.map((r) => `- ${r}`)].join('\n'));
  }
  if (own.length === 0 && hidden.length === 0) log('Nothing to trace.');
  return own.length > 0 || hidden.length > 0 ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
