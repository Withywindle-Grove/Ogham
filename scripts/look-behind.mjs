// Which changes of the app's look a branch lacks: a picture made on such a branch shows an old look, whatever its maker
// knows (docs/design/look.md, Look commits; the review of the design rules, 29 Dec 2026).
//
// Usage: npm run look:behind [-- <branch or commit>]   (default: HEAD)
// Exit 0: it has every look commit. Exit 1: it lists what is missing; take main in before you make a picture.
// Exit 2: not checked (the fetch failed, the name is unknown, or the clone's history is cut off before the commit).
import { pathToFileURL } from 'node:url';
import { fetchMain, git, lookCommits, lookPage } from './look-page.mjs';

/** True when `ref` holds `sha`, false when it does not; it throws when this clone's history cannot tell. */
function holds(ref, sha, cwd) {
  try {
    git(['merge-base', '--is-ancestor', sha, ref], cwd);
    return true;
  } catch (error) {
    if (error.status !== 1) throw new Error(`this clone does not know ${sha} or ${ref}`);
    // In a shallow clone "no" may only mean that the history stops too early.
    if (git(['rev-parse', '--is-shallow-repository'], cwd).trim() === 'true') {
      throw new Error('this clone holds only part of the history; run `git fetch --unshallow origin`, then this again');
    }
    return false;
  }
}

/** The look commits on the page of origin/main that `ref` lacks. */
export function missingLook(ref, cwd) {
  return lookCommits(lookPage(cwd)).filter(({ sha }) => !holds(ref, sha, cwd));
}

function main() {
  const ref = process.argv[2] ?? 'HEAD';
  try {
    fetchMain(process.cwd());
    const missing = missingLook(ref, process.cwd());
    if (missing.length === 0) {
      console.log(`look:behind: ${ref} has every look commit.`);
      return;
    }
    console.log(`look:behind: ${ref} lacks ${missing.length}. A picture made on it shows an old look: take main in first.`);
    for (const { sha, what } of missing) console.log(`- ${sha} ${what}`);
    process.exitCode = 1;
  } catch (error) {
    console.log(`look:behind: not checked: ${error.message.split('\n')[0]}`);
    process.exitCode = 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
