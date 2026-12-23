// `npm run pack:trial -- score <folder> [--key <folder>]` (spec pack-creator-test-book, TB4; #1935): compares the packs
// that a run built with the right packs, field by field, and prints the build score with every wrong field. It uses no
// AI and no network, and gives the same report each time. Each step is a file of its own:
//   pack-trial-score-read.mjs      the packs and the answer sheet, from disk
//   pack-trial-score-sheet.mjs     the answer sheet's shape: how to judge a field, and who owns it
//   pack-trial-score-match.mjs     which built entry is which right one
//   pack-trial-score-compare.mjs   field by field, with the links followed
//   pack-trial-score-report.mjs    the count and the lines
// Exit code: 0 with a score, however low; 1 with no score (a pack is missing or can't be read); 2 for a wrong call.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareBuilds } from './pack-trial-score-compare.mjs';
import { NoScore, readBuilt, readKey } from './pack-trial-score-read.mjs';
import { scoreLines } from './pack-trial-score-report.mjs';

const KEY_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pack-trial', 'key');

/** The step, given the words after its name; gives the exit code. */
export function run(args) {
  const typedIn = process.env.npm_lifecycle_event === 'pack:trial' && process.env.INIT_CWD ? process.env.INIT_CWD : process.cwd();
  const keyAt = args.indexOf('--key');
  const key = keyAt < 0 ? KEY_DIR : args[keyAt + 1];
  const [folder, ...more] = keyAt < 0 ? args : args.toSpliced(keyAt, 2);
  if (!folder || !key || more.length > 0) {
    console.error('Which run? npm run pack:trial -- score <the run\'s folder> [--key <the folder of the right packs>]');
    return 2;
  }
  try {
    const runFolder = resolve(typedIn, folder);
    const { packs: keyPacks, sheet } = readKey(resolve(typedIn, key));
    const { packs, notes } = readBuilt(runFolder, keyPacks);
    const compared = compareBuilds(keyPacks, packs, sheet);
    console.log([`The run: ${runFolder}`, ...packs.map((pack) => `Scored: ${pack.path}`), '', ...scoreLines({ ...compared, notes: [...notes, ...compared.notes] })].join('\n'));
    return 0;
  } catch (error) {
    if (!(error instanceof NoScore)) throw error;
    console.error(`No score. ${error.message}`);
    return 1;
  }
}
