// Pairs of pictures for a review: each frame beside the built screen at a branch's tip (retro of Pack tab 10a,
// finding 3). Three delta reviews of PR 1053 ran with few or no built pictures: a builder's Chromium run filtered to
// its own specs empties test-results/layout-screens/ (scripts/empty-layout-screens.mjs, #1242, on purpose), so the
// other frames' pictures were gone, and pictures gathered by hand went stale with the next fix.
//
// Usage: npm run pictures:tip -- <branch> <mockup.html> <frame id> [<frame id> ...] [--out <folder>]
// 1. The tip: the branch's commit on origin (fetched), or a full 40-character sha.
// 2. The frames: `npm run frames` saves each as `<id>-frame.png` in the folder.
// 3. The built pictures, from the first source that has them:
//    a. the newest completed Check run on the tip that kept all twelve `layout-screens-index-N` artifacts (a full
//       layout run, WebKit): it reads the indexes, then downloads only the shards holding a picture of a named frame;
//    b. else a Chromium run on the tip (`playwright.chromium.config.ts`) of the layout specs that name a frame id; the
//       working tree must be at the tip (`git switch --detach origin/<branch>`), or it stops.
//    A built picture belongs to a frame when its file name is the id, starts with `<id>-`, or holds `-<id>-` or ends
//    with `-<id>` (case aside): `85-A1-pack-tab-1180-light.png` is 85-A1's. Each is copied as `<id>-built-<name>`.
// 4. `pairs.md` in the folder lists each frame, its built pictures and where they came from.
// The folder: test-results/pictures-tip/<first 8 of the tip>/ (or --out). No later Chromium run empties it, so a
// review brief names it and the reviewer opens the pairs there (.claude/agents/reviewer.md).
// Exit 0: every frame has a frame picture and at least one built picture. Exit 1: one lacks either (pairs.md and the
// log say which; name the picture after the frame in its spec, or say "no built picture" in the brief). Exit 3: bad
// arguments, the tip not found, GitHub not read and the tree not at the tip, or no browser.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LAYOUT_SCREENS } from './empty-layout-screens.mjs';
import { fileName } from './frames.mjs';
import { withoutGitVariables } from './git-test-env.mjs';
import { githubRepo } from './tip-green.mjs';

/** How many layout shards a full run has (check.yml, layout-shard). */
export const SHARDS = 12;

const USAGE = 'Usage: npm run pictures:tip -- <branch> <mockup.html> <frame id> [<frame id> ...] [--out <folder>]';

/** The options from the command line, or { error }. */
export function parseArgs(argv) {
  const opts = { branch: undefined, page: undefined, ids: [], out: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') {
      if (!argv[i + 1]) return { error: '--out needs a folder' };
      opts.out = argv[++i];
    } else if (a.startsWith('--')) return { error: `unknown option ${a}` };
    else if (!opts.branch) opts.branch = a;
    else if (!opts.page) opts.page = a;
    else opts.ids.push(a);
  }
  if (!opts.branch) return { error: 'name a branch' };
  if (!opts.page || !/\.html?$/.test(opts.page)) return { error: 'name a mockup page (.html)' };
  if (opts.ids.length === 0) return { error: 'name at least one frame id' };
  return opts;
}

/** Whether a picture's file name belongs to a frame id (see the header). */
export function matchesFrame(name, id) {
  const base = basename(name).replace(/\.png$/i, '').toLowerCase();
  const key = id.toLowerCase();
  return base === key || base.startsWith(`${key}-`) || base.includes(`-${key}-`) || base.endsWith(`-${key}`);
}

