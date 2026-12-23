// The trial's results file, scripts/fixtures/pack-trial/results.md (spec pack-creator-test-book, TB4 and TB6; #1936,
// #1940): one table for the runs and one for the reviews, a row each, added only when `score --save` asks for it. How to
// read the rows, and which one counts, stands in the file.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isObject } from './pack-trial-score-shapes.mjs';

export const RESULTS = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pack-trial', 'results.md');
const HEAD = '| Date | Run | Skill | Book | Models | Started | Key opened | Leaks | Build score | Traps handled | Questions asked | Tokens |';
export const REVIEW_HEAD = '| Date | Review | Skill | Book | Models | Started | Packs | Planted faults found | Other findings |';

/** What a row says when the run did not tell. */
const NOT_KNOWN = 'not known';

/** A run's own mark, from its finished packs: the same packs, scored again, have the same one. */
export const runStamp = (packs) => {
  const hash = createHash('sha256');
  for (const { path } of packs) hash.update(readFileSync(path));
  return hash.digest('hex').slice(0, 8);
};

/** A value as the text of one cell: a line break or a bar would end it. */
const cell = (value) => (typeof value === 'string' && value.trim() !== '' ? value.replace(/\s+/g, ' ').replaceAll('|', '/').trim() : NOT_KNOWN);

const millions = (count) => `${(count / 1e6).toFixed(1)}M`;

/** What run.json must hold before a row is kept, and does not. */
export const missingFacts = (run) => ['date', 'skillCommit', 'bookStamp', 'session', 'models'].filter((name) => (name === 'models' ? Object.keys(run?.models ?? {}).length === 0 : cell(run?.[name]) === NOT_KNOWN));

/** The cells that both tables start with: when, which one, and what it was made with. */
function firstCells(run, stamp) {
  const models = isObject(run?.models) ? Object.entries(run.models).map(([role, model]) => `${role} ${model}`).join('; ') : null;
  return [cell(run?.date), stamp, cell(run?.skillCommit).replace(/^([0-9a-f]{8})[0-9a-f]+/, '$1'), cell(run?.bookStamp), cell(models), cell(run?.session)];
}

/**
 * The row of a run. `run`: its run.json, or null; `state`: 'valid' or 'not checked' (a void run gets no row);
 * `share`: the build score in words; `traps` and `questions`: [how many, of how many]; `tokens`: of usage-report.mjs.
 */
export function resultRow({ run, stamp, state, leaks, share, traps, questions, tokens }) {
  const cells = [
    ...firstCells(run, stamp),
    state === 'valid' ? 'no' : 'not checked',
    String(leaks),
    share,
    traps.join(' of '),
    questions.join(' of '),
    tokens ? `${millions(tokens.total.weight)} weighted, ${millions(tokens.total.output)} output` : NOT_KNOWN,
  ];
  return `| ${cells.join(' | ')} |`;
}

/** The row of a review: what scoreReview gives (pack-trial-score-review.mjs). */
export const reviewRow = ({ facts, stamp, packs, found, others }) => `| ${[...firstCells(facts, stamp), packs, found, String(others)].join(' | ')} |`;

/**
 * Adds a row at the end of the table that starts with `head`. Gives what happened: 'saved', 'there already', or why it
 * can't be.
 */
export function saveRow(file, row, head = HEAD) {
  if (!existsSync(file)) return `there is no file at ${file}`;
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const start = lines.indexOf(head);
  if (start < 0) return `${file} has no table that starts "${head}"`;
  const after = lines.findIndex((line, i) => i > start && !line.startsWith('|'));
  const end = after < 0 ? lines.length : after;
  if (lines[end - 1] === row) return 'there already';
  writeFileSync(file, lines.toSpliced(end, 0, row).join('\n'));
  return 'saved';
}
