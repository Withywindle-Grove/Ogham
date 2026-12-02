// Names the machines a workflow run uses. Each workflow's first job, pick, runs this and every other job reads its
// answer (runs-on: ${{ fromJSON(needs.pick.outputs.runs_on) }}), so the machine is named in one place.
//
// Every run uses GitHub's machines (ubuntu-latest). The PC's self-hosted runners are retired for good (2026-12-02,
// docs/09-decisions-log.md): the repository is public, and a run must never be able to reach them. The switches that
// used to choose the PC (the repository variables CI_RUNNER, CI_LOCAL_SLOTS and DB_RUNNER; ci-auto-1, cq-4,
// ci-pc-pictures) are no longer read, so nothing a variable holds can send a run there.
//
// Prints one key=value line for $GITHUB_OUTPUT:
//   runs_on   a JSON label list for runs-on (read with fromJSON)
import { pathToFileURL } from 'node:url';

export const GITHUB_LABELS = ['ubuntu-latest'];

/** The key=value lines for $GITHUB_OUTPUT. */
export function outputLines() {
  return [`runs_on=${JSON.stringify(GITHUB_LABELS)}`];
}

/** The pick log's line. */
export const NOTE = "GitHub's machines (the PC runners are retired, 2026-12-02).";

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const line of outputLines()) console.log(line);
  console.error(NOTE);
}
