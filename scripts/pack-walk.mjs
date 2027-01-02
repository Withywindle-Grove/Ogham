// Tries every class and every kindred of the packs given (#2867; docs/testing.md):
//   npm run pack:walk -- packs/my-pack/my-pack.pack.json
//   npm run pack:walk -- setting.pack.json classes.pack.json   (one campaign, lowest first)
// The walk itself is src/testing/packWalk/ and runs in Vitest, on the stand-in database (vitest.walk.config.mjs). A
// failing screen prints its whole page, a pack's words with it: so what the run prints is thrown away, and only the
// report's numbers and places are passed on. This script and the walk write no file in the repository.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { stripVTControlCharacters } from 'node:util';
import { reportLines } from '../src/testing/packWalk/report.ts';
import { readPackFile } from '../src/modules/library/packMarkdown.ts';
import { readPackOrBundle } from './pack-bundle.mjs';
import { CHECKOUT, packPaths } from './pack-paths.mjs';

const HELP = `npm run pack:walk -- [--options on] <pack file or folder> …

Makes a character of every class and every kindred of the packs on the app's own creation screens, takes each to its
highest level on the level page, and compares it with what the packs say: each choice is asked, what was picked stands
on the character, the attack, saves, Hit Dice and spells a day follow the class's table, and nothing owed is left unsaid.

  Several files are one campaign, lowest first. A folder gives its pack files in name order.
  --options on   switches on every option that has an "on". Run it once without and once with.

The report names no pack, class or kindred. "class 1.4" is the fourth class written in the first file; "kindred" and
"trait list" are counted the same way. It ends with 0 when no fault is found, and with 1 otherwise.

It runs on the stand-in database in memory, never on TEST or MAIN. What only the real database can show (who may read
what, a command's check in the database, a migration, a slow or lost connection) is not seen here: make one character
by hand on TEST for that.`;

/** The words typed after the command: the paths, and the switches. `wrong` is a switch it does not know. */
export function walkArgs(typed) {
  const given = { paths: [], optionsOn: false, help: typed.length === 0, wrong: null };
  for (let at = 0; at < typed.length; at += 1) {
    const word = typed[at];
    if (word === '--help' || word === '-h') given.help = true;
    else if (word === '--options' && typed[at + 1] === 'on') {
      given.optionsOn = true;
      at += 1;
    } else if (word.startsWith('-')) given.wrong = word;
    else given.paths.push(word);
  }
  return given;
}

/** The numbers of the files that the app's reader refuses, counted from 1. */
async function unreadable(paths) {
  const found = [];
  for (const [at, path] of paths.entries()) {
    const file = await readPackOrBundle(basename(path), readFileSync(path));
    if (!file.ok || !readPackFile(file.name, file.text).ok) found.push(at + 1);
  }
  return found;
}

/** Runs the walk and gives its report; null when it stopped before its end. */
function run(paths, optionsOn) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('VITEST')));
  const child = spawn(process.execPath, [resolve(CHECKOUT, 'node_modules/vitest/vitest.mjs'), 'run', '--config', 'vitest.walk.config.mjs'], {
    cwd: CHECKOUT,
    env: { ...env, PACK_WALK: JSON.stringify({ paths, optionsOn }) },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  let report = null;
  createInterface({ input: child.stdout }).on('line', (printed) => {
    // With colours on (GitHub, some terminals) the runner puts their codes before the line.
    const line = stripVTControlCharacters(printed);
    const at = /^PACK-WALK-AT (\d+) (\d+)$/.exec(line);
    if (at) console.error(`${at[1]} of ${at[2]} characters`);
    else if (line.startsWith('PACK-WALK ')) report = JSON.parse(line.slice('PACK-WALK '.length));
  });
  return new Promise((done) => child.on('close', () => done(report)));
}

async function main() {
  const { paths, optionsOn, help, wrong } = walkArgs(process.argv.slice(2));
  if (wrong) console.error(`There is no switch ${wrong}.\n`);
  if (help || wrong || paths.length === 0) {
    console.log(HELP);
    return wrong || paths.length === 0 ? 2 : 0;
  }
  // npm runs this in the checkout: a path is read from the folder the command was typed in.
  const files = packPaths(paths.map((path) => resolve(process.env.INIT_CWD ?? process.cwd(), path)));
  const missing = files.findIndex((f) => f.missing || f.empty);
  if (missing >= 0) {
    console.error(`Path ${missing + 1} gives no pack file.`);
    return 2;
  }
  const refused = await unreadable(files.map((f) => f.path));
  if (refused.length > 0) {
    console.error(`The app cannot read file ${refused.join(', ')}. \`npm run pack:check\` says why.`);
    return 2;
  }
  const report = await run(files.map((f) => f.path), optionsOn);
  if (!report) {
    console.error('The walk stopped before its end, so it says nothing about the packs.');
    return 1;
  }
  console.log(reportLines(report).join('\n'));
  return report.faults.length > 0 || report.notWalked.length > 0 ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(CHECKOUT, 'scripts/pack-walk.mjs')) process.exitCode = await main();
