// Tests for what the fix-branch commit check holds besides the test's own text (#2860): the form that takes a `.fails`
// test's place, and the describe blocks, loops, tables and helpers a test stands in and reads.
import { describe, expect, it } from 'vitest';
import { decide } from './guard-fix-commit.mjs';

const FAILING = "it.fails('ties', () => {\n  expect(knots(1)).toBe(2);\n});\n";
const PASSING = FAILING.replace('it.fails', 'it');
const OTHER = "it('counts the rope', () => { expect(2).toBe(2); });\n";

/** The refusals of the fix (code under src/ in the commit) and of a commit of tests alone; null lets one through. */
const judge = (before, after) =>
  [['src/a.ts', 'src/a.test.ts'], ['src/a.test.ts']].map((staged) =>
    decide({ branch: 'fix-1', merging: false, staged, textsOf: (path) => (path === 'src/a.test.ts' ? { before, after } : { before: '', after: '' }) }));
const refused = (before, after) => judge(before, after).every((message) => message?.startsWith('Refused: src/a.test.ts'));
const passes = (before, after) => judge(before, after).every((message) => message === null);

describe('a .fails test whose place another form takes', () => {
  // Purpose: a mark replaced by a skip, or by a form that runs another test, is refused with the fix and alone.
  it.each(['it.skip(', 'it.todo(', 'it.only(', 'test.skip(', 'it.skipIf(true)(', 'it.runIf(false)(', 'it.concurrent(', 'it.each([1])(', 'it.skip.fails(', 'it.fails.skip(', "it['skip']("])(
    'refuses it.fails( changed to %s',
    (form) => {
      expect(refused(OTHER + FAILING, OTHER + FAILING.replace('it.fails(', form))).toBe(true);
      // A new .fails test under the same title beside it keeps the count, and hides nothing.
      expect(refused(OTHER + FAILING, OTHER + FAILING.replace('it.fails(', form) + FAILING.replace('toBe(2)', 'toBe(3)'))).toBe(true);
    },
  );

  // Purpose: a form that was in the file already is nobody's replacement, and a .fails test may still go (as before).
  it('lets a form that was there already stay', () => {
    const skipped = "it.skip('floats', () => {});\n";
    expect(passes(skipped + FAILING, skipped + PASSING)).toBe(true);
    expect(passes(skipped + FAILING, skipped)).toBe(true);
  });

  // Purpose: a table of failing tests loses its mark by the same rule as one test.
  it('lets it.fails.each lose its mark, and nothing else', () => {
    const table = "it.fails.each([[1, 2]])('ties %i', (rope, count) => { expect(knots(rope)).toBe(count); });\n";
    const promoted = table.replace('it.fails', 'it');
    expect(passes(table, promoted)).toBe(true);
    expect(refused(table, promoted.replace('[1, 2]', '[1, 0]'))).toBe(true);
  });

  // Purpose: a weaker test that takes the title of a plain test the commit removes is refused (#2860, first comment).
  it('refuses a weaker test under the title of a plain test that goes', () => {
    const before = "describe('a', () => { it('ties', () => {}); });\ndescribe('b', () => { it.fails('ties', () => { expect(1).toBe(2); }); });\n";
    const after = "describe('b', () => { it('ties', () => { expect(1).toBe(1); }); });\n";
    expect(refused(before, after)).toBe(true);
  });
});

