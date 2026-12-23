// `npm run pack:trial -- score <folder>` (spec pack-creator-test-book, TB4): not built yet, #1935 builds it.
/** The step, given the words after its name; gives the exit code. */
export function run() {
  console.error('The step "score" is not built yet (#1935).');
  return 1;
}
