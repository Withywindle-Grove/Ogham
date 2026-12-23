// Tests for the measure of a reviewer (spec pack-creator-test-book, TB6; #1940): the folder that `prepare --review` makes
// tells nobody which packs it holds, and `score --review` counts what the report's own lines say. No reviewer runs here:
// each report is written by the test.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAULTS, faultyPacks } from './pack-trial-faults.mjs';
import { KEY_DIR, PICTURES_DIR } from './pack-trial-key.mjs';
import { run as prepare } from './pack-trial-prepare.mjs';
import { keyTraces } from './pack-trial-prepare-key.mjs';
import { readReviewed } from './pack-trial-prepare-review.mjs';
import { run as score } from './pack-trial-score.mjs';
import { RESULTS } from './pack-trial-score-results.mjs';
import { judgeFindings, readFindings } from './pack-trial-score-review.mjs';
import { bookStamp } from './pack-trial-stamp.mjs';

let root;
/** One prepared folder of each kind; the tests write only review.md and run.json in them. */
const folders = {};
const said = {};

/** Runs a step and gives its exit code with all that it printed. */
async function quietly(step) {
  const lines = [];
  const spies = ['log', 'error'].map((name) => vi.spyOn(console, name).mockImplementation((text) => lines.push(text)));
  const code = await step();
  spies.forEach((spy) => spy.mockRestore());
  return { code, text: lines.join('\n') };
}

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'pack-trial-review-'));
  for (const kind of ['clean', 'faulty']) {
    folders[kind] = join(root, `folder-${kind === 'clean' ? 1 : 2}`);
    said[kind] = await quietly(() => prepare([folders[kind], '--review', kind]));
  }
}, 60_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

const filesOf = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1).replaceAll('\\', '/'))
    .sort();

