// The answer sheet's other four parts (spec pack-creator-test-book, TB2; #1936): what players can read, and the
// secrets, the traps and the questions that the test book holds on purpose. Each part is a list and must be there; an
// empty one says that the book has none. `<which field>` is that of pack-trial-score-sheet.mjs, <words> that of
// pack-trial-score-words.mjs, and an <entry> is "<part>/<id of the right packs>".
//
//   "playerFields": [ { "field": "<part>.<path>", "when"?: <marks>, "unless"?: <marks>, "unlessEntry"?: <marks>,
//                       "keyHasNone"?: "<why>" } ]
//     Everything in the field is read too. The line names no entry and no member of a list: it is asked of every entry
//     of the build. The step "**" stands for any steps, none too ("*.**.id": every id). A line with no path
//     ("images") says that the whole entry goes to players. <marks>: { "<field>": <value, or a list of them> }, asked of
//     the thing that the line names, or of the thing that holds a plain value; null: the field is left out; a field
//     that is a list has the value when one member is it. "when" asks for every mark, "unless" for none;
//     "unlessEntry" is "unless", asked of the whole entry (a hidden way: nothing in it goes to players).
//     A line that finds nothing in the right packs is a fault, unless "keyHasNone" says why they have none.
//   "secrets":   [ { "name", "words"?: <words>, "entries"?: [<entry>], "about"?: [<about>],
//                    "also"?: [ "<part>.<path>" ] } ]   what players must never get: words that tell it, and entries that
//     no field of a player may lead to and that may not go to players whole. "about": words that tell it only in one
//     place. { "entry": <entry>, "words" }: in that entry and, for a person, where a player's field leads to them.
//     { "pack": "<id>", "except"?: [<entry>], "words" }: anywhere in that pack but in those entries.
//     "also": more fields that this secret may not stand in, though other secrets may (a hoard is shown when it is found)
//   "traps":     [ { "name", "fault"?: <the plan's fault number>, "page", "entry": <entry>, "tests": [<test>] } ]
//     Handled: the build has the entry, and every test holds. A test is one of:
//       { "right": "<which field>" }                 the score finds the field right, with all that is in it
//       { "leftOut": "<which field>" }               the right packs leave the field out, and so does the build
//       { "says": <words>, "in": "<which field>" }   the build's field says it
//       { "saysNot": <words>, "in": "<which field>" }
//       { "notForPlayers": <words> }                 no field that players read says it, wherever it is
//       { "none": "<part>", "named"?: <words>, "to"?: <entry>, "unless"?: <marks> }
//                                                    no entry of the part has such a name, or leads to the entry
//   "questions": [ { "name", "page": <page, or a list>, "words": <words> } ]   what a careful builder must ask
import { entriesById, selectFrom } from './pack-trial-score-select.mjs';
import { isEmpty, isObject, own } from './pack-trial-score-shapes.mjs';
import { holds, isPhrase, isWords, textsIn } from './pack-trial-score-words.mjs';

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isPage = (value) => Number.isInteger(value) && value > 0;
const ANY_STEPS = '**';

/** Whether a thing has one mark of <marks>. */
const hasMark = (thing, [field, wanted]) => {
  const has = isEmpty(own(thing, field)) ? [null] : [own(thing, field)].flat();
  return [wanted].flat().some((value) => has.includes(value));
};
/** Whether a thing passes a line's "when" and "unless". */
export const passes = (thing, { when = {}, unless = {} }) => Object.entries(when).every((mark) => hasMark(thing, mark)) && !Object.entries(unless).some((mark) => hasMark(thing, mark));

/** Whether the steps of a line, "**" among them, are exactly this path. */
function isPath(steps, path) {
  if (steps.length === 0) return path.length === 0;
  const [first, ...rest] = steps;
  if (first === ANY_STEPS) return isPath(rest, path) || (path.length > 0 && isPath(steps, path.slice(1)));
  return path.length > 0 && first === path[0] && isPath(rest, path.slice(1));
}
/** Whether a line of "playerFields" opens a value of an entry to players. */
export const opensTo = (line, part, path, thing, entry = null) =>
  (line.part === '*' || line.part === part) && isPath(line.steps, path) && passes(thing, line) && passes(entry, { unless: line.unlessEntry });

