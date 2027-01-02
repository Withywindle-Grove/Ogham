// What the fix-branch commit check (scripts/guard-fix-commit.mjs) holds besides a test's own text and title (#2860).
// 1. `swapsFailsTest`: a `.fails` test that goes may leave only itself without the mark. Any other test that comes
//    beside it in the same file, in every form (`it.skip`, `it.each`, `it.concurrent`, a weaker one under another's
//    title), may be the failing test hidden or weakened.
// 2. `changedAround`: where a `.fails` test loses its mark, the describes, loops and conditions around it stay, and so
//    do the tables and helpers it reads by name. An import, a new helper and a new `.fails` test may come.
// It stops a mistake; it is not a lock. Not read: another name for `it` (`const t = it`), a hook beside the test, a
// destructured table (`const [A, B] = …`), and what another file holds. A text that can't be read for sure passes here.
import { findCalls, skipQuoted } from './guard-tests.mjs';

const CLOSERS = { '(': ')', '[': ']', '{': '}' };
const DECLARES = /(?:const|let|var|(?:async\s+)?function\*?)\s+([\w$]+)/y;
const TEST_NAME = /(?:it|test)(?![\w$])/y;
const CHAIN_NAME = /\s*(?:\?\.|\.)\s*([\w$]+)/y;

// Line ends as git may hand them over from a Windows edit.
const lf = (text) => text.replace(/\r\n/g, '\n');

/**
 * The text's bracketed groups `{ open, close, parent }`, its statement ends `{ at, group, by }` (`by`: the `;` or `}`),
 * the declarations `{ name, start, group }` and the places where a test's name stands. Null when it can't be read.
 */
function outline(text) {
  const found = { groups: [], ends: [], declared: [], testNames: [] };
  let group = null;
  let i = 0;
  while (i < text.length) {
    const skipped = skipQuoted(text, i);
    if (skipped === -1) return null;
    if (skipped !== i) {
      i = skipped;
      continue;
    }
    const c = text[i];
    if (!/[\w$.]/.test(text[i - 1] ?? '')) {
      DECLARES.lastIndex = TEST_NAME.lastIndex = i;
      const declares = DECLARES.exec(text);
      if (declares) found.declared.push({ name: declares[1], start: i, group });
      if (TEST_NAME.test(text)) found.testNames.push(i);
    }
    if (c in CLOSERS) {
      group = { open: i, close: -1, parent: group };
      found.groups.push(group);
    } else if (c === ')' || c === ']' || c === '}') {
      if (!group || CLOSERS[text[group.open]] !== c) return null;
      group.close = i;
      group = group.parent;
    }
    if (c === ';' || c === '}') found.ends.push({ at: i + 1, group, by: c });
    i += 1;
  }
  return group ? null : found;
}

/**
 * Every test the text makes, in any form: `{ start, end, names, text }`, where `names` are the words after `it` or
 * `test` (`['skipIf']`) and `text` is the whole call. Null when the text can't be read for sure.
 */
function testsInAnyForm(text) {
  const read = outline(text);
  if (!read) return null;
  const closeOf = new Map(read.groups.map((group) => [group.open, group.close]));
  const tests = [];
  for (const start of read.testNames) {
    let end = start + /^\w+/.exec(text.slice(start, start + 4))[0].length;
    const names = [];
    let called = false;
    for (;;) {
      CHAIN_NAME.lastIndex = end;
      const name = CHAIN_NAME.exec(text);
      if (name) {
        names.push(name[1]);
        end += name[0].length;
        continue;
      }
      let at = end;
      while (/\s/.test(text[at] ?? '')) at += 1;
      if (text[at] === '(' || text[at] === '[') {
        if (text[at] === '(') called = true;
        else names.push(text.slice(at, closeOf.get(at) + 1));
        end = closeOf.get(at) + 1;
      } else if (text[at] === '`') end = skipQuoted(text, at);
      else break;
    }
    if (called) tests.push({ start, end, names, text: text.slice(start, end) });
  }
  return tests;
}

const isMarked = (test) => test.names.includes('fails');
/** A test that keeps the ruled mark: `it.fails(…)` or a table of them, with nothing that skips or picks it. */
const keepsMark = (test) => test.names[0] === 'fails' && test.names.slice(1).every((name) => name === 'each' || name === 'for');
const unmarked = (text) => text.replace(/^(it|test)\s*\.\s*fails\b/, '$1');

/**
 * What a change does with the `.fails` tests, compared by their text: `dropped`, the pairs `{ was, is }` that lost only
 * the mark; `gone`, the other `.fails` tests no longer there; `came`, the other tests without the mark that were not
 * there. Null when either text can't be read for sure.
 */
