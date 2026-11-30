// npm run pack:check from the checkout on a pack outside it (T2), and its notes on the shapes the app already reads
// (F2, F9, F10, F13; ticket #302, spec supplement-format, "Testing Decisions › Seam 1"). Every name is invented.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(CHECKOUT, 'scripts', 'check-pack.mjs');
const FIXTURE = join(CHECKOUT, 'scripts', 'fixtures', 'ability-rolls.fixture.json');
/** The clean fixture pack, a fresh copy each time, for a test to change. */
const fixture = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));

/** The environment of a plain `node` run: no npm script's name, so a path is read from the folder it runs in. */
const plainEnv = () => {
  const env = { ...process.env };
  // Windows keeps environment names in any case (npm sets NPM_LIFECYCLE_EVENT there): drop them whatever their case.
  for (const name of Object.keys(env)) {
    if (['npm_lifecycle_event', 'init_cwd'].includes(name.toLowerCase())) delete env[name];
  }
  return env;
};
/** Runs the checker; its output's lines and its exit code. */
const run = (args, { cwd = CHECKOUT, env = plainEnv() } = {}) => {
  const out = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, env, encoding: 'utf8' });
  return { lines: out.stdout.split('\n'), code: out.status, err: out.stderr };
};

const made = [];
/** A new folder outside the checkout (the system's temporary folder), removed after the test. */
const outside = () => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-built-shapes-'));
  made.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});
/** The report on one pack written to a folder outside the checkout, without the checker's first line. */
const report = (pack) => {
  const dir = outside();
  writeFileSync(join(dir, 'fen.pack.json'), JSON.stringify(pack));
  const { lines, code } = run(['fen.pack.json'], { cwd: dir });
  return { lines: lines.slice(1), code };
};
/** The lines a report has that the clean fixture's report doesn't. */
const added = (lines) => lines.filter((line) => !BASE.includes(line));

// The clean fixture's report as it was before this ticket: the new notes must leave it exactly so.
const BASE = [
  'Invented fen rules (ability rolls) (version 0.1), format version 2, setting',
  '5 entries:',
  '  rulesSet: 1',
  '  class: 1',
  '  race: 1',
  '  traitList: 1',
  '  xpTable: 1',
  'Format parts the app reads from M5 and M7 (checked here, not imported yet):',
  '  trait lists: 1',
  '  blurbs: 3',
  '  abilities with uses: 1',
  '',
  'Format notes (1):',
  '  - rulesSets: "fen-rules": no scores block ({ dice, min, max, startOver? }); the Scores step needs one (07, Creation rules as data).',
  '',
];

describe('pack:check from the checkout on a folder outside it (T2)', () => {
  // Purpose: the checker's first line names the checkout it ran from, so the Pack Creator knows which build read the pack.
  it('names the checkout on its first line', () => {
    expect(run([FIXTURE]).lines[0]).toBe(`Checking with the checkout at ${CHECKOUT}`);
  });

  // Purpose: run from the checkout on a pack in a temporary folder outside it, the checker reads and reports exactly as
  // it does on the same pack inside the checkout, whether the path is typed as a plain node run or through npm (which
  // runs in the checkout and passes the folder it was typed in as INIT_CWD).
  it('reads a pack outside the checkout as it reads one inside', () => {
    const inside = run([FIXTURE]);
    expect(inside.code).toBe(0);
    expect(inside.lines.slice(1)).toEqual(BASE);
    const dir = outside();
    cpSync(FIXTURE, join(dir, 'fen.pack.json'));
    expect(run(['fen.pack.json'], { cwd: dir })).toEqual(inside);
    const npm = run(['fen.pack.json'], { env: { ...plainEnv(), npm_lifecycle_event: 'pack:check', INIT_CWD: dir } });
    expect(npm).toEqual(inside);
  });

  // Purpose: a folder given checks every pack file in it, in name order, as a library, and passes over other files.
  it('checks every pack file in a folder, and nothing else in it', () => {
    const dir = outside();
    cpSync(FIXTURE, join(dir, 'b-fen.pack.json'));
    cpSync(join(CHECKOUT, 'scripts', 'fixtures', 'm5b-0d-clash-a.fixture.json'), join(dir, 'a-other.pack.json'));
    writeFileSync(join(dir, 'notes.md'), '# My notes, not a pack\n');
    const { lines, code } = run(['.'], { env: { ...plainEnv(), npm_lifecycle_event: 'pack:check', INIT_CWD: dir } });
    expect(code).toBe(0);
    expect(lines.filter((l) => l.startsWith('=== '))).toEqual(['=== a-other.pack.json', '=== b-fen.pack.json', '=== The 2 packs together']);
  });

  // Purpose: a path that isn't there, or a folder with no pack file, is said in words and checks nothing.
  it('says so when a path is missing or a folder holds no pack', () => {
    const dir = outside();
    const missing = run(['nowhere.pack.json'], { cwd: dir });
    expect(missing.code).toBe(2);
    expect(missing.err).toContain(`There's no file or folder at ${join(dir, 'nowhere.pack.json')}.`);
    const empty = run(['.'], { cwd: dir });
    expect(empty.code).toBe(2);
    expect(empty.err).toContain('holds no pack file');
  });
});

