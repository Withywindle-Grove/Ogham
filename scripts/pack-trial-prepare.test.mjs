// Tests for `npm run pack:trial -- prepare <folder>` (spec pack-creator-test-book, TB3, #1934): what the run's folder
// holds, that its checker is the checkout's, and that nothing of an answer sheet is in it: with a small invented
// key that shows what the check can find, and with the real one (#1937). No test depends on the test book's pages or its stamp's value.
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { KEY_DIR } from './pack-trial-key.mjs';
import { keyTraces } from './pack-trial-prepare-key.mjs';
import { BOOK_DIR, bookStamp } from './pack-trial-stamp.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const SKILL = '.claude/skills/pack-creation';
const env = withoutGitVariables();
const prepare = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'pack-trial.mjs'), 'prepare', ...args], { cwd: CHECKOUT, env, encoding: 'utf8' });
const git = (...args) => spawnSync('git', args, { cwd: CHECKOUT, env, encoding: 'utf8' }).stdout.trim();
const filesOf = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1).replaceAll('\\', '/'))
    .sort();

/** A temporary place for the whole file, and one prepared folder that the tests read and never change. */
let root;
let folder;
let made;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'pack-trial-prepare-'));
  folder = join(root, 'run');
  made = prepare(folder);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('the folder of a run', () => {
  // Purpose: the folder holds what TB3 lists and nothing else; the skill comes whole, without its tests.
  it('holds the book, the answers, the skill, its documents, the checker, the brief and run.json, and nothing else', () => {
    expect(made.stderr).toBe('');
    expect(made.status).toBe(0);
    const skill = git('ls-files', '--cached', '--others', '--exclude-standard', '--', SKILL).split('\n').filter((file) => !file.includes('/tests/'));
    expect(skill).toContain(`${SKILL}/SKILL.md`);
    expect(filesOf(folder)).toEqual(
      [
        ...skill,
        'BRIEF.md',
        'book/mire-rules.pdf',
        'docs/07-content-packs.md',
        'docs/pack-checker.md',
        'docs/testing.md',
        'package.json',
        'packs/mire-rules-answers.md',
        'run.json',
        'tools/check-pack.mjs',
        'tools/diff-pack.mjs',
      ].sort(),
    );
  });

  // Purpose: run.json says which skill, which book and which day, and leaves open what only the run can say.
  it('says the skill commit, the book stamp and the date in run.json', () => {
    const facts = JSON.parse(readFileSync(join(folder, 'run.json'), 'utf8'));
    expect(facts.skillCommit.startsWith(git('rev-parse', 'HEAD'))).toBe(true);
    expect(facts.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(facts).toEqual({ skillCommit: facts.skillCommit, bookStamp: bookStamp(), date: facts.date, session: null, models: null, packs: null });
  });

  // Purpose: a document that the skill links to is printed once when the folder lacks it, and not when it is there; the
  // private runbook is printed when the skill names it. No document is named here: a change to the skill's words alone
  // runs no test, so it must not be able to turn this one red.
  it('prints what the skill leans on that the folder does not hold', () => {
    const files = filesOf(join(folder, SKILL)).filter((file) => file.endsWith('.md'));
    const texts = files.map((file) => readFileSync(join(folder, SKILL, file), 'utf8'));
    const upwards = texts.flatMap((text) => [...text.matchAll(/\]\((?:\.\.\/)+([^)#]+)/g)].map(([, path]) => path));
    const outside = [...new Set(upwards.filter((path) => existsSync(join(CHECKOUT, path))))];
    const listed = made.stdout.split('\n').filter((line) => line.startsWith('  - ')).map((line) => line.slice(4));
    expect(listed).toEqual(outside.filter((path) => !existsSync(join(folder, path))).sort());
    expect(outside.length).toBeGreaterThan(listed.length);
    expect(made.stdout).toContain(`not in the folder (${listed.length}):`);
    expect(made.stdout.includes('the private pack runbook')).toBe(texts.some((text) => /runbook/i.test(text)));
  });
});

describe('a folder that prepare refuses', () => {
  // Purpose: a folder inside a repository is refused, also when a link leads there or its parent folders do not exist
  // yet, and nothing is made: a session there would read that repository's CLAUDE.md and could reach the key.
  it('is one inside a repository', () => {
    const repository = join(root, 'repository');
    mkdirSync(join(repository, '.git'), { recursive: true });
    mkdirSync(join(repository, 'inside'));
    symlinkSync(join(repository, 'inside'), join(root, 'link'), 'junction');
    for (const path of [join(CHECKOUT, 'pack-trial-run'), join(repository, 'inside'), join(repository, 'new', 'run'), join(root, 'link', 'run')]) {
      const run = prepare(path);
      expect(run.status, path).toBe(1);
      expect(run.stderr).toContain('is inside the repository at');
    }
    expect(existsSync(join(CHECKOUT, 'pack-trial-run'))).toBe(false);
    expect(filesOf(repository)).toEqual([]);
  });

  // Purpose: a folder with something in it is refused and left as it was, so no old build is scored as a new one.
  it('is one that is not empty', () => {
    const full = join(root, 'full');
    mkdirSync(full);
    writeFileSync(join(full, 'old.txt'), 'kept');
    const run = prepare(full);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('is not empty');
    expect(filesOf(full)).toEqual(['old.txt']);
  });

  // Purpose: with no folder, two folders or an option it does not know, the command says what to type and makes nothing.
  it.each([[[]], [['a', 'b']], [['--unknown']]])('is none at all, given %j', (args) => {
    const run = prepare(...args);
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('npm run pack:trial -- prepare <folder>');
  });
});

describe('the checker in the folder', () => {
  // The packs lie outside both folders and are named by their whole path, so both runs are given the same words.
  let packs;
  beforeAll(() => {
    packs = join(root, 'packs');
    for (const build of ['old', 'new']) {
      mkdirSync(join(packs, build), { recursive: true });
      for (const name of readdirSync(join(FIXTURES, 'pack-diff', build))) {
        copyFileSync(join(FIXTURES, 'pack-diff', build, name), join(packs, build, name.replace('.fixture.json', '.pack.json')));
      }
    }
    writeFileSync(join(packs, 'broken.pack.json'), '{');
  });
  const npm = (cwd, ...args) => spawnSync('npm', ['run', '--silent', ...args], { cwd, env, encoding: 'utf8', shell: process.platform === 'win32' });
  const fixture = (name) => join(FIXTURES, `${name}.fixture.json`);

  // Purpose: the one-file commands give the checkout's report and exit code (spec test 11): on one pack, on a stack
  // with an error, on a folder of packs, on a file that is no pack, and on two builds compared. Only the line that names the folder differs.
  it.each([
    ['one pack', 0, () => ['pack:check', '--', fixture('m6-encounters')]],
    ['a stack with an error', 1, () => ['pack:check', '--', '--stack', fixture('stack-1-fen-setting'), fixture('stack-2-mire-zine'), fixture('stack-3-bog-overlay')]],
    ['a folder of packs', 0, () => ['pack:check', '--', join(packs, 'new')]],
    ['a file that is no pack', 1, () => ['pack:check', '--', join(packs, 'broken.pack.json')]],
    ['two builds', 0, () => ['pack:diff', '--', '--stack', join(packs, 'old'), join(packs, 'new')]],
  ])('reports as the checkout does on %s', (_what, code, args) => {
    const [here, there] = [CHECKOUT, folder].map((cwd) => ({ cwd, ...npm(cwd, ...args()) }));
    const withoutFolder = ({ cwd, stdout }) => {
      const lines = stdout.split('\n');
      const at = lines.findIndex((line) => line.endsWith(` with the checkout at ${cwd}`));
      expect(at).toBeGreaterThanOrEqual(0);
      return lines.toSpliced(at, 1);
    };
    expect(here.status).toBe(code);
    expect(there.status).toBe(code);
    expect(there.stderr).toBe(here.stderr);
    expect(withoutFolder(there)).toEqual(withoutFolder(here));
    expect(`${here.stdout}${here.stderr}`.split('\n').length).toBeGreaterThan(2);
  });
});

describe('the answer sheet and the folder', () => {
  let key;
  beforeEach(() => {
    key = mkdtempSync(join(root, 'key-'));
    mkdirSync(join(key, 'pictures'));
    writeFileSync(join(key, 'heron-answers.json'), JSON.stringify({
      traps: [{ name: 'the-ferryman-is-the-heron-king', page: 4 }],
      secrets: ['The third oar opens the "reed gate". It is hollow.', 'The Sunken Mill'],
    }));
    writeFileSync(join(key, 'reasons.md'), '# Reasons\n\nThe heron count stays wrong,\nas the book has it.\n');
    writeFileSync(join(key, 'pictures', 'cellar.png'), Buffer.from([0x89, 0x50, 1, 2, 3]));
  });

  // Purpose: the prepared folder holds nothing of the key (spec test 10), and a name of three words that both must hold
  // is no trace.
  it('have nothing in common', () => {
    expect(readFileSync(join(folder, 'packs', 'mire-rules-answers.md'), 'utf8')).toContain('The Sunken Mill');
    expect(keyTraces(folder, key)).toEqual([]);
  });

  // Purpose: the check above could have found something: each way that a piece of the key can reach the folder is found,
  // also inside the checker's one file, in other quotes, over a line break, or under another name.
  it.each([
    ['a file under its own name', 'pictures/Cellar.png', (path) => writeFileSync(path, 'other bytes'), 'has the name of a file of the key'],
    ['a file under another name', 'pictures/map.png', (path) => copyFileSync(join(key, 'pictures', 'cellar.png'), path), "is the key's"],
    ['a secret in the checker', 'tools/check-pack.mjs', (path) => appendFileSync(path, '\nconst x = "the third oar opens the \\"reed\\ngate\\"";\n'), 'the third oar opens the reed gate'],
    ['a trap in the brief', 'BRIEF.md', (path) => appendFileSync(path, 'Mind: the ferryman is the Heron King.\n'), 'the ferryman is the heron king'],
    ['a reason in the answers', 'packs/mire-rules-answers.md', (path) => appendFileSync(path, '- The heron count stays\n  wrong, as the book has it.\n'), 'the heron count stays wrong'],
  ])('are found to share %s', (_what, file, spoil, trace) => {
    const spoiled = mkdtempSync(join(root, 'spoiled-'));
    cpSync(folder, spoiled, { recursive: true });
    mkdirSync(join(spoiled, 'pictures'));
    spoil(join(spoiled, file));
    const found = keyTraces(spoiled, key);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(`${file}: `);
    expect(found[0]).toContain(trace);
  });

  // Purpose: a line of program code that the checker shares with a script beside the key is no trace, but that script
  // itself, copied into the folder, is one: under its name and under another.
  it('may share a line of code, never the script itself', () => {
    writeFileSync(join(key, 'maps.js'), 'const count = 3;\nfor (let i = 0; i < count; i++) {}\n');
    const spoiled = mkdtempSync(join(root, 'spoiled-'));
    cpSync(folder, spoiled, { recursive: true });
    appendFileSync(join(spoiled, 'tools', 'check-pack.mjs'), '\nfor (let i = 0; i < 9; i++) {}\n');
    expect(keyTraces(spoiled, key)).toEqual([]);
    copyFileSync(join(key, 'maps.js'), join(spoiled, 'maps.js'));
    copyFileSync(join(key, 'maps.js'), join(spoiled, 'drawing.js'));
    expect(keyTraces(spoiled, key).sort()).toEqual(["drawing.js: is the key's maps.js", 'maps.js: has the name of a file of the key', "maps.js: is the key's maps.js"]);
  });

  // Purpose: an empty key folder is an error and never "nothing found".
  it('are not compared when the key is empty', () => {
    expect(() => keyTraces(folder, mkdtempSync(join(root, 'empty-')))).toThrow('holds no file');
  });

  // Purpose: what this repository adds to the skill and its documents (the checker's one file, the brief, the owner's
  // answers) holds no line of the test book's source, so the book is read from its PDF alone.
  it('do not give away the book outside its PDF', () => {
    const added = keyTraces(folder, join(BOOK_DIR, 'source')).filter((trace) => !/^(docs|\.claude)\//.test(trace));
    expect(added).toEqual([]);
  });

  // Purpose: the prepared folder holds nothing of the real key: no right pack, no picture, no trap, secret or question of
  // the answer sheet, and no planted fault, by file name or by content (spec test 10).
  it('have nothing in common with the real key', () => {
    expect(readdirSync(KEY_DIR)).toEqual(expect.arrayContaining(['answer-sheet.json', 'faults.json', 'mire-rules.json', 'sunken-mill.json']));
    expect(keyTraces(folder, KEY_DIR)).toEqual([]);
  });

  // Purpose: the brief and the owner's answers name nothing that the test book plants (each row of the spec's TB1
  // table), so the run is not told where to look.
  it('leave the planted things unsaid in the brief and the answers', () => {
    const planted =
      /misprint|errat|metal|bundle|\bdoors?\b|\blight|chance|encounter|reaction|sub-?heading|contents page|creature|stat line|dash|\bhooks?\b|may suit|giver|rumour|two ways|distance|secret|hidden|read-aloud|danger|\btraps?\b|hazard|hoard|treasure|\bcave|\bpit\b|\bpeople\b|magic|plain|cross-reference|two readings|players|portrait|caption/i;
    for (const file of ['BRIEF.md', 'packs/mire-rules-answers.md']) {
      expect(readFileSync(join(folder, file), 'utf8')).not.toMatch(planted);
    }
  });
});
