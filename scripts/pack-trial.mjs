// The pack creator's trial (spec docs/specs/pack-creator-test-book.md):
//   npm run pack:trial -- book                 prints the invented test book to its PDF (scripts/pack-trial-book.mjs)
//   npm run pack:trial -- prepare <folder>     makes a run's folder (scripts/pack-trial-prepare.mjs)
//   npm run pack:trial -- score <folder>       scores a finished run (scripts/pack-trial-score.mjs)
// `prepare` and `score` take --review for the reviewer's test: packs with planted faults, and how many were found.
// Each step is a file of its own that exports `run(args)`, given the words after the step's name; it gives the exit
// code. A step's file is loaded only when that step runs.
const STEPS = new Map([
  ['book', () => import('./pack-trial-book.mjs')],
  ['prepare', () => import('./pack-trial-prepare.mjs')],
  ['score', () => import('./pack-trial-score.mjs')],
]);

const [step, ...args] = process.argv.slice(2);
const load = STEPS.get(step);
if (!load) {
  console.error(`Which step? npm run pack:trial -- <step>, one of: ${[...STEPS.keys()].join(', ')}.`);
  process.exit(2);
}
process.exitCode = await (await load()).run(args);