describe('pack:check notes the shapes the app already reads', () => {
  // Purpose (F2): a class's, a kindred's and a trait-list entry's ability that an option switches is listed with its
  // option, for information, so a gate on the wrong ability shows; the exit code stays 0.
  it('lists each ability an option switches', () => {
    const pack = fixture();
    pack.options = [{ id: 'lamp-rite', name: 'Lamp rite', default: 'old', choices: [{ id: 'old', name: 'Old' }, { id: 'new', name: 'New' }] }];
    pack.classes[0].abilities[2].option = 'lamp-rite=old';
    pack.races[0].abilities[2].option = 'lamp-rite=new';
    pack.traitLists[0].entries[0].abilities[0].option = 'lamp-rite=new';
    const { lines, code } = report(pack);
    expect(code).toBe(0);
    expect(added(lines)).toEqual([
      '6 entries:',
      '  option: 1',
      'Abilities shown only under an option (3):',
      '  - classes: "lantern-warden": ability "Steady hand": only with lamp-rite=old',
      '  - races: "marsh-born": ability "Marsh sight": only with lamp-rite=new',
      '  - traitLists: "heron-signs": entry "grey-heron": ability "Still water": only with lamp-rite=new',
    ]);
  });

  // Purpose (F9): an item with a count that names no unit is a note (the app says "charges"); one with a unit is not.
  it('notes a counted item with no unit word', () => {
    const pack = fixture();
    pack.items = [
      { id: 'reed-flask', name: 'Reed flask', charges: { initial: 3 } },
      { id: 'eel-pie', name: 'Eel pie', charges: { initial: 3, unit: 'slice' } },
    ];
    const { lines, code } = report(pack);
    expect(code).toBe(0);
    expect(added(lines)).toEqual([
      '7 entries:',
      '  item: 2',
      'Format notes (2):',
      '  - items: "reed-flask": charges names no unit, so the app says "charges"; give "unit" ("portion", "arrow") when it counts something else (07, items: charges).',
    ]);
  });

  // Purpose (F10): an ability's roll in a form the app's reader doesn't take is an error naming the entry and the
  // ability (built by ticket #251), and fails the check.
  it('refuses an ability roll the reader does not take', () => {
    const pack = fixture();
    pack.races[0].abilities[0].roll = { die: 'd8', target: 2 };
    const { lines, code } = report(pack);
    expect(code).toBe(1);
    expect(added(lines)).toContain('  - races: "marsh-born": abilities "Water sense": roll: die "d8" should be "d6" or "%".');
  });

  // Purpose (F13): a source written with a code meta.sourceTitles doesn't name is one note per code, counting its
  // sources; a code it names, a bare page and words with no page say nothing.
  it('notes a source code meta.sourceTitles does not name', () => {
    const pack = fixture();
    pack.meta.sourceTitles = { FR: 'The Fen Rules' };
    pack.classes[0].source = 'FR p. 3';
    pack.races[0].source = 'HX p. 8; FR p. 4';
    pack.traitLists[0].entries[0].source = 'HX, p 9';
    pack.xpTables[0].source = 'p. 12';
    pack.rulesSets[0].source = 'The heron book';
    const { lines, code } = report(pack);
    expect(code).toBe(0);
    expect(added(lines)).toEqual([
      'Format notes (2):',
      '  - meta.sourceTitles doesn\'t name the source code "HX" (2 sources, the first races "marsh-born": "HX p. 8"), so the app prints it as written; add "HX": "<the book\'s own title>" (07, meta.sourceTitles).',
    ]);
  });
});
