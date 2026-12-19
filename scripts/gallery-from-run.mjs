// Gallery pictures from a run (scene-pack #215, piece O; retro 5 of loop 2, where a worker committed main's old
// pictures in place of the run's). From a CI run's id, fetches its gallery-baselines-1 to -12 artifacts (one per layout
// shard; each holds the whole tests/layout/gallery-baselines/ folder as its shard left it, with the pictures it drew),
// copies the named pictures over tests/layout/gallery-baselines/, stages them, and commits them through the check slot.
//
//   node scripts/gallery-from-run.mjs --run <run id> <name.png> [<name.png> …] [--base origin/main] [--no-commit]
//     [--message "<commit message>"]
//
// It refuses, writing and committing nothing at all, when a named picture is identical to the base's (main's) copy
// (the run kept the approved picture rather than drawing a new one: delete the old picture and push for a fresh run,
// or announce it for a redraw, docs/testing.md), when no shard kept it, when two shards hold it differently, or when a
// name is not a gallery picture's. It skips, and says so, a picture whose section is on the waiting list
// (scripts/gallery-waiting.mjs): committed alone, it fails `npm run check` (the list must hold only sections that
// lack their pictures); those land together with the commit that takes the section off the list (retro of light,
// speed and charge, finding 1). It prints each picture's size, in pixels and bytes, beside the base's. Run it from
// the repository's root, on the branch the pictures are for; it fetches the base first. --no-commit only stages.
// docs/testing.md, The component gallery, says when to use it.
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PICTURE } from './ci-redraws.mjs';
import { waitingPictures } from './gallery-waiting.mjs';

/** Where the approved pictures sit in the repository (the path read from the base). */
const GALLERY = 'tests/layout/gallery-baselines';

/** The layout shards, one gallery-baselines-N artifact each (check.yml, layout-shard). */
const SHARDS = 12;

const USAGE =
  'Usage: node scripts/gallery-from-run.mjs --run <run id> <name.png> [<name.png> …] [--base origin/main] [--no-commit] [--message "<text>"]';

/** A PNG's width and height from its IHDR header, or null when the bytes aren't a PNG. */
export function pngSize(bytes) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!bytes || bytes.length < 24 || !bytes.subarray(0, 8).equals(signature)) return null;
  if (bytes.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** The base's copy of a repository file, or null when the base has no such file. */
export function mainPicture(base, file, { cwd, env } = {}) {
  const spec = `${base}:${file}`;
  const found = spawnSync('git', ['cat-file', '-e', spec], { cwd, env });
  if (found.status !== 0) return null;
  return execFileSync('git', ['show', spec], { cwd, env, maxBuffer: 64 * 1024 * 1024 });
}

const sizeOf = (bytes) => {
  const size = pngSize(bytes);
  return `${size.width} x ${size.height} px, ${bytes.length} bytes`;
};

/** "1", "1 and 3", "1, 2 and 3". */
const listOf = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

function argsOf(argv) {
  const args = { names: [], commit: true, base: 'origin/main', baselines: GALLERY };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === '--no-commit') args.commit = false;
    else if (key.startsWith('--')) args[key.slice(2)] = argv[++i];
    else args.names.push(key);
  }
  return args;
}

