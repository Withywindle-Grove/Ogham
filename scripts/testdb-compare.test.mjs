// Tests for scripts/testdb-compare.mjs (retro of speed at the table, finding 1b). Purposes, in plain words:
//   1. Only the lines under the test:db heading are reds; the WebKit list under another heading is left out.
//   2. A red only the branch has is listed as its own; a red both have is shared.
//   3. A shared red whose test says a player never gets something is listed "trace before the MAIN push"; a shared
//      red about something else is not.
//   4. Exit 0 when nothing is the branch's own and no shared red looks like hard rule 5; 1 otherwise; 2 for a file
//      that cannot be read or has no test:db section.
import { describe, expect, it } from 'vitest';
import { compare, looksHidden, readReds, run } from './testdb-compare.mjs';

const file = (...reds) => `# Run\n\n## test:db on TEST: ${reds.length} failed\n${reds.map((r) => `- ${r}`).join('\n')}\n\n## WebKit whole suite\n- [webkit] › a.spec.ts › one\n`;
const LEAK = 'supabase/tests/a.test.ts > panels > never reach a player’s device';
const CLOCK = 'supabase/tests/b.test.ts > clock > counts down';

describe('readReds', () => {
  // Purpose 1.
  it('reads the lines under the test:db heading only', () => {
    expect(readReds(file(LEAK, CLOCK))).toEqual([LEAK, CLOCK]);
  });
});

describe('compare', () => {
  // Purposes 2 and 3.
  it('splits own and shared reds, and flags the shared ones that look like hard rule 5', () => {
    const own = 'supabase/tests/c.test.ts > new red';
    const result = compare([LEAK, CLOCK], [LEAK, CLOCK, own]);
    expect(result).toEqual({ own: [own], shared: [LEAK, CLOCK], hidden: [LEAK] });
  });

  // Purpose 3: the words that mark a hidden-data test.
  it('knows a hidden-data test by its words', () => {
    expect(looksHidden('x > players get only the player-facing kinds')).toBe(true);
    expect(looksHidden('x > never sends a player the GM’s private rows')).toBe(true);
    expect(looksHidden(CLOCK)).toBe(false);
  });
});

describe('the testdb:compare command', () => {
  const reader = (files) => (name) => {
    if (!(name in files)) throw new Error('no such file');
    return files[name];
  };
  const go = (files, argv) => {
    const lines = [];
    return { code: run(argv, { log: (l) => lines.push(l), read: reader(files) }), out: lines.join('\n') };
  };

  // Purpose 4.
  it('exits 0 when the branch adds nothing and no shared red is a hidden-data test', () => {
    expect(go({ m: file(CLOCK), b: file(CLOCK) }, ['m', 'b']).code).toBe(0);
  });

  it('exits 1 for a red of the branch’s own, and for a shared hidden-data red, naming each', () => {
    const own = go({ m: file(CLOCK), b: file(CLOCK, 'supabase/tests/c.test.ts > new red') }, ['m', 'b']);
    expect(own.code).toBe(1);
    expect(own.out).toContain('new red');
    const shared = go({ m: file(LEAK), b: file(LEAK) }, ['m', 'b']);
    expect(shared.code).toBe(1);
    expect(shared.out).toContain('trace each to the migration');
  });

  it('exits 2 for a missing file, a file with no test:db section, and a wrong count of files', () => {
    expect(go({ b: file(CLOCK) }, ['m', 'b']).code).toBe(2);
    expect(go({ m: '# nothing here\n', b: file(CLOCK) }, ['m', 'b']).code).toBe(2);
    expect(go({}, ['m']).code).toBe(2);
  });
});
