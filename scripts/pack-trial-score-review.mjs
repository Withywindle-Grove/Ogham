// `npm run pack:trial -- score <folder> --review [--save]` (spec pack-creator-test-book, TB6; #1940): counts how many of
// the planted faults a reviewer found, from the report in the folder's review.md. It reads the report's own line for
// each finding, "p. 9 | locations/mill-2 | hazards[Sawn boards].row | what is wrong" (the skill's roles/reviewer.md).
// A line finds a fault when it names the fault's entry and its field, or its entry and its page with a field of the
// same group (the first step of the path: hazards, travel), but not in another member of that group. A member goes by
// its id, its name or, for a way's times, the mode's. Every other line is printed for a person to judge.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FAULTS, countFaults, faultyPacks } from './pack-trial-faults.mjs';
import { readReviewed } from './pack-trial-prepare-review.mjs';
import { NoScore, readRun } from './pack-trial-score-read.mjs';
import { picksOf } from './pack-trial-score-select.mjs';
import { own } from './pack-trial-score-shapes.mjs';
import { readSelector } from './pack-trial-score-sheet.mjs';

/** A line of the report that is a finding: a printed page, then three cells or more. A list mark or a quote may stand round it. */
const FINDING = /^[\s>*|-]*(?:\d+[.)]\s+)?`?(?:\*\*)?(?:pp?\.|pages?)\s*(\d[\d\s,–-]*?)(?:\*\*)?\s*\|([^|]*)\|([^|]*)\|/i;
const COUNT = /^\W*Findings:\W*(\d+)/gim;

const plain = (text) => text.replace(/[`*]/g, '').trim();

/** "9, 11" or "9-11" as the pages it names. */
function pagesOf(text) {
  return text.split(',').flatMap((part) => {
    const [from, to = from] = part.split(/[–-]/).map((page) => Number(page.trim()));
    return Array.from({ length: Math.min(Math.max(to - from + 1, 1), 20) }, (_, i) => from + i);
  });
}

