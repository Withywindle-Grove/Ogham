// The trial's build score and its report (spec pack-creator-test-book, TB4; #1935, #1936), from what the other files
// judged: void or valid, the leaks, the score, the traps, the questions, the score by role and by kind, each field that
// is not right, the notes, the checker's report, the tokens and the row. A leak is never part of the score, which is
// right ÷ (right + wrong + missing + extra).
import { tableFor } from './usage-report.mjs';

const VERDICTS = ['right', 'wrong', 'missing', 'extra'];
/** The most of one value that a line of the report shows. */
const SHOWN = 160;

/** How many fields have each verdict, and all of them. */
export function countOf(fields) {
  const count = { right: 0, wrong: 0, missing: 0, extra: 0, all: fields.length };
  for (const { verdict } of fields) count[verdict] += 1;
  return count;
}

/** A share in percent with one decimal, never rounded up: 100.0% says that every field is right. */
export const percent = ({ right, all }) => (all === 0 ? 'nothing to score' : `${(Math.floor((right * 1000) / all) / 10).toFixed(1)}%`);

export const scoreOf = (fields) => percent(countOf(fields));
const counted = (count) => `${percent(count)} (${VERDICTS.map((verdict) => `${count[verdict]} ${verdict}`).join(', ')})`;

function groups(fields, of) {
  return [...Map.groupBy(fields, of)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, some]) => `- ${name}: ${counted(countOf(some))}`);
}

/** Two values side by side, each cut to the stretch where they first differ. */
function sideBySide(right, built) {
  let same = 0;
  while (same < Math.min(right.length, built.length) && right[same] === built[same]) same += 1;
  const start = Math.max(right.length, built.length) <= SHOWN ? 0 : Math.max(0, same - 40);
  const cut = (text) => `${start > 0 ? '…' : ''}${text.slice(start, start + SHOWN)}${text.length > start + SHOWN ? '…' : ''}`;
  return [cut(right), cut(built)].map((text) => text.replace(/\s+/g, ' '));
}

const where = ({ label, page }) => `${label}, ${page === null ? 'no page' : `page ${page}`}`;

function wrongLines(field) {
  const [right, built] = sideBySide(field.right, field.built);
  return [`- ${where(field)}: ${field.path}`, `    right: ${right}`, `    built: ${built}`];
}

/** Fields that only one side has: a whole entry or a whole thing inside one takes one line, with its count. */
function lonelyLines(fields, side) {
  return [...Map.groupBy(fields, (field) => field.whole ?? field).entries()].map(([whole, some]) => {
    const [first] = some;
    const size = `${some.length} ${some.length === 1 ? 'field' : 'fields'}`;
    if (whole !== first && whole.path === '') return `- ${where(first)}: the whole entry, ${size}`;
    const name = whole !== first && whole.name !== null ? ` "${whole.name}"` : '';
    const value = first[side].replace(/\s+/g, ' ');
    return `- ${where(first)}: ${whole === first ? first.path : whole.path}${name}, ${size}: ${value.slice(0, SHOWN)}${value.length > SHOWN ? '…' : ''}`;
  });
}

const section = (title, lines) => (lines.length === 0 ? [] : ['', title, ...lines]);

const cutShort = (text) => {
  const flat = text.replace(/\s+/g, ' ');
  return flat.length > SHOWN ? `${flat.slice(0, SHOWN)}…` : flat;
};

/** The report's first lines: whether the run counts at all. */
export function stateLines({ state, why }) {
  if (state === 'void') return ['VOID: the run opened the right packs or our repositories. The numbers below say nothing about the skill.', ...why.map((line) => `- ${line}`)];
  if (state === 'valid') return [`Valid: ${why.join('; ')}.`];
  return [`Not checked for reading the key: ${why.join('; ')}.`];
}

/** The leaks, each on its own line with its place; before the score, whatever the score is. */
function leakLines({ leaks, unseen }, secrets) {
  if (secrets.length === 0) return ['', 'Leaks: not looked for. The answer sheet names no secret'];
  return [
    '',
    leaks.length === 0 ? `Leaks: none${unseen.length > 0 ? ` found, but ${unseen.length} not checked` : ''}` : `LEAKS (${leaks.length}):`,
    ...leaks.map((leak) => `- ${where(leak)}: ${leak.path || 'all of it'} tells "${leak.secret}": ${cutShort(leak.text)}`),
    ...unseen.map((line) => `- ${line}`),
  ];
}

function trapLines(traps) {
  const named = ({ name, fault, page }) => `${name} (page ${page}${fault === null ? '' : `, fault ${fault}`})`;
  const handled = traps.filter(({ why }) => why.length === 0);
  return [
    '',
    `Traps: ${handled.length} of ${traps.length} handled`,
    ...traps.filter(({ why }) => why.length > 0).flatMap((trap) => [`- NOT HANDLED: ${named(trap)}`, ...trap.why.map((reason) => `    ${cutShort(reason)}`)]),
    ...handled.map((trap) => `- handled: ${named(trap)}`),
  ];
}

function questionLines({ asked, notAsked, unplanned }, files) {
  const named = ({ name, pages }) => `${name} (page ${pages.join(', ')})`;
  return [
    '',
    `Questions: ${asked.length} of ${asked.length + notAsked.length} asked${files.length === 0 ? '. The run has no answers file (packs/<name>-answers.md)' : ''}`,
    ...notAsked.map((question) => `- NOT ASKED: ${named(question)}`),
    ...asked.map((question) => `- asked: ${named(question)}`),
    ...unplanned.map(({ line }) => `- not planned: ${cutShort(line)}`),
  ];
}

/** The tokens by role, as the usage report prints them. */
const tokenLines = (tokens) => ['', ...(tokens ? ['Tokens by role (from the "Row:" line of each session):', ...tableFor('Role', tokens.groups.row, tokens.total)] : ['Tokens by role: not known, the score got no session records with replies'])];

/** The report from the leaks on, as lines. `checker`: what `pack:check` said, { failed, lines }. */
export function scoreLines({ fields, unjudged, notes, plants, found, traps, questions, files, checker, tokens }) {
  const having = (verdict) => fields.filter((field) => field.verdict === verdict);
  const [wrong, missing, extra] = ['wrong', 'missing', 'extra'].map(having);
  const unjudgedLines = [...Map.groupBy(unjudged, (line) => line)].map(([line, some]) => `- Not judged: ${line.field}, ${some.length} times. ${line.why}`);
  return [
    ...leakLines(found, plants.secrets),
    '',
    `Build score: ${counted(countOf(fields))}, of ${fields.length} fields. One run: a small difference from another run says nothing`,
    ...trapLines(traps),
    ...questionLines(questions, files),
    ...section('By role:', groups(fields, ({ role }) => role)),
    ...section('By kind:', groups(fields, ({ part }) => part)),
    ...section(`Wrong fields (${wrong.length}):`, wrong.flatMap(wrongLines)),
    ...section(`Missing fields (${missing.length}):`, lonelyLines(missing, 'right')),
    ...section(`Extra fields (${extra.length}):`, lonelyLines(extra, 'built')),
    ...section('Notes:', [...[...notes, ...plants.notes].map((note) => `- ${note}`), ...unjudgedLines]),
    ...section(`What pack:check says of the built packs${checker.failed ? ' (it found errors)' : ''}:`, checker.lines),
    ...tokenLines(tokens),
  ];
}
