// The one diff base of check:quick, gallery:changed, layout:affected and layout:undrawn (menu put-away retro, change 9): the remote
// branch HEAD was cut from, else origin/main. A base given on the command line (or OGHAM_QUICK_BASE) still wins. The
// rules and the shapes they cannot see: docs/testing.md, The quick check, "One diff base".
//
// A candidate is an `origin/*` branch, not origin/main, origin/HEAD or HEAD's own pushed copy, that shares work beyond
// main with HEAD (it holds a commit of `origin/main..HEAD`; a branch cut from main shares none).
// 0. HEAD's upstream, when it is a candidate: `git checkout -b <ticket> origin/<spec>` sets it to the branch cut from,
//    until a `git push -u`.
// 1. By name: the longest `origin/<prefix>` of HEAD's branch name, cut at a hyphen, that is a candidate
//    (`bog-loop-664-lantern` takes origin/bog-loop). This holds after a ticket merged its integration branch or a
//    sibling to catch up, which the graph cannot tell from an integration branch merging its tickets.
// 2. Else by the graph, leaving out: a branch named `<HEAD's name>-…` (cut from HEAD, by the naming rule); a branch
//    that holds HEAD (HEAD has no work of its own against it); a branch whose tip HEAD merged in (a ticket merged
//    into HEAD); and a branch when HEAD merged, since leaving it, a commit that neither it nor origin/main holds
//    (HEAD gathers other branches: it is an integration branch). Of the rest the most shared work beyond main wins
//    (the newest fork point); a tie is the same fork, so the same diff, and goes to the branch still at the fork,
//    then to the one with the most merges past it (the integration branch, not a sibling ticket), then the fewest
//    commits past it, then by name.
// 3. Else by a trial loop's ticket names (TRIAL_LOOPS, scripts/github-check.mjs): `scene-<number>…` takes
//    origin/scene-build, when it is a candidate. A branch that joins several of the loop's tickets has no base in the
//    graph: it compared with main, 415 files, and the quick check took 27 minutes (23 Dec 2026).
// Without a git repository, or when git fails, origin/main.
import { execFileSync } from 'node:child_process';
import { withoutGitVariables } from './git-test-env.mjs';
import { loopOf, TRIAL_LOOPS } from './github-check.mjs';

const MAIN = 'origin/main';

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).trim();
}

function lines(text) {
  return text.split('\n').filter(Boolean);
}

/** The longest `origin/<prefix>` of `branch`, cut at a hyphen, that is in `candidates`; undefined when none is. */
export function byName(branch, candidates) {
  const parts = branch.split('-');
  for (let count = parts.length - 1; count > 0; count--) {
    const name = `origin/${parts.slice(0, count).join('-')}`;
    if (candidates.has(name)) return name;
  }
  return undefined;
}

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The newest of `candidates` ({ name, shared: commits beyond main it shares with HEAD, past: its commits HEAD lacks,
 * merges: merge commits among those }): most `shared`; then `past` 0; then most `merges`; then fewest `past`; then
 * by name. Undefined when there is none.
 */
export function newest(candidates) {
  const still = (c) => (c.past === 0 ? 0 : 1);
  return [...candidates].sort(
    (a, b) => b.shared - a.shared || still(a) - still(b) || b.merges - a.merges || a.past - b.past || order(a.name, b.name),
  )[0];
}

/** The `origin/*` branch to compare HEAD with, in the git repository at `cwd` (rules above); origin/main without one. */
export function diffBase({ cwd = process.cwd(), loops = TRIAL_LOOPS } = {}) {
  try {
    const own = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
    // The commits of HEAD beyond main whose parents are all in main start the shared work: a branch that holds any
    // commit beyond main holds one of them, so one for-each-ref each finds every candidate.
    const beyond = lines(git(['rev-list', '--parents', `${MAIN}..HEAD`], cwd)).map((line) => line.split(' '));
    const ids = new Set(beyond.map(([id]) => id));
    const roots = beyond.filter(([, ...parents]) => !parents.some((parent) => ids.has(parent))).map(([id]) => id);
    if (roots.length === 0) return MAIN;
    const skip = new Set([MAIN, 'origin/HEAD', 'origin', `origin/${own}`]);
    const names = new Set(
      roots
        .flatMap((root) => lines(git(['for-each-ref', '--format=%(refname:short)', `--contains=${root}`, 'refs/remotes/origin'], cwd)))
        .filter((name) => !skip.has(name)),
    );
    let upstream;
    try {
      upstream = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'], cwd);
    } catch {
      // No upstream set.
    }
    if (upstream && names.has(upstream)) return upstream;
    const named = own === 'HEAD' ? undefined : byName(own, names);
    if (named) return named;

    const holds = (ancestor, ref) => {
      try {
        git(['merge-base', '--is-ancestor', ancestor, ref], cwd);
        return true;
      } catch {
        return false;
      }
    };
    const count = (...range) => Number(git(['rev-list', '--count', ...range], cwd));
    const firstParent = new Set(lines(git(['rev-list', '--first-parent', `${MAIN}..HEAD`], cwd)));
    const candidates = [];
    for (const name of names) {
      if (own !== 'HEAD' && name.startsWith(`origin/${own}-`)) continue; // cut from HEAD, by its name
      if (holds('HEAD', name)) continue; // holds HEAD
      const tip = git(['rev-parse', name], cwd);
      if (holds(tip, 'HEAD') && !firstParent.has(tip)) continue; // merged into HEAD
      const merged = lines(git(['rev-list', '--first-parent', '--merges', '--parents', 'HEAD', `^${name}`, `^${MAIN}`], cwd))
        .flatMap((line) => line.split(' ').slice(2));
      if (merged.some((parent) => !holds(parent, name) && !holds(parent, MAIN))) continue; // HEAD gathers branches
      const shared = ids.size - count('HEAD', `^${MAIN}`, `^${name}`);
      const past = count(name, '^HEAD');
      const merges = count('--merges', name, '^HEAD');
      candidates.push({ name, shared, past, merges });
    }
    const found = newest(candidates)?.name;
    if (found) return found;
    const loop = loopOf(own, loops);
    return loop && names.has(`origin/${loop}`) ? `origin/${loop}` : MAIN;
  } catch {
    return MAIN;
  }
}
