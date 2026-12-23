// The trial's build score and its report (spec pack-creator-test-book, TB4 step 4; #1935), from the fields that
// pack-trial-score-compare.mjs judged. The score is right ÷ (right + wrong + missing + extra).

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

/** The build score's part of the report, as lines. */
export function scoreLines({ fields, unjudged, notes }) {
  const having = (verdict) => fields.filter((field) => field.verdict === verdict);
  const [wrong, missing, extra] = ['wrong', 'missing', 'extra'].map(having);
  const unjudgedLines = [...Map.groupBy(unjudged, (line) => line)].map(([line, some]) => `- Not judged: ${line.field}, ${some.length} times. ${line.why}`);
  return [
    `Build score: ${counted(countOf(fields))}, of ${fields.length} fields`,
    ...section('By role:', groups(fields, ({ role }) => role)),
    ...section('By kind:', groups(fields, ({ part }) => part)),
    ...section(`Wrong fields (${wrong.length}):`, wrong.flatMap(wrongLines)),
    ...section(`Missing fields (${missing.length}):`, lonelyLines(missing, 'right')),
    ...section(`Extra fields (${extra.length}):`, lonelyLines(extra, 'built')),
    ...section('Notes:', [...notes.map((note) => `- ${note}`), ...unjudgedLines]),
  ];
}