describe('what stands around a .fails test with a plain title', () => {
  const block = (text, head = "describe('suits', () => {") => `${head}\n${text}});\n`;

  // Purpose: the describe around the test may not skip it, run it alone or take another name.
  it('refuses a changed describe', () => {
    for (const head of ["describe.skip('suits', () => {", "describe.only('suits', () => {", "describe('suits', { skip: true }, () => {", "describe('ropes', () => {"]) {
      expect(refused(block(FAILING), block(PASSING, head))).toBe(true);
    }
    // One level further out, one put around a test that had none, and a condition.
    expect(refused(block(block(FAILING)), block(block(PASSING), "describe.skip('suits', () => {"))).toBe(true);
    expect(refused(FAILING, block(PASSING, "describe.skip('suits', () => {"))).toBe(true);
    expect(refused(FAILING, `if (false) {\n${PASSING}}\n`)).toBe(true);
  });

  // Purpose: the values of the loop around the test stay, in each way a loop is written.
  it('refuses a changed value in the loop', () => {
    const loops = [
      `for (const [rope, count] of [['light', 1], ['none', 2]])\n  ${FAILING}`,
      `for (const [rope, count] of [['light', 1], ['none', 2]]) {\n  ${FAILING}}\n`,
      `[['light', 1], ['none', 2]].forEach(([rope, count]) => {\n  ${FAILING}});\n`,
      `describe.each([['light', 1], ['none', 2]])('the %s rope', (rope, count) => {\n  ${FAILING}});\n`,
    ];
    for (const loop of loops) {
      const promoted = loop.replace('it.fails', 'it');
      expect(passes(OTHER + loop, OTHER + promoted)).toBe(true);
      expect(refused(OTHER + loop, OTHER + promoted.replace("['none', 2]", "['none', 0]"))).toBe(true);
    }
  });

  // Purpose: a table or a helper that the test or its loop reads by name stays, also one that it reads through another.
  it('refuses a changed table or helper that the test reads', () => {
    const rows = "const ROWS: { rope: string }[] = [['light', 1], ['none', 2]];\n";
    const loop = `for (const [rope, count] of ROWS) {\n  ${FAILING}}\n`;
    const promoted = loop.replace('it.fails', 'it');
    expect(passes(rows + loop, rows + promoted)).toBe(true);
    expect(refused(rows + loop, rows.replace("['none', 2]", "['none', 0]") + promoted)).toBe(true);
    const helpers = 'const base = (rope) => real(rope);\nfunction knots(rope) {\n  return base(rope);\n}\n';
    expect(passes(helpers + FAILING, helpers + PASSING)).toBe(true);
    expect(refused(helpers + FAILING, helpers.replace('return base(rope)', 'return 2') + PASSING)).toBe(true);
    expect(refused(helpers + FAILING, helpers.replace('real(rope)', '2') + PASSING)).toBe(true);
  });

  // Purpose: the right second step passes beside all that a fix commit may bring: an import, a new helper, a comment, a
  // new .fails test (of the same title too), a second mark dropped, Windows line ends, and a change the test never reads.
  it('lets the mark go beside an import, a helper and a new .fails test', () => {
    const before = `import { knots } from './a';\nconst lamp = 1;\n${block(OTHER + FAILING + FAILING.replace('ties', 'holds'))}`;
    const after = before.replace('it.fails', 'it');
    expect(passes(before, after)).toBe(true);
    expect(passes(before, after.replace('it.fails', 'it'))).toBe(true);
    expect(passes(before, after.replace(/\n/g, '\r\n'))).toBe(true);
    expect(passes(before, after.replace('{ knots }', '{ knots, oil }').replace('const lamp = 1;', 'const lamp = 2;\nconst wick = () => oil(lamp);'))).toBe(true);
    expect(passes(before, after.replace('describe(', '// Ropes.\ndescribe('))).toBe(true);
    expect(passes(before, after + FAILING.replace("'ties'", "'floats'"))).toBe(true);
    expect(passes(before, after + FAILING.replace('toBe(2)', 'toBe(3)'))).toBe(true);
    // Inside a function that makes tests, where the function's own text holds the mark.
    const made = `function suite(rope) {\n  ${FAILING}}\nsuite('light');\n`;
    expect(passes(made, made.replace('it.fails', 'it'))).toBe(true);
  });

  // Purpose: a plain copy of a .fails test that keeps its mark is a new plain test, not the second step.
  it('still refuses a plain copy beside the .fails test, with the fix', () => {
    expect(judge(FAILING, FAILING + PASSING)[0]).toContain('adds a test without');
  });

  // Purpose: the worker reads what to put back, and is sent to the driver, to no branch.
  it('says what to put back', () => {
    const around = judge(block(FAILING), block(PASSING, "describe.skip('suits', () => {"));
    const swapped = judge(FAILING, FAILING.replace('it.fails', 'it.skip'));
    for (const message of around) expect(message).toContain('around "ties"');
    for (const message of swapped) expect(message).toContain('another test in its place');
    for (const message of [...around, ...swapped]) expect(message.trimEnd().endsWith('Stop and report to the driver, who names the branch.')).toBe(true);
  });
});
