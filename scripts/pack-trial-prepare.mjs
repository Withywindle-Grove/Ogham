// `npm run pack:trial -- prepare <folder>` (spec pack-creator-test-book, TB3): not built yet, #1934 builds it.
/** The step, given the words after its name; gives the exit code. */
export function run() {
  console.error('The step "prepare" is not built yet (#1934).');
  return 1;
}