export function marksDropped(before, after) {
  const old = testsInAnyForm(lf(before));
  const now = testsInAnyForm(lf(after));
  if (!old || !now) return null;
  const left = [];
  const came = [...now];
  for (const test of old) {
    const at = came.findIndex((one) => one.text === test.text);
    if (at !== -1) came.splice(at, 1);
    else if (isMarked(test)) left.push(test);
  }
  const dropped = [];
  const gone = [];
  for (const was of left) {
    const at = came.findIndex((one) => one.text === unmarked(was.text));
    if (at === -1) gone.push(was);
    else dropped.push({ was, is: came.splice(at, 1)[0] });
  }
  return { dropped, gone, came: came.filter((test) => !keepsMark(test)) };
}

/** True when a `.fails` test goes and a test that is not it without the mark comes, in any form. */
export function swapsFailsTest(before, after) {
  const marks = marksDropped(before, after);
  return marks !== null && marks.gone.length > 0 && marks.came.length > 0;
}

/** A piece of code with comments out and white space joined; with `bare`, plain strings out too. */
function code(piece, bare = false) {
  let out = '';
  let i = 0;
  while (i < piece.length) {
    const end = skipQuoted(piece, i);
    if (end === -1) return piece;
    if (end === i) {
      out += /\s/.test(piece[i]) ? ' ' : piece[i];
      i += 1;
      continue;
    }
    if (/^\/[/*]/.test(piece.slice(i, i + 2))) out += ' ';
    else if (!bare || !/['"]/.test(piece[i])) out += piece.slice(i, end);
    i = end;
  }
  return out.replace(/ +/g, ' ').trim();
}

const wordsOf = (text) => text.match(/(?<![\w$.])[A-Za-z_$][\w$]*/g) ?? [];
const holds = (group, at) => group === null || (group.open < at && at < group.close);

/**
 * What a test stands in and reads: `frame`, the head of each describe, loop, condition or function around it, and
 * `named`, the text of each table and helper that the test, its frame or another of these names. A name's text leaves
 * out `.fails` marks, which the same commit may drop.
 */
function aroundOf(text, test) {
  const read = outline(text);
  const calls = findCalls(text);
  if (!read || !calls) return null;
  const innermost = (at) => read.groups.filter((group) => holds(group, at)).at(-1) ?? null;
  // A test or a describe with no `;` after it ends a statement too.
  const ends = [...read.ends, ...calls.map((call) => ({ at: call.end, group: innermost(call.start), by: ';' }))];
  const frame = [];
  const around = [null, ...read.groups.filter((group) => holds(group, test.start))];
  for (const [level, group] of around.entries()) {
    const to = around[level + 1]?.open ?? test.start;
    const from = ends.reduce((last, end) => (end.group === group && end.at <= to ? Math.max(last, end.at) : last), group ? group.open + 1 : 0);
    frame.push(code(text.slice(from, to)));
  }
  const declarations = read.declared
    .filter(({ start, group }) => holds(group, test.start) && !(test.start <= start && start < test.end))
    .map(({ name, start, group }) => {
      const isFunction = /^(?:async\s|function)/.test(text.slice(start, start + 8));
      const last = (end) => end.by === (isFunction ? '}' : ';') && (!isFunction || /^[ \t]*(?:\n|$)/.test(text.slice(end.at)));
      const ending = read.ends.filter((end) => end.group === group && end.at > start && last(end)).map((end) => end.at);
      return { name, start, end: Math.min(...ending, group?.close ?? text.length) };
    })
    .filter(({ start, end }) => !(start < test.start && test.start < end)); // One that holds the test: its head is in `frame`.
  const named = new Map();
  const queue = [...wordsOf(code(test.text, true)), ...wordsOf(code(frame.join('\n'), true))];
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (named.has(name)) continue;
    const texts = declarations.filter((one) => one.name === name).map(({ start, end }) => code(text.slice(start, end)));
    if (texts.length === 0) continue;
    named.set(name, texts.join('\n').replace(/\b(it|test)\.fails\b/g, '$1'));
    for (const one of texts) queue.push(...wordsOf(code(one, true)));
  }
  return { frame: frame.join('\n'), named };
}

/**
 * The first `.fails` test that loses its mark while something around it changes, as `{ title, what }`, or null. A test
 * with no plain title is left to the whole-file rule (`promotesUntitledTest`).
 */
export function changedAround(before, after) {
  const was = lf(before);
  const is = lf(after);
  for (const pair of marksDropped(before, after)?.dropped ?? []) {
    const title = findCalls(pair.was.text)?.[0]?.title ?? null;
    if (title === null) continue;
    const old = aroundOf(was, pair.was);
    const now = aroundOf(is, pair.is);
    if (!old || !now) continue;
    if (old.frame !== now.frame) return { title, what: 'a describe, a loop or a condition' };
    for (const [name, text] of old.named) if (now.named.get(name) !== text) return { title, what: `\`${name}\`` };
  }
  return null;
}
