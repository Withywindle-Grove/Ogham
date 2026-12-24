// `npm run pack:trial -- prepare <folder>` (spec pack-creator-test-book, TB3): makes the folder that a run starts in.
// A session whose working directory is that folder builds the packs with no Ogham checkout and no private notes:
//   BRIEF.md, packs/mire-rules-answers.md   the run's instructions and the owner's answers (fixtures/pack-trial/owner/)
//   book/mire-rules.pdf                     the test book
//   run.json                                the run's facts; `session`, `models` and `packs` are filled after the start
//   the kit (layOutKit)                     the skill, its three documents, and the checker as one file a command
// `prepare <folder> --review clean|faulty` (TB6, #1940) makes a reviewer's folder in place of a builder's: the kit, the
// book, the reviewer's brief, run.json, and packs/ with the right packs, clean or with the planted faults
// (pack-trial-prepare-review.mjs). Only what the command prints says which packs they are.
// It prints each document that the skill links to and the folder does not hold: what still ties the skill to this
// repository. Nothing of the answer sheet may come here (pack-trial-prepare-key.mjs, a test's check).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { fillReview } from './pack-trial-prepare-review.mjs';
import { BOOK_DIR, BOOK_PDF, bookStamp } from './pack-trial-stamp.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = join(CHECKOUT, 'scripts', 'fixtures', 'pack-trial', 'owner');
const SKILL = '.claude/skills/pack-creation';
const DOCUMENTS = ['docs/07-content-packs.md', 'docs/pack-checker.md', 'docs/testing.md'];
/** The skill's commands: the name it types, and the file here that runs it. */
const COMMANDS = { 'pack:check': 'check-pack.mjs', 'pack:diff': 'diff-pack.mjs' };

const git = (...args) => execFileSync('git', args, { cwd: CHECKOUT, encoding: 'utf8' }).trim();
const write = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

/** Why the folder can't be used, or null. Any git checkout is refused: a session there reads that checkout's CLAUDE.md. */
function refusal(folder) {
  if (existsSync(folder)) {
    if (!statSync(folder).isDirectory()) return `${folder} is a file.`;
    if (readdirSync(folder).length > 0) return `${folder} is not empty.`;
  }
  let above = folder;
  while (!existsSync(above)) above = dirname(above);
  // The real path, so a link that leads into a checkout is seen.
  for (let dir = realpathSync(above); ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.git'))) return `${folder} is inside the repository at ${dir}.`;
    if (dir === dirname(dir)) return null;
  }
}

function copyInto(folder, from, to) {
  const target = join(folder, to);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(from, target);
}

/** One command as one file, with the bundler Vite brings; node's own modules stay imports. */
async function bundle(script, outDir) {
  await build({
    configFile: false,
    envDir: false,
    root: CHECKOUT,
    publicDir: false,
    logLevel: 'warn',
    ssr: { noExternal: true },
    build: {
      ssr: join(CHECKOUT, 'scripts', script),
      outDir,
      emptyOutDir: false,
      target: 'node22',
      minify: false,
      rolldownOptions: { output: { entryFileNames: script, codeSplitting: false } },
    },
  });
}

/** What every trial folder holds, whoever works in it: the skill without its tests, its documents and the checker. */
async function layOutKit(folder) {
  // The files git would commit, so no cache or stray file of this machine comes along.
  const skillFiles = git('ls-files', '--cached', '--others', '--exclude-standard', '--', SKILL)
    .split('\n')
    .filter((file) => !file.startsWith(`${SKILL}/scripts/tests/`) && existsSync(join(CHECKOUT, file)));
  for (const file of [...skillFiles, ...DOCUMENTS]) copyInto(folder, join(CHECKOUT, file), file);
  // tools/ is one level down, as scripts/ is here: each command names the folder above its own file.
  for (const script of Object.values(COMMANDS)) await bundle(script, join(folder, 'tools'));
  const scripts = Object.fromEntries(Object.entries(COMMANDS).map(([name, script]) => [name, `node tools/${script}`]));
  write(join(folder, 'package.json'), { name: 'pack-creator-kit', private: true, scripts });
}

