// Tests for the quick check's choice of files (scripts/check-quick.mjs): what eslint and `vitest related` get.
import { describe, expect, it } from 'vitest';
import { changedPaths, coveringDbTests, pickFiles, testBudget } from './check-quick.mjs';

describe('the quick check keeps its tests within a budget', () => {
  // The budget is 150 seconds unless OGHAM_QUICK_TEST_SECS gives a whole number above 0.
  it('reads the budget from OGHAM_QUICK_TEST_SECS, or takes 150 s', () => {
    expect(testBudget(undefined)).toBe(150);
    expect(testBudget('60')).toBe(60);
    expect(testBudget('0')).toBe(150);
    expect(testBudget('soon')).toBe(150);
    expect(testBudget('2.5')).toBe(150);
  });
});

describe('the quick check picks its files', () => {
  // A path changed in a commit, staged and unstaged is checked once, whichever lists name it.
  it('takes each changed path once from all the lists git gives', () => {
    expect(changedPaths(['src/a.ts\nsrc/b.tsx\n', 'src/a.ts\n', '', 'scripts/c.mjs\nsrc/b.tsx'])).toEqual([
      'scripts/c.mjs',
      'src/a.ts',
      'src/b.tsx',
    ]);
  });

  // Code files go to eslint; source and test files under src/ and scripts/ go to the related tests; docs go to neither.
  it('sends code to eslint and src or scripts files to the related tests', () => {
    const paths = ['docs/a-note.md', 'src/core/x.ts', 'src/ui/Y.tsx', 'scripts/z.test.mjs', 'tests/layout/g.spec.ts', 'eslint.config.js'];
    expect(pickFiles(paths, () => true)).toEqual({
      lint: ['src/core/x.ts', 'src/ui/Y.tsx', 'scripts/z.test.mjs', 'tests/layout/g.spec.ts', 'eslint.config.js'],
      related: ['src/core/x.ts', 'src/ui/Y.tsx', 'scripts/z.test.mjs'],
    });
  });

  // A file that no longer exists on disk (deleted or renamed away) is left out of both.
  it('leaves out files that are gone', () => {
    expect(pickFiles(['src/gone.ts', 'src/here.ts'], (path) => path === 'src/here.ts')).toEqual({
      lint: ['src/here.ts'],
      related: ['src/here.ts'],
    });
  });
});

describe('the quick check lists the database tests that cover a change', () => {
  // The cloud has no Postgres, so a builder must know which database tests import what it changed, and read them.
  const tests = [
    { path: 'supabase/tests/lantern.test.ts', text: "import { lightLantern } from '../../src/modules/lantern/lantern.ts';\n" },
    { path: 'supabase/tests/bog.test.ts', text: "import { world } from './world';\nimport type { Bog } from '../../src/core/bog.js';\n" },
    { path: 'supabase/tests/quiet.test.ts', text: "import { describe } from 'vitest';\nimport { other } from '../../src/core/other.ts';\n" },
    { path: 'supabase/tests/world.ts', text: "export const world = await import('../../src/core/warden.ts');\n" },
  ];

  // A test that imports a changed file by a relative import is listed; one that imports only other files is not.
  it('picks the tests that import a changed file directly', () => {
    expect(coveringDbTests(['src/modules/lantern/lantern.ts', 'docs/a-note.md'], tests)).toEqual(['supabase/tests/lantern.test.ts']);
  });

  // An import that leaves out the extension, or names .js for a .ts file, or a dynamic import, still counts.
  it('matches an import whatever extension it names', () => {
    expect(coveringDbTests(['src/core/bog.ts', 'supabase/tests/world.ts', 'src/core/warden.ts'], tests)).toEqual([
      'supabase/tests/bog.test.ts',
      'supabase/tests/world.ts',
    ]);
  });

  // A change no database test imports lists nothing, so the quick check prints nothing.
  it('lists nothing when no test imports a changed file', () => {
    expect(coveringDbTests(['src/ui/Lantern.tsx', 'vitest'], tests)).toEqual([]);
  });
});
