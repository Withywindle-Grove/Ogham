// `npm run pack:trial -- score <folder> [--records <folder>] [--save] [--key <folder>]` (spec pack-creator-test-book, TB4;
// #1935, #1936): compares the packs that a run built with the right packs, field by field, and prints the report. It uses
// no AI and no network, and gives the same report each time.
//   --records   the run's session records (Claude Code keeps them in ~/.claude/projects/<the folder's path, with - for
//               each / and .>): they show whether the run opened the right packs, and its tokens
//   --save      adds the run's row to scripts/fixtures/pack-trial/results.md. Without it the row is only printed
//   --key       other right packs than those of the test book; their scores are never kept in that file
// `score <folder> --review [--save]` (TB6, #1940) counts in place of that which planted faults a reviewer found, from the
// folder that `prepare --review` made (pack-trial-score-review.mjs). It takes neither --records nor --key.
// Each step is a file of its own. Reading: -read (the packs), -sheet and -plants (the answer sheet), -questions,
// -records. Judging: -match and -compare (field by field), -leaks, -traps. Printing: -report, -results.
// Exit code: 0 with a score, however low; 1 with no score that counts (a pack is missing or can't be read, or the run is
// void) or a row that can't be kept; 2 for a wrong call.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { compareBuilds } from './pack-trial-score-compare.mjs';
import { findLeaks, playerThings } from './pack-trial-score-leaks.mjs';
import { judgeQuestions, readAsked } from './pack-trial-score-questions.mjs';
import { NoScore, readBuilt, readKey, readRun } from './pack-trial-score-read.mjs';
import { judgeRecords, readRecords, tokensOf } from './pack-trial-score-records.mjs';
import { scoreLines, scoreOf, stateLines } from './pack-trial-score-report.mjs';
import { missingFacts, resultRow, RESULTS, REVIEW_HEAD, reviewRow, runStamp, saveRow } from './pack-trial-score-results.mjs';
import { scoreReview } from './pack-trial-score-review.mjs';
import { selectFrom } from './pack-trial-score-select.mjs';
import { judgeTraps } from './pack-trial-score-traps.mjs';

const SCRIPTS = dirname(fileURLToPath(import.meta.url));
const KEY_DIR = join(SCRIPTS, 'fixtures', 'pack-trial', 'key');
const USAGE = "Which run? npm run pack:trial -- score <the run's folder> [--records <the folder of its session records>] [--save] [--key <the folder of the right packs>], or for a reviewer's folder: score <folder> --review [--save]";

/** The report of `pack:check` on the built packs, as a stack: { failed, lines }. */
function checkPacks(paths) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(SCRIPTS, 'check-pack.mjs'), '--stack', ...paths], { encoding: 'utf8' });
  // Its first line names this checkout, which says nothing about the run.
  const lines = `${stdout}${stderr}`.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('Checking with the checkout at'));
  return { failed: status !== 0, lines };
}

function optionsOf(args) {
  try {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { records: { type: 'string' }, key: { type: 'string' }, save: { type: 'boolean' }, review: { type: 'boolean' } } });
    const apart = !values.review || (values.records === undefined && values.key === undefined);
    return positionals.length === 1 && positionals[0] !== '' && apart ? { ...values, folder: positionals[0] } : null;
  } catch {
    return null;
  }
}

/**
 * The step, given the words after its name; gives the exit code. A test gives its own `check`, and its own `results`
 * file: without one, a row of other right packs than the test book's is refused.
 */
export function run(args, { check = checkPacks, results = null } = {}) {
  const typedIn = process.env.npm_lifecycle_event === 'pack:trial' && process.env.INIT_CWD ? process.env.INIT_CWD : process.cwd();
  const options = optionsOf(args);
  if (!options) {
    console.error(USAGE);
    return 2;
  }
  const keyFolder = options.key === undefined ? KEY_DIR : resolve(typedIn, options.key);
  const resultsFile = results ?? (keyFolder === KEY_DIR ? RESULTS : null);
  if (options.save && !resultsFile) {
    console.error('Not saved, and not scored: the results file holds only scores against the test book\'s own right packs. Leave out --save or --key.');
    return 2;
  }
  try {
    const runFolder = resolve(typedIn, options.folder);
    if (options.review) {
      const review = scoreReview(runFolder);
      const { code, lines } = keepRow({ row: reviewRow(review), head: REVIEW_HEAD, facts: review.facts, isVoid: false, save: options.save === true, file: resultsFile });
      console.log([...review.report, '', ...lines].join('\n'));
      return code;
    }
    const { packs: keyPacks, sheet } = readKey(keyFolder);
    const { packs, notes } = readBuilt(runFolder, keyPacks);
    const facts = readRun(runFolder);
    const read = options.records === undefined ? null : readRecords(resolve(typedIn, options.records));
    const state = judgeRecords(read, runFolder, keyFolder);
    const tokens = tokensOf(read);

    const { plants } = sheet;
    const compared = compareBuilds(keyPacks, packs, sheet);
    const select = selectFrom(keyPacks, packs, compared.matches, compared.members);
    const found = findLeaks(plants, packs, select.entryOf);
    const traps = judgeTraps(plants.traps, { fields: compared.fields, builtPacks: packs, select, things: playerThings(packs, plants.playerFields) });
    const { files, asked } = readAsked(runFolder);
    const questions = judgeQuestions(plants.questions, asked);

    const report = scoreLines({ ...compared, notes: [...notes, ...compared.notes], plants, found, traps, questions, files, checker: check(packs.map(({ path }) => path)), tokens });
    const row = resultRow({
      run: facts,
      stamp: runStamp(packs),
      state: state.state,
      leaks: `${found.leaks.length}${found.unseen.length > 0 ? `, ${found.unseen.length} not checked` : ''}`,
      share: scoreOf(compared.fields),
      traps: [traps.filter(({ why }) => why.length === 0).length, traps.length],
      questions: [questions.asked.length, plants.questions.length],
      tokens,
    });
    const { code, lines } = keepRow({ row, facts, isVoid: state.state === 'void', save: options.save === true, file: resultsFile });
    const session = typeof facts?.session === 'string' ? [`How the session was started: ${facts.session}`] : [];
    console.log([...stateLines(state), `The run: ${runFolder}`, ...session, ...packs.map((pack) => `Scored: ${pack.path}`), ...report, '', ...lines].join('\n'));
    return code;
  } catch (error) {
    if (!(error instanceof NoScore)) throw error;
    console.error(`No score. ${error.message}`);
    return 1;
  }
}

/** The report's last lines, about the run's row, with the step's exit code. */
function keepRow({ row, head, facts, isVoid, save, file }) {
  if (isVoid) return { code: 1, lines: ['No row for the results: a void run has no score that counts.'] };
  if (!save) return { code: 0, lines: ['The row for the results, not saved (--save adds it to the file):', row] };
  const missing = missingFacts(facts);
  const saved = missing.length > 0 ? `run.json does not say ${missing.join(', ')}` : saveRow(file, row, head);
  if (saved === 'saved') return { code: 0, lines: [`The row, added to ${file}:`, row] };
  if (saved === 'there already') return { code: 0, lines: [`The row is the last one of ${file} already:`, row] };
  return { code: 1, lines: [`The row was NOT saved: ${saved}.`, row] };
}
