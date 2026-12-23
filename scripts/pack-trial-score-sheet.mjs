// The answer sheet of the trial's score (spec pack-creator-test-book, TB2; #1935): `answer-sheet.json` in the key's
// folder. This file reads its two parts for the build score; the other four (what players read, the secrets, the traps
// and the questions) are in pack-trial-score-plants.mjs:
//
//   "fields": [ { "field": "<which field>", "judge": "<how>", "values"?: […], "value"?: …, "why": "<the reason>" } ]
//   "roles":  { "<role>": ["<which field>", …], "<role>": "others" }
//
// <which field>: `<part>`, `<part>.<path>`, `<part>/<entry id of the key>` or `<part>/<entry id>.<path>`. `<part>` is a
//   list of the pack file ("locations"), "pack" for everything outside the lists ("pack.meta.name"), or "*" for every
//   part. A path leaves out a list's positions ("gm.text.blocks.p"); `[…]` after a name picks one member of a list by its
//   id or its printed name ("hazards[Loose stair].effect"). "own words", "not judged" and "equal" cover everything
//   under the field they name; the others, that field alone. The narrowest line wins: one with an entry before one
//   without, then the longer path, then the later line.
//
// <how>, for a field that is not simply "equal":
//   "one of"         the key's own value and each of `values` is right; null among them: leaving the field out is right.
//                    On an entry's name it also widens the match by name
//   "own words"      the pack's own words: right when both packs have some, whatever they say
//   "not judged"     counted nowhere; the report gives its reason
//   "any order"      a list whose order says nothing
//   "left out means" a pack that leaves the field out says `value`
//   "equal"          the plain comparison, for one entry or member where a line for all of them says something else;
//                    and for an `id` that the format fixes, which is otherwise judged as there or not there
import { readPlants } from './pack-trial-score-plants.mjs';
import { entriesById } from './pack-trial-score-select.mjs';
import { isObject } from './pack-trial-score-shapes.mjs';

const JUDGES = new Set(['one of', 'own words', 'not judged', 'any order', 'left out means', 'equal']);
const OTHERS = 'others';
/** The judges that speak of one field alone, not of what is under it. */
const FIELD_ALONE = new Set(['one of', 'any order', 'left out means']);

/** "locations/rt-3.hazards[Loose stair].effect" as { part, entry, path: [{ name, member }] }; throws when unreadable. */
export function readSelector(text) {
  const [, part, entry, rest] = /^([^./[\]]+)(?:\/([^./[\]]+))?(?:\.(.+))?$/.exec(text ?? '') ?? [];
  const path = [];
  const steps = /([^.[\]]+)(?:\[([^\]]+)\])?(\.|$)/y;
  while (rest && steps.lastIndex < rest.length) {
    const step = steps.exec(rest);
    if (!step) return null;
    path.push({ name: step[1], member: step[2] ?? null });
  }
  return part ? { part, entry: entry ?? null, path } : null;
}

/** Whether a selector names a field, or a thing that the field is in. */
export const covers = (selector, part, entry, path) =>
  (selector.part === '*' || selector.part === part) &&
  (selector.entry === null || selector.entry === entry) &&
  selector.path.length <= path.length &&
  selector.path.every(({ name, member }, i) => name === path[i].name && (member === null || path[i].members.includes(member)));

const narrowness = ({ part, entry, path }) => (entry === null ? 0 : 1000) + path.length * 3 + path.filter((step) => step.member !== null).length + (part === '*' ? 0 : 1);

/** The narrowest of the lines (the later one of two alike) that covers a field, or null. */
function narrowest(lines, part, entry, path) {
  let best = null;
  for (const line of lines) {
    if (covers(line.selector, part, entry, path) && (!best || narrowness(line.selector) >= narrowness(best.selector))) best = line;
  }
  return best;
}

/**
 * The answer sheet, ready to ask, or its faults: { ok, sheet } or { ok: false, faults }. A line that names an entry which
 * the right packs do not have would judge nothing, unseen, so it is a fault.
 */
export function readSheet(file, keyPacks) {
  const faults = [];
  const entryIds = entriesById(keyPacks);
  const select = (text, where) => {
    const selector = typeof text === 'string' ? readSelector(text) : null;
    if (!selector) faults.push(`${where}: ${JSON.stringify(text)} names no field`);
    else if (selector.entry !== null && !entryIds.has(`${selector.part}/${selector.entry}`)) faults.push(`${where}: the right packs have no ${selector.part}/${selector.entry}`);
    return selector ?? { part: '', entry: null, path: [] };
  };
  const rules = (Array.isArray(file.fields) ? file.fields : []).map((line, i) => {
    const where = `fields, line ${i + 1}`;
    if (!isObject(line)) {
      faults.push(`${where}: not an object`);
      return null;
    }
    if (!JUDGES.has(line.judge)) faults.push(`${where}: "judge" is none of ${[...JUDGES].join(', ')}`);
    if (line.judge === 'one of' && !Array.isArray(line.values)) faults.push(`${where}: "one of" needs a list of "values"`);
    if (line.judge === 'left out means' && line.value === undefined) faults.push(`${where}: "left out means" needs a "value"`);
    if (line.judge !== 'equal' && !(typeof line.why === 'string' && line.why.trim())) faults.push(`${where}: give the reason in "why"`);
    return { ...line, selector: select(line.field, where) };
  });
  const roles = [];
  let others = null;
  for (const [role, fields] of Object.entries(isObject(file.roles) ? file.roles : {})) {
    if (fields === OTHERS) others = role;
    else for (const field of [fields].flat()) roles.push({ role, selector: select(field, `roles, ${role}`) });
  }
  if (others === null) faults.push(`roles: one role must have "${OTHERS}", for each kind that no role names`);
  const read = readPlants(file, keyPacks, readSelector);
  faults.push(...(read.faults ?? []));
  if (faults.length > 0) return { ok: false, faults };
  return {
    ok: true,
    sheet: {
      plants: read.plants,
      /**
       * The line that judges a field of the key's entry (`entry`: its id, null for an entry only the build has).
       * `member`: the path ends at a member of a list, not at the list.
       */
      ruleFor: (part, entry, path, member = false) =>
        narrowest(
          rules.filter(({ judge, selector }) => !FIELD_ALONE.has(judge) || (selector.path.length === path.length && (!member || selector.path.at(-1)?.member !== null))),
          part,
          entry,
          path,
        ),
      roleOf: (part, entry, path) => narrowest(roles, part, entry, path)?.role ?? others,
    },
  };
}
