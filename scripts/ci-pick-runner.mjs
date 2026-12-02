// Names the machines a workflow run uses. Each workflow's first job, pick, runs this and every other job reads its
// answer (runs-on: ${{ fromJSON(needs.pick.outputs.runs_on) }}), so the machine is named in one place.
//
// Every run uses GitHub's machines (ubuntu-latest). The repository is public, so a run must never be able to reach a
// self-hosted runner: no repository variable is read, and nothing a variable holds can send a run elsewhere.
//
// Prints one key=value line for $GITHUB_OUTPUT:
//   runs_on   a JSON label list for runs-on (read with fromJSON)
import { pathToFileURL } from 'node:url';

const GITHUB_LABELS = ['ubuntu-latest'];

/** The key=value lines for $GITHUB_OUTPUT. */
export function outputLines() {
  return [`runs_on=${JSON.stringify(GITHUB_LABELS)}`];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const line of outputLines()) console.log(line);
  console.error("GitHub's machines.");
}