/** The commit the skill, its documents and the checker were taken from; says so when they differ from it. */
function kitCommit() {
  const changed = git('status', '--porcelain', '--', '.claude/skills', 'docs', 'scripts', 'src') !== '';
  return `${git('rev-parse', 'HEAD')}${changed ? ' with changes not committed' : ''}`;
}

/** What the skill's own files lean on that the folder does not hold: linked documents, and the private runbook. */
function missingDocuments(folder) {
  const skill = join(folder, SKILL);
  const linked = new Set();
  let runbook = 0;
  for (const name of readdirSync(skill, { recursive: true }).filter((file) => file.endsWith('.md'))) {
    const file = join(skill, name);
    const text = readFileSync(file, 'utf8');
    if (/runbook/i.test(text)) runbook += 1;
    for (const [, link] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      const target = resolve(dirname(file), link);
      if (!/^[a-z]+:/i.test(link) && !existsSync(target)) linked.add(relative(folder, target).replaceAll('\\', '/'));
    }
  }
  return { linked: [...linked].sort(), runbook };
}

const REVIEWS = ['clean', 'faulty'];

/** The folder and the kind of review, if any; null for a wrong call. */
function optionsOf(args) {
  try {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { review: { type: 'string' } } });
    const known = values.review === undefined || REVIEWS.includes(values.review);
    return positionals.length === 1 && positionals[0] !== '' && known ? { folder: positionals[0], review: values.review } : null;
  } catch {
    return null;
  }
}

/** The step, given the words after its name; gives the exit code. */
export async function run(args) {
  const options = optionsOf(args);
  if (!options) {
    console.error('Which folder? npm run pack:trial -- prepare <folder> [--review clean|faulty]: a new or empty folder, outside every repository.');
    return 2;
  }
  // npm runs a script in the checkout; INIT_CWD is where the command was typed, so the path is read from there.
  const typedIn = process.env.npm_lifecycle_event === 'pack:trial' && process.env.INIT_CWD ? process.env.INIT_CWD : process.cwd();
  const folder = resolve(typedIn, options.folder);
  const refused = refusal(folder);
  if (refused) {
    console.error(`Nothing was made: ${refused} Name a new or empty folder, outside every repository.`);
    return 1;
  }
  const stamp = bookStamp();
  await layOutKit(folder);
  copyInto(folder, join(BOOK_DIR, BOOK_PDF), join('book', BOOK_PDF));
  const facts = { skillCommit: kitCommit(), bookStamp: stamp, date: new Date().toISOString().slice(0, 10), session: null, models: null };
  if (options.review) {
    copyInto(folder, join(OWNER, 'REVIEW-BRIEF.md'), 'BRIEF.md');
    fillReview(folder, options.review === 'faulty');
    write(join(folder, 'run.json'), facts);
  } else {
    copyInto(folder, join(OWNER, 'BRIEF.md'), 'BRIEF.md');
    copyInto(folder, join(OWNER, 'mire-rules-answers.md'), 'packs/mire-rules-answers.md');
    write(join(folder, 'run.json'), { ...facts, packs: null });
  }

  const { linked, runbook } = missingDocuments(folder);
  console.log(`The run's folder is ready: ${folder}`);
  if (options.review) console.log(`For a reviewer, with the ${options.review === 'faulty' ? 'packs that have the planted faults' : 'clean packs'}. Do not tell the reviewer which.`);
  console.log(`\nLinked by the skill, not in the folder (${linked.length}):\n${linked.map((file) => `  - ${file}`).join('\n')}`);
  if (runbook > 0) console.log(`Named by the skill, not in the folder: the private pack runbook (in ${runbook} of its files)`);
  return 0;
}
