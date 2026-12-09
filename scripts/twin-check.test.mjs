// Tests for scripts/twin-check.mjs (retro of fixes loop 2, finding 1a). Purposes, as sentences:
// - A `// twin:` comment names the function under it (a doc comment between them is skipped) and its SQL twins,
//   with the function's first and last lines.
// - A diff's hunks give the changed lines of each file.
// - A change to the app's function with no changed migration replacing its twin is listed, and so is the reverse.
// - A change on both sides, or to lines outside the function, lists nothing.
import { describe, expect, it } from 'vitest';
import { changedLines, oneSided, parseTwins, sqlFunctions } from './twin-check.mjs';

const source = [
  "import { x } from './x';", // 1
  '', // 2
  '// twin: private.lantern_fuel, private.lantern_words (the same rule in SQL: change both; scripts/twin-check.mjs)', // 3
  '/** How much fuel a lantern burns. */', // 4
  'export function lanternFuel(hours: number): number {', // 5
  '  return hours * 2;', // 6
  '}', // 7
  '', // 8
  'export function unrelated(): number {', // 9
  '  return 1;', // 10
  '}', // 11
].join('\n');

const twins = parseTwins(source, 'src/modules/light/lantern.ts');

describe('parseTwins', () => {
  it('reads the function under the comment, its SQL twins and its lines', () => {
    expect(twins).toEqual([
      { file: 'src/modules/light/lantern.ts', name: 'lanternFuel', sql: ['private.lantern_fuel', 'private.lantern_words'], start: 5, end: 7 },
    ]);
  });

  it('ends a one-line function on its own line, and reports a twin comment over a declaration it cannot read', () => {
    const text = [
      '// twin: private.wick_length', // 1
      'export function wickLength(n: number): number { return n; }', // 2
      'export function next(): number {', // 3
      '  return 1;', // 4
      '}', // 5
      '// twin: private.wick_colour', // 6
      'export default function (): string {', // 7
      "  return 'amber';", // 8
      '}', // 9
    ].join('\n');
    const unread = [];
    expect(parseTwins(text, 'src/wick.ts', unread)).toEqual([
      { file: 'src/wick.ts', name: 'wickLength', sql: ['private.wick_length'], start: 2, end: 2 },
    ]);
    expect(unread).toEqual(['src/wick.ts:6']);
  });
});

describe('changedLines', () => {
  it("reads each hunk's new lines", () => {
    const diff = ['+++ b/src/modules/light/lantern.ts', '@@ -6 +6 @@', '-  return hours;', '+  return hours * 2;', '@@ -10,0 +11,2 @@'].join('\n');
    expect(changedLines(diff).get('src/modules/light/lantern.ts')).toEqual([
      [6, 6],
      [11, 12],
    ]);
  });
});

describe('oneSided', () => {
  const inside = new Map([['src/modules/light/lantern.ts', [[6, 6]]]]);
  const outside = new Map([['src/modules/light/lantern.ts', [[10, 10]]]]);
  const replaces = ['create or replace function private.lantern_words(n int) returns text as $$ select $$;'];

  it('lists an app change with no migration replacing its twin', () => {
    expect(oneSided({ twins, changed: inside, migrations: [] })).toEqual([
      'src/modules/light/lantern.ts: lanternFuel changed; its SQL twin private.lantern_fuel, private.lantern_words not replaced by a changed migration',
    ]);
  });

  it('lists a migration replacing a twin when the app function is unchanged', () => {
    expect(oneSided({ twins, changed: outside, migrations: replaces })).toEqual([
      'private.lantern_words replaced by a migration; its app twin lanternFuel (src/modules/light/lantern.ts) unchanged',
    ]);
  });

  it('lists nothing when both sides change, or only lines outside the function', () => {
    expect(oneSided({ twins, changed: inside, migrations: replaces })).toEqual([]);
    expect(oneSided({ twins, changed: outside, migrations: [] })).toEqual([]);
  });
});

describe('sqlFunctions', () => {
  it('reads created and replaced functions, lower-case', () => {
    expect([...sqlFunctions('CREATE FUNCTION Private.Fuel(); create or replace function "private"."wick"()')]).toEqual([
      'private.fuel',
      'private.wick',
    ]);
  });
});
