// Which files do the open loops share? (retro of the device copy loop, finding 4). Two loops changed the same files
// again: device copy took main in four times (16 files in conflict once), two of its tickets left the loop for the
// speed batch's `campaignStore.ts`, and the speed batch then needed a merge thread for this loop. The analysis of
// which loops may run at once was done by hand, once. This makes it a command.
//
// Usage: npm run loops:overlap [-- --pr <n>] [--branch <branch>] [--all]
// For each open spec pull request into main (title starting "Spec:"; --all: every open pull request into main), the
// files its branch changed since its merge base (GitHub's file list of the pull request). It prints each pair of
// pull requests that share a file, and the files. --branch adds a branch with no pull request yet (a loop's
// integration branch before its first merge), from `git diff --name-only origin/main...<branch>`. --pr <n> (or
// --branch) prints only the pairs that hold that one.
// Who runs it: the driver before each brief (a brief names any file another open loop also changes), and the
// coordinator before it starts a loop's builds (.claude/agents/driver.md, Brief every worker).
// Exit 0: read (shared files or not; the list is the answer). Exit 3: GitHub or git could not be read.
// OGHAM_LOOPS_OVERLAP_DATA (for testing only): a JSON file read in place of GitHub,
// `{ "pulls": [{ "number": 1, "title": "Spec: a", "files": ["src/x.ts"] }] }`.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';
import { githubRepo } from './tip-green.mjs';

/** The options from the command line, or { error }. */
export function parseArgs(argv) {
  const opts = { pr: undefined, branch: undefined, all: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--pr' && /^\d+$/.test(argv[i + 1] ?? '')) opts.pr = Number(argv[++i]);
    else if (a === '--branch' && argv[i + 1]) opts.branch = argv[++i];
    else if (a === '--all') opts.all = true;
    else return { error: `not understood: ${a}` };
  }
  return opts;
}

/**
 * Each pair of loops that share a file: [{ a, b, files }], where a and b are the loops' labels. `loops` is
 * [{ label, files }]. Pairs in the order of the loops; files sorted.
 */
export function overlaps(loops) {
  const pairs = [];
  for (let i = 0; i < loops.length; i++) {
    const mine = new Set(loops[i].files);
    for (let j = i + 1; j < loops.length; j++) {
      const files = [...new Set(loops[j].files.filter((f) => mine.has(f)))].sort();
      if (files.length > 0) pairs.push({ a: loops[i].label, b: loops[j].label, files });
    }
  }
  return pairs;
}

function gh(path) {
  const out = spawnSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (out.error) return { error: `gh did not start (${out.error.code})` };
  if (out.status !== 0) return { error: (out.stderr || out.stdout).trim().split('\n')[0] };
  return { json: JSON.parse(out.stdout) };
}

/** Every page of a list from GitHub (100 a page), or { error }. */
function ghAll(path, max = 30) {
  const all = [];
  for (let page = 1; page <= max; page++) {
    const res = gh(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    if (res.error) return res;
    all.push(...res.json);
    if (res.json.length < 100) break;
  }
  return { json: all };
}

/** The open pull requests into main with their files, from GitHub; or { error }. */
function readGitHub(repo) {
  const pulls = ghAll(`repos/${repo}/pulls?state=open&base=main`, 5);
  if (pulls.error) return pulls;
  const out = [];
  for (const p of pulls.json) {
    const files = ghAll(`repos/${repo}/pulls/${p.number}/files`);
    if (files.error) return files;
    out.push({ number: p.number, title: p.title, branch: p.head.ref, files: files.json.map((f) => f.filename) });
  }
  return { pulls: out };
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const opts = parseArgs(argv);
  if (opts.error) {
    log(`loops:overlap: ${opts.error}.`);
    log('Usage: npm run loops:overlap [-- --pr <n>] [--branch <branch>] [--all]');
    return 3;
  }
  const git = (...args) => execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  let read;
  if (env.OGHAM_LOOPS_OVERLAP_DATA) read = JSON.parse(readFileSync(env.OGHAM_LOOPS_OVERLAP_DATA, 'utf8'));
  else {
    let url = '';
    try {
      url = git('remote', 'get-url', 'origin');
    } catch {
      // no origin
    }
    const repo = githubRepo(url);
    if (!repo) {
      log('loops:overlap: the origin is not on GitHub, so there are no pull requests to read.');
      return 3;
    }
    read = readGitHub(repo);
  }
  if (read.error) {
    log(`loops:overlap: not checked. Could not read GitHub: ${read.error}`);
    return 3;
  }
  const picked = read.pulls.filter((p) => opts.all || /^Spec:/i.test(p.title) || p.number === opts.pr);
  const loops = picked.map((p) => ({ label: `#${p.number} ${p.title.replace(/\s*\(Rows:.*$/, '')}`, number: p.number, branch: p.branch, files: p.files }));
  let mine;
  if (opts.branch) {
    let files;
    try {
      files = git('diff', '--name-only', `origin/main...${opts.branch}`).split('\n').filter(Boolean);
    } catch (e) {
      log(`loops:overlap: git could not read ${opts.branch}: ${(e.stderr?.toString() || e.message).trim().split('\n')[0]}`);
      return 3;
    }
    // A branch that already has a pull request is that pull request: its own files replace GitHub's list.
    const known = loops.findIndex((l) => l.branch === opts.branch);
    mine = { label: known >= 0 ? loops[known].label : `branch ${opts.branch}`, files };
    if (known >= 0) loops.splice(known, 1, mine);
    else loops.push(mine);
  } else if (opts.pr !== undefined) {
    mine = loops.find((l) => l.number === opts.pr);
    if (!mine) {
      log(`loops:overlap: #${opts.pr} is not an open pull request into main.`);
      return 3;
    }
  }
  log(`loops:overlap: ${loops.length} open loop(s): ${loops.map((l) => l.label).join('; ') || 'none'}.`);
  const pairs = overlaps(loops).filter((p) => !mine || p.a === mine.label || p.b === mine.label);
  if (pairs.length === 0) {
    log(mine ? `loops:overlap: ${mine.label} shares no file with another open loop.` : 'loops:overlap: no two open loops share a file.');
    return 0;
  }
  for (const p of pairs) {
    log(`\n${p.a}  and  ${p.b}: ${p.files.length} shared file(s)`);
    for (const f of p.files) log(`  ${f}`);
  }
  log('\nA brief names each shared file it touches; tickets on a shared file wait for, or are ordered with, the other loop.');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
