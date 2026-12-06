// A patch into a list (ZS-T1, ruled by the driver 2026-12-04; docs/specs/zine-rebuild.md, the format table): a path
// may name one member of a list by `id` or `name` (`abilities[name=Read old script].fromLevel`), set only; a change's
// value `{ "append": <value> }` adds to a list of the matched entry and `{ "remove": [ … ] }` takes members out, each
// named by its id, else its name, else its value (07 ZS-T1; a single word or number is read as a list of one). These forms replace "a patch never sets into a list" (of-14) for themselves only.
//   pathSteps / plainPath: a path's steps, a dot inside brackets kept in its step; the path with each member step
//     written as its list alone, for the checks every path gets (a forbidden or empty step, pf-19).
//   isListForm: whether a change is one of these forms (a member path, or an append or remove).
//   listFormNotes: one file alone, a malformed form (a bracket that isn't `[id=…]` or `[name=…]`, an append or remove
//     written with something else). A member reached by a delta, a multiplier or null is an error (memberChangeErrors):
//     the app changes nothing there (cl-3, #607).
//   listFormLines: each well-formed one, listed (not a fault), so a slip of the pen shows; the app applies them (cl-3).
// Whether the member is found in the pack a patch reaches is the stack's check (ticket #587; a remove's too, #607). Used by
// scripts/pack-option-gates.mjs and scripts/check-pack.mjs; tested in scripts/pack-zine-shapes.test.mjs (invented packs).

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isWordOrNumber = (value) => isText(value) || (typeof value === 'number' && Number.isFinite(value));

/** What a remove names: a non-empty list of words or numbers, or one word or number; null when it is neither. */
const removed = (value) => (isWordOrNumber(value) ? [value] : Array.isArray(value) && value.length > 0 && value.every(isWordOrNumber) ? value : null);

/** A member step: `<list>[id=<id>]` or `<list>[name=<name>]`. */
const MEMBER = /^([^[\]]+)\[(id|name)=([^\]]+)\]$/;

/** A path's steps: split at each dot outside brackets, so a name with a dot stays one step. */
export function pathSteps(path) {
  const steps = [];
  let depth = 0;
  let step = '';
  for (const ch of path) {
    if (ch === '[') depth += 1;
    if (ch === ']') depth -= 1;
    if (ch === '.' && depth === 0) {
      steps.push(step);
      step = '';
    } else step += ch;
  }
  return [...steps, step];
}

/** One step read as a member, or null when it names no member. */
export function memberStep(step) {
  const found = MEMBER.exec(step.trim());
  return found && isText(found[3]) ? { list: found[1].trim(), key: found[2], value: found[3].trim() } : null;
}

const hasBracket = (step) => step.includes('[') || step.includes(']');

/** Whether a path names a list member (well formed or not): a step with a bracket. */
export const namesMember = (path) => pathSteps(path).some(hasBracket);

/** The path with each member step written as its list alone ("abilities[name=X].level" → "abilities.level"). */
export const plainPath = (path) => pathSteps(path).map((step) => memberStep(step)?.list ?? step).join('.');

/** Whether a change's value appends to or removes from a list. */
export const isListOp = (value) => isObject(value) && ('append' in value || 'remove' in value);

/** Whether a change is a patch into a list (ZS-T1): a member path, or an append or remove. */
export const isListForm = (path, value) => namesMember(path) || isListOp(value);

const patchesOf = (file) => (isObject(file) && Array.isArray(file.patches) ? file.patches : []);
const isDeltaOrTimes = (value) => isObject(value) && ('delta' in value || 'times' in value);

/** The notes on a pack's malformed patches into a list (one file alone). */
export function listFormNotes(file) {
  const notes = [];
  patchesOf(file).forEach((patch, i) => {
    if (!isObject(patch) || !isObject(patch.change)) return;
    for (const [path, value] of Object.entries(patch.change)) {
      const where = `patches #${i + 1}: change "${path}"`;
      if (namesMember(path)) {
        for (const step of pathSteps(path).filter(hasBracket).filter((s) => !memberStep(s))) {
          notes.push(`${where}: "${step}" should name a list member as <list>[id=<id>] or <list>[name=<name>] (ZS-T1).`);
        }
      }
      if (!isListOp(value)) continue;
      const others = Object.keys(value).filter((k) => k !== 'append' && k !== 'remove');
      if ('append' in value && 'remove' in value) notes.push(`${where}: has both append and remove; keep one (or write two patches).`);
      if (others.length > 0) notes.push(`${where}: ${'append' in value ? 'append' : 'remove'} stands alone; ${others.join(', ')} beside it isn't read.`);
      if ('append' in value && (value.append === null || value.append === undefined)) notes.push(`${where}: append needs the value to add to the list.`);
      if ('remove' in value && !removed(value.remove)) notes.push(`${where}: remove should list what it takes out: ["<id>", …], each an id, a name, a word or a number.`);
    }
  });
  return notes;
}

/**
 * Errors, one file alone: a list member reached by a delta, a multiplier or null (ZS-T1: set only). The app changes
 * nothing there (cl-3, #607).
 */
export function memberChangeErrors(file) {
  const errors = [];
  patchesOf(file).forEach((patch, i) => {
    if (!isObject(patch) || !isObject(patch.change)) return;
    for (const [path, value] of Object.entries(patch.change)) {
      if (!namesMember(path) || !(value === null || isDeltaOrTimes(value))) continue;
      errors.push(`patches #${i + 1}: change "${path}": a list member is reached by a set, an append or a remove only, not by ${value === null ? 'null' : 'delta' in value ? 'a delta' : 'a multiplier'}, so the app changes nothing there (ZS-T1).`);
    }
  });
  return errors;
}

/** What a remove names, for the stack's check: its words and numbers, or null when it is malformed. */
export const removedNames = (value) => (isListOp(value) && 'remove' in value && !('append' in value) ? removed(value.remove) : null);

/** A value for a line, short. */
const shown = (value) => (isText(value) ? `"${value.trim()}"` : isObject(value) && isText(value.id) ? `"${value.id.trim()}"` : isObject(value) && isText(value.name) ? `"${value.name.trim()}"` : JSON.stringify(value));

/** Each well-formed patch into a list, one line each, for the checker's list (not a fault). */
export function listFormLines(file) {
  const lines = [];
  patchesOf(file).forEach((patch, i) => {
    if (!isObject(patch) || !isObject(patch.change)) return;
    const ids = isObject(patch.match) && Array.isArray(patch.match.ids) ? ` on ${patch.match.ids.filter(isText).join(', ')}` : '';
    for (const [path, value] of Object.entries(patch.change)) {
      if (!isListForm(path, value)) continue;
      const steps = pathSteps(path);
      if (steps.some((s) => hasBracket(s) && !memberStep(s))) continue;
      const members = steps.map(memberStep).filter(Boolean).map((m) => `the "${m.list}" member with ${m.key} "${m.value}"`);
      const reach = members.length > 0 ? ` (${members.join(', then ')})` : '';
      const what = isListOp(value) ? ('append' in value ? `appends ${shown(value.append)} to ${plainPath(path)}` : `removes ${removed(value.remove)?.map(shown).join(', ') ?? shown(value.remove)} from ${plainPath(path)}`) : `sets ${plainPath(path)}`;
      lines.push(`patches #${i + 1}${ids}: ${what}${reach}.`);
    }
  });
  return lines;
}