/** An entry as the reviewer wrote it, without its pack ("mire-rules:") and its kind ("locations/"). */
const entryIn = (text) => plain(text).replace(/^[^/]*\//, '').replace(/^[^:\s]+:/, '').toLowerCase();

/** A field's path as steps, { name, member }; a member given by its number names no member. Null for words that are no path. */
function stepsOf(text) {
  const path = readSelector(`part/entry.${plain(text)}`)?.path;
  return path?.map(({ name, member }) => ({ name, member: /^\d+$/.test(member ?? '') ? null : member })) ?? null;
}

/**
 * A changed field, { entry, path }, each step with every name its member goes by in these packs (`members`): the skill
 * lets a reviewer write "a list's member by its name or id".
 */
function changedField(packs, at) {
  const { part, entry, path } = readSelector(at);
  let holders = packs.flatMap((pack) => (pack[part] ?? []).filter(({ id }) => id === entry));
  const steps = path.map(({ name, member }) => {
    const inside = holders.flatMap((holder) => own(holder, name) ?? []);
    const namesOf = (value) => [...picksOf(value), own(value, 'by')].filter((one) => typeof one === 'string');
    holders = member === null ? inside : inside.filter((value) => namesOf(value).includes(member));
    return { name, member, members: member === null ? [] : [member, ...holders.flatMap(namesOf)].map((one) => one.toLowerCase()) };
  });
  return { entry, path: steps };
}

/** Whether a finding's step can be a changed one: the same name, and not another member. */
const alike = (step, changed) => step.name === changed.name && (step.member === null || changed.member === null || changed.members.includes(step.member.toLowerCase()));

/** Whether a finding's path is the changed field: the whole path, a thing inside it, or the end of the path alone ("row"). */
function namesField(steps, changed) {
  if (steps.length >= changed.length) return changed.every((step, i) => alike(steps[i], step));
  return steps.every((step, i) => alike(step, changed.at(i - steps.length)));
}

/** Whether two paths start in the same group ("hazards"), and not in two different members of it. */
function sameGroup(steps, changed) {
  const apart = steps.findIndex((step, i) => step.name !== changed[i]?.name);
  return apart !== 0 && steps.slice(0, apart < 0 ? steps.length : apart).every((step, i) => alike(step, changed[i]));
}

/** The findings of a report, and what its last line counts. */
export function readFindings(text) {
  const findings = text.split(/\r?\n/).flatMap((line) => {
    const [, pages, entry, field] = FINDING.exec(line) ?? [];
    return pages === undefined ? [] : [{ line: plain(line.replace(/^[\s>*|-]*/, '')), pages: pagesOf(pages), entry: entryIn(entry), steps: stepsOf(field) }];
  });
  // The last such line: a summary may count too.
  const count = [...text.matchAll(COUNT)].at(-1);
  return { findings, counted: count ? Number(count[1]) : null };
}

/** Each planted fault with the lines that find it, and the lines that find none, each with the faults of its entry. */
export function judgeFindings(findings, faults = FAULTS) {
  const packs = Object.values(faultyPacks([]));
  const places = faults.map(({ page, changes }) => ({ page, changes: changes.map(({ at }) => changedField(packs, at)) }));
  const isAt = (finding, { entry }) => finding.entry === entry.toLowerCase();
  const finds = (finding, { page, changes }) =>
    finding.steps !== null && changes.some((change) => isAt(finding, change) && (namesField(finding.steps, change.path) || (finding.pages.includes(page) && sameGroup(finding.steps, change.path))));
  return {
    faults: faults.map((fault, i) => ({ ...fault, by: findings.filter((finding) => finds(finding, places[i])) })),
    others: findings.filter((finding) => !places.some((place) => finds(finding, place))).map((finding) => ({ ...finding, near: faults.filter((_, i) => places[i].changes.some((change) => isAt(finding, change))) })),
  };
}

/** What a review's folder holds: whether its packs are the faulty ones, and the findings. */
function readReview(folder) {
  const path = join(folder, 'review.md');
  if (!existsSync(path)) throw new NoScore(`There is no file at ${path}.`);
  const text = readFileSync(path, 'utf8');
  const { findings, counted } = readFindings(text);
  if (counted === null) throw new NoScore(`${path} has no line "Findings: <how many>", so the review is not finished.`);
  if (counted > 0 && findings.length === 0) throw new NoScore(`${path} counts ${counted} findings and lists none as "p. <page> | <kind>/<id> | <field> | <what is wrong>".`);
  const present = countFaults(readReviewed(folder));
  if (present > 0 && present < FAULTS.length) throw new NoScore(`The packs in ${folder} hold ${present} of the ${FAULTS.length} planted faults. Either they were changed, or the list of faults was: prepare a new folder.`);
  return { stamp: createHash('sha256').update(text).digest('hex').slice(0, 8), faulty: present > 0, findings, counted };
}

const counts = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** The review of a folder, scored: { report, row }, as lines and as the values of a row. */
export function scoreReview(folder) {
  const { stamp, faulty, findings, counted } = readReview(folder);
  const { faults, others } = faulty ? judgeFindings(findings) : { faults: [], others: findings.map((finding) => ({ ...finding, near: [] })) };
  const found = faults.filter(({ by }) => by.length > 0);
  const named = ({ name, page, changes }) => `${name} (page ${page}, ${changes.map(({ at }) => at).join(' and ')})`;
  const report = [
    `The review: ${folder}`,
    faulty ? `Planted faults found: ${found.length} of ${faults.length}. One run: another run of the same reviewer can differ` : 'The packs of this review are the clean ones: no fault is planted in them',
    ...(counted === findings.length ? [] : [`The report counts ${counts(counted, 'finding', 'findings')} and lists ${findings.length} in the form that can be read. Read the report for the others`]),
    ...faults.filter(({ by }) => by.length === 0).map((fault) => `- NOT FOUND: ${named(fault)}`),
    ...found.flatMap((fault) => [`- found: ${named(fault)}`, ...fault.by.map(({ line }) => `    ${line}`)]),
    '',
    `Findings on nothing planted: ${others.length}${others.length > 0 ? '. A person judges each: a false finding, or a true fault of the right packs, which is then fixed' : ''}`,
    ...others.flatMap(({ line, near }) => [`- ${line}`, ...near.map(({ name }) => `    the same entry as "${name}": is it that one?`)]),
  ];
  return { report, stamp, packs: faulty ? 'faulty' : 'clean', found: faulty ? `${found.length} of ${faults.length}` : 'none planted', others: others.length, facts: readRun(folder) };
}