/** Every text of the packs: what a phrase of the sheet is looked for in. */
const allTexts = (packs) => packs.flatMap(({ entries }) => entries.flatMap((entry) => [...textsIn(entry.value)]));

/**
 * The four parts, ready to ask: { plants } or { faults }. `readSelector` reads <which field>. `plants.notes` names each
 * phrase that the right packs never say: it finds nothing when it is misspelt, and nobody would see it.
 */
export function readPlants(file, keyPacks, readSelector) {
  const faults = [];
  const right = selectFrom(keyPacks);
  const entries = entriesById(keyPacks);
  const texts = allTexts(keyPacks);

  /** One part's lines, each checked for names it does not know, so that a misspelt one is not passed over. */
  const linesOf = (part, names, read) => {
    if (!Array.isArray(file[part])) {
      faults.push(`${part}: there is no such list. Write [] when the book has none`);
      return [];
    }
    return file[part].map((line, i) => {
      const where = `${part}, ${isText(line?.name) ? `"${line.name}"` : `line ${i + 1}`}`;
      if (!isObject(line)) return faults.push(`${where}: not an object`);
      const unknown = Object.keys(line).filter((name) => !names.includes(name));
      if (unknown.length > 0) faults.push(`${where}: does not know ${unknown.map((name) => `"${name}"`).join(', ')}`);
      if (names.includes('name') && !isText(line.name)) faults.push(`${where}: give it a "name"`);
      return read(line, where);
    });
  };
  const words = (value, where, name) => isWords(value) || faults.push(`${where}: "${name}" must be a list of phrases`);
  const marks = (value, where) => value === undefined || isObject(value) || faults.push(`${where}: "when" and "unless" are { "<field>": <value> }`);
  const entry = (name, where) => entries.has(name) || faults.push(`${where}: the right packs have no ${name}`);
  /** <which field>, of an entry that is there; `there`: the right packs must have the field. */
  const field = (text, where, there = true) => {
    const selector = typeof text === 'string' ? readSelector(text) : null;
    if (!selector) faults.push(`${where}: ${JSON.stringify(text)} names no field`);
    else if (selector.entry === null || entry(`${selector.part}/${selector.entry}`, where) === true) {
      if (there && right.at(selector).length === 0) faults.push(`${where}: the right packs have nothing at ${text}`);
      return selector;
    }
    return null;
  };

  const playerFields = linesOf('playerFields', ['field', 'when', 'unless', 'unlessEntry', 'keyHasNone'], (line, where) => {
    for (const some of [line.when, line.unless, line.unlessEntry]) marks(some, where);
    const selector = typeof line.field === 'string' ? readSelector(line.field) : null;
    if (!selector) return faults.push(`${where}: ${JSON.stringify(line.field)} names no field`);
    if (selector.entry !== null || selector.path.some(({ member }) => member !== null)) return faults.push(`${where}: ${line.field} names one entry or one member; players read a field on every entry`);
    const read = { ...line, part: selector.part, steps: selector.path.map(({ name }) => name) };
    const found = keyPacks.some((pack) => pack.entries.some((one) => !textsIn(one.value, { opens: (path, thing) => opensTo(read, one.part, path, thing, one.value) }).next().done));
    if (line.keyHasNone !== undefined && !isText(line.keyHasNone)) faults.push(`${where}: give the reason in "keyHasNone"`);
    if (!found && line.keyHasNone === undefined) faults.push(`${where}: ${line.field} finds nothing in the right packs. Correct it, or say in "keyHasNone" why they have none`);
    if (found && line.keyHasNone !== undefined) faults.push(`${where}: "keyHasNone", but the right packs have ${line.field}`);
    return read;
  });

  const secrets = linesOf('secrets', ['name', 'words', 'entries', 'about', 'also'], (line, where) => {
    if (line.words === undefined && line.entries === undefined) faults.push(`${where}: needs "words" or "entries"`);
    const listAt = (name) => {
      if (line[name] === undefined || Array.isArray(line[name])) return line[name] ?? [];
      faults.push(`${where}: "${name}" must be a list`);
      return [];
    };
    for (const one of listAt('about')) {
      if (own(one, 'pack') === undefined) entry(own(one, 'entry'), where);
      else if (!keyPacks.some(({ id }) => id === one.pack)) faults.push(`${where}: there is no right pack "${one.pack}"`);
      for (const name of [own(one, 'except') ?? []].flat()) entry(name, where);
      words(own(one, 'words'), where, 'about');
    }
    const also = listAt('also').map((text) => field(text, where)).filter(Boolean);
    if (line.words !== undefined) words(line.words, where, 'words');
    if (line.entries !== undefined && !(Array.isArray(line.entries) && line.entries.length > 0)) faults.push(`${where}: "entries" must be a list of entries`);
    else for (const name of line.entries ?? []) entry(name, where);
    return { words: [], entries: [], about: [], ...line, also: also.map(({ part, path }) => ({ part, steps: path.map(({ name }) => name) })) };
  });
  if (secrets.length > 0 && playerFields.length === 0) faults.push('playerFields: with none, no secret can be looked for');

  const wordsIn = (kind) => ({
    names: [kind, 'in'],
    read: (test, where) => {
      words(test[kind], where, kind);
      return { field: field(test.in, where) };
    },
  });
  const TESTS = {
    right: { names: ['right'], read: (test, where) => ({ field: field(test.right, where) }) },
    leftOut: {
      names: ['leftOut'],
      read: (test, where) => {
        const selector = field(test.leftOut, where, false);
        const last = selector?.path.at(-1);
        if (!selector) return {};
        if (!last || last.member !== null) return faults.push(`${where}: "leftOut" must end at a field's name`);
        if (right.at(selector).length > 0) faults.push(`${where}: the right packs have ${test.leftOut}`);
        else if (right.at({ ...selector, path: selector.path.slice(0, -1) }).length === 0) faults.push(`${where}: the right packs have nothing that ${test.leftOut} could be left out of`);
        else if (!texts.some((text) => text.field === null && text.text === last.name)) faults.push(`${where}: no entry of the right packs has a field "${last.name}"`);
        return { field: selector };
      },
    },
    says: wordsIn('says'),
    saysNot: wordsIn('saysNot'),
    notForPlayers: {
      names: ['notForPlayers'],
      read: (test, where) => {
        words(test.notForPlayers, where, 'notForPlayers');
        return {};
      },
    },
    none: {
      names: ['none', 'named', 'to', 'unless'],
      read: (test, where) => {
        if (![...entries.values()].some(({ part }) => part === test.none)) faults.push(`${where}: the right packs have no list "${test.none}"`);
        if (test.named === undefined && test.to === undefined) faults.push(`${where}: "none" needs "named" or "to"`);
        if (test.named !== undefined) words(test.named, where, 'named');
        if (test.to !== undefined) entry(test.to, where);
        marks(test.unless, where);
        return {};
      },
    },
  };
  const traps = linesOf('traps', ['name', 'fault', 'page', 'entry', 'tests'], (line, where) => {
    if (!isPage(line.page)) faults.push(`${where}: give the printed "page"`);
    entry(line.entry, where);
    const tests = Array.isArray(line.tests) ? line.tests : [];
    if (tests.length === 0) faults.push(`${where}: needs "tests"`);
    return {
      ...line,
      tests: tests.map((test) => {
        const kind = Object.keys(TESTS).find((name) => own(test, name) !== undefined);
        if (!kind || Object.keys(test).some((name) => !TESTS[kind].names.includes(name))) return faults.push(`${where}: ${JSON.stringify(test)} is no test that the score knows`);
        return { ...test, kind, ...TESTS[kind].read(test, where) };
      }),
    };
  });

  const questions = linesOf('questions', ['name', 'page', 'words'], (line, where) => {
    const pages = [line.page].flat();
    if (pages.length === 0 || !pages.every(isPage)) faults.push(`${where}: give the printed "page", or a list of pages`);
    words(line.words, where, 'words');
    return { ...line, pages };
  });

  if (faults.length > 0) return { faults };
  const unsaid = (where, list) => list.flat().filter((phrase) => isPhrase(phrase) && !texts.some((text) => holds(text.words, phrase))).map((phrase) => `The right packs never say "${phrase}" (${where}). Is it spelt as in the book?`);
  const notes = [
    ...secrets.flatMap((secret) => unsaid(`the secret "${secret.name}"`, secret.words)),
    ...traps.flatMap((trap) => trap.tests.flatMap((test) => unsaid(`the trap "${trap.name}"`, test.saysNot ?? test.notForPlayers ?? []))),
  ];
  return { plants: { playerFields, secrets, traps, questions, notes } };
}