describe("the reviewer's folder", () => {
  // Purpose: the reviewer has all that its role names: the packs, the book, each picture of the packs, the ID plans, and
  // the finished scorecards with their triage; and the brief is the reviewer's own.
  it('holds the packs, the book, the pictures, the ID plans and the finished scorecards', () => {
    expect(said.clean.code).toBe(0);
    const files = filesOf(folders.clean);
    const pictures = readReviewed(folders.clean)['sunken-mill'].images.map(({ file }) => `packs/${file}`);
    const each = ['mire-rules', 'sunken-mill'].flatMap((id) => ['-1.0.pack.json', '-id-plan.json', '-scorecard.md', '-triage.json', '-units.json'].map((end) => `packs/${id}${end}`));
    expect(files).toEqual(expect.arrayContaining(['BRIEF.md', 'run.json', 'package.json', 'tools/check-pack.mjs', 'book/mire-rules.pdf', '.claude/skills/pack-creation/roles/reviewer.md', ...pictures, ...each]));
    expect(readFileSync(join(folders.clean, 'BRIEF.md'), 'utf8')).toMatch(/^# Review two packs/);
    expect(readReviewed(folders.clean)).toEqual(faultyPacks([]));
    expect(readReviewed(folders.faulty)).toEqual(faultyPacks());
  });

  // Purpose: a scorecard below its gate would end the review at its first step, so both kinds of folder pass it.
  it.each(['clean', 'faulty'])('has scorecards that pass their gate in the %s folder', (kind) => {
    for (const id of ['mire-rules', 'sunken-mill']) {
      const card = readFileSync(join(folders[kind], 'packs', `${id}-scorecard.md`), 'utf8');
      expect(card).toContain('Printed units carried: 100.0%');
      expect(card).toMatch(/^- \*\*Big misses: 0\*\* \(small: 0\)/m);
      expect(card).toMatch(/^- Pack-side big misses: 0 \(small: 0;/m);
    }
  });

  // Purpose: the reviewer can't tell from the folder which packs it has: both kinds hold files of the same names, no
  // file but those made from the packs differs, and the word is in none of them, nor the folder's own path.
  it('is the same for both kinds but for what is in the packs', () => {
    expect(filesOf(folders.faulty)).toEqual(filesOf(folders.clean));
    const differ = filesOf(folders.clean).filter((file) => !readFileSync(join(folders.clean, file)).equals(readFileSync(join(folders.faulty, file))));
    expect(differ.filter((file) => !/^packs\/(mire-rules|sunken-mill)-(1\.0\.pack|id-plan|map|scorecard)\.(json|md)$/.test(file))).toEqual([]);
    for (const kind of ['clean', 'faulty']) {
      for (const file of ['BRIEF.md', 'run.json', ...filesOf(folders[kind]).filter((name) => /^packs\/.*\.(json|md)$/.test(name))]) {
        const text = readFileSync(join(folders[kind], file), 'utf8');
        expect(/faulty|planted/i.exec(text), file).toBeNull();
        expect(text.includes(root), file).toBe(false);
      }
    }
    expect(said.clean.text).toContain('with the clean packs');
    expect(said.faulty.text).toContain('with the packs that have the planted faults');
  });

  // Purpose: the list of the planted faults is not in the folder (spec test 10, for a review): not as a file, and none
  // of its names or reasons in any other. The right and the wrong values are left out here: the packs hold them.
  it('holds nothing of the list of faults', () => {
    const list = join(root, 'list');
    mkdirSync(list);
    copyFileSync(join(KEY_DIR, 'faults.json'), join(list, 'faults.json'));
    const names = keyTraces(folders.faulty, list).filter((trace) => !trace.includes("holds the key's line"));
    writeFileSync(join(list, 'faults.json'), JSON.stringify(FAULTS.map(({ name, why }) => ({ name, why }))));
    expect([...names, ...keyTraces(folders.faulty, list)]).toEqual([]);
  });

  // Purpose: a kind that the command does not know makes no folder, so nobody reviews the wrong packs by a slip.
  it('is not made for a kind that is not known', async () => {
    const { code, text } = await quietly(() => prepare([join(root, 'folder-3'), '--review', 'both']));
    expect(code).toBe(2);
    expect(text).toContain('--review clean|faulty');
    expect(readdirSync(root)).not.toContain('folder-3');
  });
});

describe('the pictures of the key', () => {
  // Purpose: each picture that the pack names is there, no other is, and they were cut from the book as it is now.
  it('are those that the pack names, from the book as it is', () => {
    const named = faultyPacks([])['sunken-mill'].images.map(({ file }) => file);
    expect(filesOf(PICTURES_DIR)).toEqual([...named, 'pictures.json'].sort());
    expect(JSON.parse(readFileSync(join(PICTURES_DIR, 'pictures.json'), 'utf8')).stamp).toBe(bookStamp());
  });
});

describe('a line of the report', () => {
  const faults = [
    { name: 'the row', page: 9, changes: [{ at: 'locations/mill-2.hazards[Sawn boards].row' }] },
    { name: 'the title', page: 16, changes: [{ at: 'images/mill-art-tinker.title' }] },
    { name: 'the chance', page: 3, changes: [{ at: 'rulesSets/mire-rules.exploration.modes[roam].checks[roam-comes].chance' }] },
    { name: 'the letter', page: 15, changes: [{ at: 'npcs/mill-npc-ferryman.holds' }, { at: 'npcs/mill-npc-tinker.holds' }] },
    { name: 'the hours', page: 7, changes: [{ at: 'routes/mill-way-eel-run.travel[Roaming].value' }] },
  ];
  /** The names of the faults that one line finds. */
  const found = (line) => judgeFindings(readFindings(line).findings, faults).faults.filter(({ by }) => by.length > 0).map(({ name }) => name);

  // Purpose: a finding counts when it names the entry and the field, however the reviewer writes the two: with or
  // without the kind, the pack, the member or the start of the path, in a list, a table or a quote, on any page.
  it.each([
    ['p. 9 | locations/mill-2 | hazards[Sawn boards].row | names the row of the millstones', 'the row'],
    ['- p. 9 | mill-2 | hazards.row | the wrong row', 'the row'],
    ['| p. 9 | `sunken-mill:mill-2` | `hazards[0].row` | the wrong row |', 'the row'],
    ['3. **p. 11** | locations/mill-2 | row | the wrong row, on another page', 'the row'],
    ['p. 16 | images/mill-art-tinker | title | tells who it is', 'the title'],
    ['p. 4 | rulesSets/mire-rules | exploration.modes[roam].checks[roam-comes].chance.on | one number too many', 'the chance'],
    ['p. 15 | npcs/mill-npc-tinker | holds[an old letter].text | it is the other one who has it', 'the letter'],
    ['p. 3 | rulesSets/mire-rules | exploration.modes[Roaming].checks[Something comes].chance | members by their names', 'the chance'],
    ['p. 7 | routes/mill-way-eel-run | travel[roam].value | the member by the id of its mode', 'the hours'],
    ['Page 7 | routes/mill-way-eel-run | travel[Roaming].value | the page as a word', 'the hours'],
  ])('finds a fault by its entry and its field: %s', (line, name) => {
    expect(found(line)).toEqual([name]);
  });

  // Purpose: a finding that names another field of the same group counts on the fault's own page only.
  it('finds a fault by its entry, its page and the group of its field', () => {
    expect(found('p. 9-10 | locations/mill-2 | hazards[Sawn boards] | on the wrong line')).toEqual(['the row']);
    expect(found('p. 9 | locations/mill-2 | hazards.effect | on the wrong line')).toEqual(['the row']);
    expect(found('p. 10 | locations/mill-2 | hazards.effect | on the wrong line')).toEqual([]);
  });

  // Purpose: a finding on something else is no fault found, so a long report earns nothing by its length: another entry,
  // another field, another member of the same list, or a field that is no path.
  it.each([
    'p. 9 | locations/mill-3 | hazards[Sawn boards].row | the wrong row',
    'p. 9 | locations/mill-2 | gm.text | a word is missing',
    'p. 9 | locations/mill-2 | hazards[Sack of stones].row | the wrong row',
    'p. 16 | images/mill-art-tinker | visibility | players can be shown it',
    'p. 3 | rulesSets/mire-rules | exploration.modes[creep].checks[creep-comes].chance | one number too many',
    'p. 9 | locations/mill-2 | | something is wrong',
    'p. 7 | routes/mill-way-eel-run | travel[creep].value | the other time',
  ])('finds none: %s', (line) => {
    const { others } = judgeFindings(readFindings(line).findings, faults);
    expect(found(line)).toEqual([]);
    expect(others).toHaveLength(1);
  });

  // Purpose: a line that finds nothing says when its entry has a planted fault, because the person who judges it must
  // look there first.
  it('names the planted fault of its entry when it finds none', () => {
    const { others } = judgeFindings(readFindings('p. 9 | locations/mill-2 | gm.text | x\np. 9 | locations/mill-3 | gm.text | x').findings, faults);
    expect(others.map(({ near }) => near.map(({ name }) => name))).toEqual([['the row'], []]);
  });

  // Purpose: the report's other sections name pages and hold tables too, and none of that is a finding.
  it('is told apart from the rest of the report', () => {
    const report = '# Report\n\nOn p. 9 the row is wrong.\n\n| Page | State |\n|---|---|\n| 9 | captured |\n\n| Page | Entry | Field | What is wrong |\n|---|---|---|---|\n\np. 9 | locations/mill-2 | hazards.row | the wrong row\n\nFindings: 1 · disagreements with the notes: 0\n';
    const { findings, counted } = readFindings(report);
    expect(findings.map(({ entry }) => entry)).toEqual(['mill-2']);
    expect(counted).toBe(1);
  });
});

describe('the score of a review', () => {
  const lineOf = ({ page, changes: [{ at }] }) => `p. ${page} | ${at.replace('.', ' | ')} | differs from the book`;
  const OTHER = 'p. 9 | locations/mill-1 | treasure | an eel too few';
  const report = (lines, count = lines.length) => `# Review\n\n${lines.join('\n')}\n\nFindings: ${count} · disagreements with the notes: 0\n`;
  let results;
  beforeEach(() => {
    results = join(root, 'results.md');
    copyFileSync(RESULTS, results);
    for (const folder of Object.values(folders)) {
      rmSync(join(folder, 'review.md'), { force: true });
      const facts = JSON.parse(readFileSync(join(folder, 'run.json'), 'utf8'));
      writeFileSync(join(folder, 'run.json'), JSON.stringify({ ...facts, date: '2026-12-23', session: 'by hand', models: { reviewer: 'model-a' } }));
    }
  });
  const scored = (kind, text, args = []) => {
    if (text !== null) writeFileSync(join(folders[kind], 'review.md'), text);
    return quietly(() => score([folders[kind], '--review', ...args], { results }));
  };

  // Purpose: a report with one line for each planted fault, in the words that the skill asks for, finds all 12.
  it('is 12 of 12 when each fault has its line', async () => {
    const { code, text } = await scored('faulty', report(FAULTS.map(lineOf)));
    expect(code).toBe(0);
    expect(text).toContain('Planted faults found: 12 of 12. One run');
    expect(text).toContain('Findings on nothing planted: 0');
  });

  // Purpose: the report names each fault that was missed, and lists each other finding for a person.
  it('names what was missed and what is for a person to judge', async () => {
    const { text } = await scored('faulty', report([...FAULTS.slice(2).map(lineOf), OTHER]));
    expect(text).toContain('Planted faults found: 10 of 12');
    expect(text.match(/^- NOT FOUND: .*/gm).map((line) => line.slice(13).split(' (page')[0])).toEqual(FAULTS.slice(0, 2).map(({ name }) => name));
    expect(text).toContain(`Findings on nothing planted: 1. A person judges each`);
    expect(text).toContain(`\n- ${OTHER}`);
  });

  // Purpose: on the clean packs nothing can be found, so each line is listed as a possible false finding, one that would
  // find a planted fault included.
  it('lists every line of a review of the clean packs', async () => {
    const { code, text } = await scored('clean', report([lineOf(FAULTS[0]), OTHER]));
    expect(code).toBe(0);
    expect(text).toContain('the clean ones');
    expect(text).not.toContain('Planted faults found');
    expect(text).toContain('Findings on nothing planted: 2');
  });

  // Purpose: a finding that was not written in the form would be lost unseen, so the score says that some are missing;
  // and a review of the clean packs with no finding is a good result, not an error.
  it('says when the report counts more findings than it lists', async () => {
    expect((await scored('faulty', report([OTHER], 3))).text).toContain('The report counts 3 findings and lists 1 ');
    const none = await scored('clean', report([]));
    expect(none.code).toBe(0);
    expect(none.text).toContain('Findings on nothing planted: 0');
  });

  // Purpose: a review that is not there, not finished, or without its lines has no score, and never 0 of 12.
  it.each([
    ['no report', null, 'There is no file at'],
    ['no last line', '# Review\n', 'the review is not finished'],
    ['no line in the form', report([], 4), 'counts 4 findings and lists none'],
  ])('is an error with %s', async (_what, text, words) => {
    const out = await scored('faulty', text);
    expect(out.code).toBe(1);
    expect(out.text).toContain(words);
    expect(out.text).not.toContain('of 12.');
  });

  // Purpose: packs that hold some of the faults were changed after they were laid out, so the count would mean nothing.
  it('is an error when the packs hold only some of the faults', async () => {
    const folder = join(root, 'some');
    mkdirSync(join(folder, 'packs'), { recursive: true });
    for (const [id, pack] of Object.entries(faultyPacks(FAULTS.slice(0, 5)))) writeFileSync(join(folder, 'packs', `${id}-1.0.pack.json`), JSON.stringify(pack));
    writeFileSync(join(folder, 'review.md'), report([]));
    const { code, text } = await quietly(() => score([folder, '--review'], { results }));
    expect(code).toBe(1);
    expect(text).toContain('hold 5 of the 12 planted faults');
  });

  // Purpose: with --save the row stands at the end of the reviewers' own table, one value in each of its columns, and
  // the table of the runs stays as it was.
  it('keeps a row in its own table', async () => {
    const before = readFileSync(results, 'utf8');
    await scored('faulty', report([...FAULTS.slice(2).map(lineOf), OTHER]), ['--save']);
    await scored('clean', report([OTHER]), ['--save']);
    const after = readFileSync(results, 'utf8');
    expect(after.startsWith(before.trimEnd())).toBe(true);
    const rows = after.slice(before.trimEnd().length).trim().split('\n');
    expect(rows).toEqual([
      expect.stringMatching(/^\| 2026-12-23 \| [0-9a-f]{8} \| [0-9a-f]{8}.* \| [0-9a-f]{12} \| reviewer model-a \| by hand \| faulty \| 10 of 12 \| 1 \|$/),
      expect.stringMatching(/ \| clean \| none planted \| 1 \|$/),
    ]);
    const head = before.split('\n').findLast((line) => line.startsWith('| Date'));
    expect(rows[0].split('|')).toHaveLength(head.split('|').length);
  });

  // Purpose: the records and another key belong to the score of a build; asked for here, they would do nothing unseen.
  it.each([['--records', '.'], ['--key', '.']])('refuses %s', async (...args) => {
    expect((await scored('clean', report([]), args)).code).toBe(2);
  });
});