/** The real fetches, reads and git commands; the tests give stand-ins. */
const realDeps = {
  download(runId, artifact, dir) {
    const done = spawnSync('gh', ['run', 'download', String(runId), '--name', artifact, '--dir', dir], { stdio: 'ignore' });
    return done.status === 0;
  },
  fetchBase(base) {
    const [remote, ...branch] = base.split('/');
    if (remote === 'origin' && branch.length) execFileSync('git', ['fetch', '--quiet', 'origin', branch.join('/')], { stdio: 'inherit' });
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${base}^{commit}`], { stdio: 'ignore' });
  },
  mainPicture: (base, file) => mainPicture(base, file),
  stage: (files) => execFileSync('git', ['add', '--', ...files], { stdio: 'inherit' }),
  stagedChanges: (files) => spawnSync('git', ['diff', '--cached', '--quiet', '--', ...files]).status !== 0,
  commit: (message, files) =>
    spawnSync('bash', ['scripts/check-slot.sh', 'git', 'commit', '-m', message, '--', ...files], { stdio: 'inherit' }).status ?? 1,
  tmp: null,
  waiting: waitingPictures(),
};

/** The whole job. Returns { ok, lines } to print. */
export function run(argv, deps = realDeps) {
  const args = argsOf(argv);
  if (!args.run || !args.names.length) return { ok: false, lines: [USAGE] };
  const odd = args.names.filter((name) => !PICTURE.test(name));
  if (odd.length) {
    return { ok: false, lines: odd.map((name) => `- ${name}: not a gallery picture name (lowercase words and dashes, then .png)`) };
  }
  const waiting = deps.waiting ?? waitingPictures();
  const skipped = [...new Set(args.names)].filter((name) => waiting.has(name));
  const names = [...new Set(args.names)].filter((name) => !waiting.has(name));
  const lines = [`Gallery pictures from run ${args.run}, against ${args.base}:`];
  for (const name of skipped) {
    lines.push(`- ${name}: skipped, its section is on the waiting list (scripts/gallery-waiting.mjs); commit its four pictures with the line that takes it off`);
  }
  if (!names.length) return { ok: true, lines: [...lines, 'Nothing else named: nothing was written or committed.'] };
  deps.fetchBase(args.base);
  const tmp = deps.tmp ?? mkdtempSync(path.join(tmpdir(), 'gallery-from-run-'));
  try {
    const shards = [];
    for (let n = 1; n <= SHARDS; n++) {
      const dir = path.join(tmp, 'shards', String(n));
      if (deps.download(args.run, `gallery-baselines-${n}`, dir)) shards.push({ n, dir });
      else lines.push(`(shard ${n} kept no gallery-baselines-${n})`);
    }
    const problems = [];
    const pictures = [];
    for (const name of names) {
      const copies = shards
        .filter(({ dir }) => existsSync(path.join(dir, name)))
        .map(({ n, dir }) => ({ n, file: path.join(dir, name), bytes: readFileSync(path.join(dir, name)) }));
      if (!copies.length) {
        problems.push(`- ${name}: no shard of run ${args.run} kept it (the artifacts last two days)`);
        continue;
      }
      if (copies.some((copy) => !copy.bytes.equals(copies[0].bytes))) {
        problems.push(`- ${name}: shards ${listOf(copies.map((c) => c.n))} hold different copies; nothing was written`);
        continue;
      }
      const { bytes, file } = copies[0];
      if (!pngSize(bytes)) {
        problems.push(`- ${name}: the run's copy is not a PNG; nothing was written`);
        continue;
      }
      const main = deps.mainPicture(args.base, `${GALLERY}/${name}`);
      if (main && main.equals(bytes)) {
        problems.push(`- ${name}: the run's copy is the same as main's (the run kept the approved picture, not a new one); nothing was written`);
        continue;
      }
      const against = main && pngSize(main) ? `main's: ${sizeOf(main)}` : main ? "main's is not a PNG" : 'new (main has none)';
      const where = copies.length > 1 ? `shards ${listOf(copies.map((c) => c.n))}` : `shard ${copies[0].n}`;
      pictures.push({ name, file, line: `- ${name} (${where}): ${sizeOf(bytes)}; ${against}` });
    }
    if (problems.length) return { ok: false, lines: [...lines, ...problems, 'Refused: nothing was written or committed.'] };

    const targets = pictures.map(({ name }) => path.join(args.baselines, name));
    pictures.forEach(({ file }, i) => copyFileSync(file, targets[i]));
    lines.push(...pictures.map((p) => p.line));
    deps.stage(targets);
    if (!deps.stagedChanges(targets)) return { ok: true, lines: [...lines, 'The branch already holds these pictures: nothing to commit.'] };
    const message = args.message ?? `Gallery pictures from run ${args.run}: ${names.join(', ')}`;
    if (!args.commit) {
      return { ok: true, lines: [...lines, `Staged, not committed. Commit with: scripts/check-slot.sh git commit -m "${message}"`] };
    }
    const status = deps.commit(message, targets);
    if (status !== 0) return { ok: false, lines: [...lines, `The commit failed (exit ${status}); the pictures stay staged.`] };
    return { ok: true, lines: [...lines, 'Committed.'] };
  } finally {
    if (!deps.tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isMain) {
  const result = run(process.argv.slice(2));
  console.log(result.lines.join('\n'));
  if (!result.ok) process.exit(1);
}
