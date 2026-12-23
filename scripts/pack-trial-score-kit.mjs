// What the tests of `npm run pack:trial -- score` share (spec pack-creator-test-book, Testing Decisions; #1935, #1936):
// a folder for each test, with a "built" pair of packs in it made from the small invented right pair
// (scripts/fixtures/pack-trial/score/), scored as a person does it: by the step, read in its report.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, vi } from 'vitest';
import { run } from './pack-trial-score.mjs';

export const KEY = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pack-trial', 'score');
export const readKey = (name) => JSON.parse(readFileSync(join(KEY, name), 'utf8'));
export const byId = (list, id) => list.find((entry) => entry.id === id);

/** The checker is a program of its own, half a second a run: one test runs it, the others take this in its place. */
const check = () => ({ failed: false, lines: ['(not run in this test)'] });

/** Makes the folder before each test and removes it after; call it once in a test file. */
export function trialFolder() {
  const trial = { root: '' };
  beforeEach(() => {
    trial.root = mkdtempSync(join(tmpdir(), 'pack-trial-score-'));
    mkdirSync(join(trial.root, 'packs'));
  });
  afterEach(() => {
    rmSync(trial.root, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  /** Runs the step on the folder and gives { code, report, error }. */
  trial.scoreFolder = (key = KEY, words = [], given = {}) => {
    const said = { log: [], error: [] };
    const spies = Object.keys(said).map((way) => vi.spyOn(console, way).mockImplementation((text) => said[way].push(text)));
    const code = run([trial.root, '--key', key, ...words], { check, ...given });
    for (const spy of spies) spy.mockRestore();
    return { code, report: said.log.join('\n'), error: said.error.join('\n') };
  };

  trial.save = (name, pack) => writeFileSync(join(trial.root, 'packs', `${name}.pack.json`), JSON.stringify(pack));

  /**
   * Scores the right packs after `change(rules, tower)`, against right packs and an answer sheet that
   * `sheet(answers, { rules, tower })` may change first: { report, share, counts, wrong, missing, extra, notes, leaks }.
   */
  trial.score = (change = () => {}, sheet = null) => {
    const [rules, tower] = [readKey('1-sedge-rules.json'), readKey('2-reed-tower.json')];
    let key = KEY;
    if (sheet) {
      key = join(trial.root, 'key');
      mkdirSync(key, { recursive: true });
      const answers = readKey('answer-sheet.json');
      const right = { rules: readKey('1-sedge-rules.json'), tower: readKey('2-reed-tower.json') };
      sheet(answers, right);
      writeFileSync(join(key, 'answer-sheet.json'), JSON.stringify(answers));
      writeFileSync(join(key, '1.json'), JSON.stringify(right.rules));
      writeFileSync(join(key, '2.json'), JSON.stringify(right.tower));
    }
    const changed = change(rules, tower) ?? [rules, tower];
    trial.save('sedge', changed[0]);
    trial.save('tower', changed[1]);
    const { code, report, error } = trial.scoreFolder(key);
    if (code !== 0) throw new Error(error);
    const [, share, ...counts] = /^Build score: ([\d.]+)% \((\d+) right, (\d+) wrong, (\d+) missing, (\d+) extra\)/m.exec(report);
    const section = (title) => new RegExp(`\\n${title}[^\\n]*:\\n((?:.+\\n?)*)`).exec(`${report}\n`)?.[1].trimEnd() ?? '';
    return {
      report,
      share,
      counts: counts.map(Number),
      wrong: section('Wrong fields'),
      missing: section('Missing fields'),
      extra: section('Extra fields'),
      notes: section('Notes'),
      leaks: section('LEAKS').split('\n').filter((line) => line.startsWith('- ')),
    };
  };
  return trial;
}