/** Of a list of picture paths, those under layout-screens/ that belong to an id: Map id -> [path]. */
export function picturesFor(paths, ids) {
  const found = new Map(ids.map((id) => [id, []]));
  for (const path of paths) {
    const p = path.trim().replace(/\\/g, '/');
    if (!p.endsWith('.png') || !/(^|\/)layout-screens\//.test(p)) continue;
    for (const id of ids) if (matchesFrame(p, id)) found.get(id).push(p);
  }
  return found;
}

/**
 * Of the Check runs on the tip, newest first ([{ id, status, html_url, artifacts: [{ id, name, expired }] }]), the
 * first completed one that kept every shard's index and screenshots: { run, indexes: [artifact], screens: Map shard ->
 * artifact }, or undefined.
 */
export function pickCiRun(runs) {
  for (const run of runs) {
    if (run.status !== 'completed') continue;
    const live = new Map((run.artifacts ?? []).filter((a) => !a.expired).map((a) => [a.name, a]));
    const indexes = [];
    const screens = new Map();
    for (let n = 1; n <= SHARDS; n++) {
      if (live.has(`layout-screens-index-${n}`)) indexes.push({ shard: n, ...live.get(`layout-screens-index-${n}`) });
      if (live.has(`layout-screens-${n}`)) screens.set(n, live.get(`layout-screens-${n}`));
    }
    if (indexes.length === SHARDS && screens.size === SHARDS) return { run, indexes, screens };
  }
  return undefined;
}

/** The text of pairs.md. */
export function pairsText({ tip, page, source, frames, built }) {
  const lines = [`# Pictures of ${tip.slice(0, 8)}`, '', `Frames: ${page}. Built: ${source}.`, ''];
  for (const [id, files] of built) {
    lines.push(`## ${id}`, '', `- Frame: ${frames.has(id) ? frames.get(id) : 'not saved'}`);
    if (files.length === 0) lines.push('- Built: no built picture');
    for (const f of files) lines.push(`- Built: ${f}`);
    lines.push('');
  }
  return lines.join('\n');
}

// ---- the real world: git, GitHub, the frames script and Playwright ----

function realGit(cwd) {
  return (...args) => execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function realGh(path) {
  const out = spawnSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (out.error) return { error: `gh did not start (${out.error.code})` };
  if (out.status !== 0) return { error: (out.stderr || out.stdout).trim().split('\n')[0] };
  return { json: JSON.parse(out.stdout) };
}

/** Downloads one artifact's zip into `dir` and unpacks it there; true when it worked. */
function realDownload(repo, artifactId, dir) {
  mkdirSync(dir, { recursive: true });
  const out = spawnSync('gh', ['api', `repos/${repo}/actions/artifacts/${artifactId}/zip`], { maxBuffer: 1024 * 1024 * 1024 });
  if (out.error || out.status !== 0) return false;
  const zip = join(dir, 'artifact.zip');
  writeFileSync(zip, out.stdout);
  const unpacked = spawnSync('unzip', ['-q', '-o', zip, '-d', dir]).status === 0 || spawnSync('tar', ['-xf', zip, '-C', dir]).status === 0;
  rmSync(zip, { force: true });
  return unpacked;
}

function realFrames(page, ids, out) {
  return spawnSync(process.execPath, ['scripts/frames.mjs', page, ...ids, '--out', out], { stdio: 'inherit' }).status ?? 3;
}

function realChromium(specs) {
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  return spawnSync(npx, ['playwright', 'test', '-c', 'playwright.chromium.config.ts', ...specs, '--workers=2', '--trace', 'off'], { stdio: 'inherit', shell: process.platform === 'win32' }).status ?? 1;
}

/** Every file under `dir`, as paths relative to it with forward slashes. */
function filesUnder(dir, prefix = '') {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...filesUnder(join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

/** The built pictures from the newest full Check run on the tip: { source, found: Map id -> [absolute path] } or undefined. */
function fromCi({ repo, tip, ids, gh, download, log }) {
  if (!repo) return undefined;
  const res = gh(`repos/${repo}/actions/workflows/check.yml/runs?head_sha=${tip}&per_page=20`);
  if (res.error) {
    log(`pictures:tip: GitHub not read (${res.error}); trying a Chromium run.`);
    return undefined;
  }
  const runs = [];
  for (const run of res.json.workflow_runs ?? []) {
    const arts = gh(`repos/${repo}/actions/runs/${run.id}/artifacts?per_page=100`);
    if (!arts.error) runs.push({ ...run, artifacts: arts.json.artifacts });
  }
  const pick = pickCiRun(runs);
  if (!pick) {
    log(`pictures:tip: no completed Check run on ${tip.slice(0, 8)} kept all ${SHARDS} shards' pictures; trying a Chromium run.`);
    return undefined;
  }
  const work = mkdtempSync(join(tmpdir(), 'pictures-tip-'));
  const wanted = new Map(ids.map((id) => [id, []]));
  for (const index of pick.indexes) {
    const dir = join(work, `index-${index.shard}`);
    if (!download(repo, index.id, dir)) continue;
    const list = existsSync(join(dir, 'layout-screens-index.txt')) ? readFileSync(join(dir, 'layout-screens-index.txt'), 'utf8').split('\n') : [];
    const hits = picturesFor(list, ids);
    if (![...hits.values()].some((h) => h.length > 0)) continue;
    const shardDir = join(work, `shard-${index.shard}`);
    if (!download(repo, pick.screens.get(index.shard).id, shardDir)) {
      log(`pictures:tip: shard ${index.shard}'s pictures did not download.`);
      continue;
    }
    for (const [id, paths] of hits) for (const p of paths) if (existsSync(join(shardDir, p))) wanted.get(id).push(join(shardDir, p));
  }
  return { source: `Check run ${pick.run.html_url ?? pick.run.id} (WebKit, CI)`, found: wanted, work };
}

/** The built pictures from a Chromium run on the tip: { source, found } or { error }. */
function fromChromium({ tip, ids, git, chromium, cwd, log }) {
  let head;
  try {
    head = git('rev-parse', 'HEAD');
  } catch {
    return { error: 'git could not read HEAD' };
  }
  if (head !== tip) return { error: `the working tree is at ${head.slice(0, 8)}, not the tip ${tip.slice(0, 8)}. Run: git switch --detach ${tip}` };
  let specs = [];
  try {
    specs = git('grep', '-l', '-F', ...ids.flatMap((id) => ['-e', id]), '--', 'tests/layout').split('\n').filter((f) => f.endsWith('.spec.ts'));
  } catch {
    // git grep exits 1 when nothing matches
  }
  if (specs.length === 0) return { source: 'no layout spec names these frames', found: new Map(ids.map((id) => [id, []])) };
  log(`pictures:tip: a Chromium run of ${specs.length} spec(s): ${specs.join(' ')}`);
  const code = chromium(specs);
  if (code !== 0) log(`pictures:tip: the Chromium run ended with ${code}; its pictures are kept all the same (a failing test may draw none).`);
  const screens = join(cwd, LAYOUT_SCREENS);
  const hits = picturesFor(filesUnder(screens).map((f) => `layout-screens/${f}`), ids);
  const found = new Map([...hits].map(([id, paths]) => [id, paths.map((p) => join(screens, p.slice('layout-screens/'.length)))]));
  return { source: `Chromium run on ${tip.slice(0, 8)} (not WebKit)`, found };
}

/** Runs the command; returns the exit code. `deps` replaces git, GitHub, the frames script and Playwright in tests. */
export function run(argv, deps = {}) {
  const { cwd = process.cwd(), log = console.log } = deps;
  const git = deps.git ?? realGit(cwd);
  const gh = deps.gh ?? realGh;
  const download = deps.download ?? realDownload;
  const frames = deps.frames ?? realFrames;
  const chromium = deps.chromium ?? realChromium;
  const opts = parseArgs(argv);
  if (opts.error) {
    log(`pictures:tip: ${opts.error}.`);
    log(USAGE);
    return 3;
  }
  let tip;
  if (/^[0-9a-f]{40}$/.test(opts.branch)) tip = opts.branch;
  else {
    try {
      git('fetch', '--quiet', 'origin', opts.branch);
      tip = git('rev-parse', `origin/${opts.branch}^{commit}`);
    } catch {
      log(`pictures:tip: no branch ${opts.branch} on origin.`);
      return 3;
    }
  }
  const out = opts.out ?? join(cwd, 'test-results', 'pictures-tip', tip.slice(0, 8));
  mkdirSync(out, { recursive: true });

  const frameFiles = new Map();
  const code = frames(opts.page, opts.ids, out);
  for (const id of opts.ids) {
    const saved = join(out, fileName(id));
    const named = `${fileName(id).replace(/\.png$/, '')}-frame.png`;
    if (existsSync(saved)) {
      renameSync(saved, join(out, named));
      frameFiles.set(id, named);
    }
  }
  if (code === 3) {
    log('pictures:tip: the frames could not be drawn (no browser, or bad arguments).');
    return 3;
  }

  let repo;
  try {
    repo = githubRepo(git('remote', 'get-url', 'origin'));
  } catch {
    // no origin: Chromium only
  }
  let built = fromCi({ repo, tip, ids: opts.ids, gh, download, log });
  if (!built) {
    built = fromChromium({ tip, ids: opts.ids, git, chromium, cwd, log });
    if (built.error) {
      log(`pictures:tip: no built pictures: ${built.error}`);
      return 3;
    }
  }
  const builtFiles = new Map();
  for (const [id, paths] of built.found) {
    const names = [];
    for (const p of paths) {
      const name = `${fileName(id).replace(/\.png$/, '')}-built-${basename(p)}`;
      copyFileSync(p, join(out, name));
      names.push(name);
    }
    builtFiles.set(id, names);
  }
  if (built.work) rmSync(built.work, { recursive: true, force: true });
  writeFileSync(join(out, 'pairs.md'), pairsText({ tip, page: opts.page, source: built.source, frames: frameFiles, built: builtFiles }));

  const lacking = opts.ids.filter((id) => !frameFiles.has(id) || builtFiles.get(id).length === 0);
  log(`pictures:tip: ${opts.ids.length - lacking.length} of ${opts.ids.length} frame(s) paired in ${out} (built: ${built.source}).`);
  for (const id of lacking) log(`  ${id}: ${frameFiles.has(id) ? 'no built picture (name the picture after the frame in its spec)' : 'the frame was not saved'}`);
  return lacking.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
