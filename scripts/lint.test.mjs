// Tests for the lint in groups (scripts/lint.mjs) and its memory line (scripts/lint-peak.mjs).
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { badOptions, byGroup, groupLine, groupOf, HEAP_MB, LINT_GROUPS, lintCommand, readPeak, runGroup, WARN_MB } from './lint.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const scripts = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')).scripts;
const LINTED = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

/** Whether a group's ESLint arguments name `path`: under one of its folders or globs, and under none of its ignores. */
function argsName(group, path) {
  const named = [];
  const ignored = [];
  for (let i = 0; i < group.args.length; i += 1) {
    if (group.args[i] === '--ignore-pattern') ignored.push(group.args[(i += 1)]);
    else named.push(group.args[i]);
  }
  const under = (pattern) =>
    pattern === '.' || pattern.endsWith('/') ? path.startsWith(pattern === '.' ? '' : pattern) : path.startsWith(`${pattern}/`) || matchesGlob(path, pattern);
  return named.some(under) && !ignored.some(under);
}

describe('the lint in groups', () => {
  // Purpose: npm run lint is the grouped lint, and nothing gives it a bigger heap than Node's usual 4 GB.
  it('is what npm run lint runs, with no bigger heap', () => {
    expect(scripts.lint).toBe('node scripts/lint.mjs');
    expect(scripts.lint).not.toContain('max-old-space-size');
    expect(HEAP_MB).toBe(4096);
    // The two files are named from the repository's top, so the lint runs from any folder.
    expect(lintCommand(['src/modules'])).toEqual([
      '--max-old-space-size=4096',
      '--import',
      pathToFileURL(join(root, 'scripts', 'lint-peak.mjs')).href,
      join(root, 'node_modules', 'eslint', 'bin', 'eslint.js'),
      'src/modules',
    ]);
  });

  // Purpose: the lint takes ESLint options only; a path would be linted once per group on top of every file, so it is
  // refused.
  it('refuses a path among its options', () => {
    expect(badOptions(['--fix', '--prune-suppressions'])).toEqual([]);
    expect(badOptions(['--fix', 'src/core/x.ts'])).toEqual(['src/core/x.ts']);
    // An option's value goes after `=` (docs/testing.md, Known old lint breaks); a spaced value reads as a path.
    expect(badOptions(['--suppress-rule=no-console'])).toEqual([]);
    expect(badOptions(['--suppress-rule', 'no-console'])).toEqual(['no-console']);
  });

  // Purpose: after a full garbage collection the live heap comes from V8's record of it, and is read.
  it('reads the live heap after a full collection', () => {
    const run = spawnSync(process.execPath, ['--expose-gc', '--import', './scripts/lint-peak.mjs', '-e', 'globalThis.gc()'], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(run.status).toBe(0);
    expect(readPeak(run.stderr)?.live).toBeGreaterThan(0);
  });

  // Purpose: a memory line is read only at the start of a line, so error text before it on the same line is still
  // shown.
  it('shows error text that shares a line with the memory line', async () => {
    const shown = [];
    await runGroup(['-e', "process.stderr.write('bog lurker LINT_PEAK live=1 rss=2\\n')"], (text) => shown.push(text));
    expect(shown.join('')).toBe('bog lurker LINT_PEAK live=1 rss=2\n');
  });

  // Purpose: the memory line is read and kept out of what is shown even when it arrives in two pieces, and the other
  // error lines, a last one with no line end included, are shown whole.
  it('reads a memory line that arrives in pieces, and shows the other lines', async () => {
    const child = [
      "process.stderr.write('bog lurker\\nLINT_PEAK li');",
      "setTimeout(() => { process.stderr.write('ve=12 rss=34\\nlantern warden'); process.exitCode = 3; }, 50);",
    ].join(' ');
    const shown = [];
    const { ok, peak } = await runGroup(['-e', child], (text) => shown.push(text));
    expect(ok).toBe(false);
    expect(peak).toEqual({ live: 12, rss: 34 });
    expect(shown.join('')).toBe('bog lurker\nlantern warden');
  });

  // Purpose: a file is taken by the first group that has it. A file of src/app's code is in both src/app groups' reach
  // by folder, so the order decides it; a test file of src/app is not code.
  it('puts each path in the first group that has it', () => {
    expect(groupOf('src/app/Lantern.tsx').name).toBe("src/app's code");
    expect(groupOf('src/app/SceneTime.tsx').name).toBe("src/app's largest screen");
    expect(groupOf('src/app/Lantern.test.tsx').name).toBe("src/app's tests");
    expect(groupOf('src/app/player/Bog.test.ts').name).toBe("src/app's tests");
    expect(groupOf('src/modules/bog/lurker.test.ts').name).toBe('src/modules');
    expect(groupOf('src/core/commands.ts').name).toBe('the rest');
    expect(groupOf('tests/layout/x.spec.ts').name).toBe('the test folders');
    expect(groupOf('supabase/tests/bog.test.ts').name).toBe('the test folders');
    expect(groupOf('supabase/migrations/x.sql.ts').name).toBe('the rest');
    expect(groupOf('eslint.config.js').name).toBe('the rest');
    expect(groupOf('.\\src\\app\\Lantern.tsx').name).toBe("src/app's code");
  });

  // Purpose: every file in the repository that ESLint could lint is named by exactly one group's ESLint arguments, and
  // that group is the one groupOf gives: no file is linted twice, and none is left out.
  it("names every tracked file in exactly one group's arguments", () => {
    const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
      .split('\n')
      .filter((path) => LINTED.test(path));
    expect(tracked.length).toBeGreaterThan(1000);
    const wrong = tracked.filter((path) => {
      const groups = LINT_GROUPS.filter((group) => argsName(group, path));
      return groups.length !== 1 || groups[0] !== groupOf(path);
    });
    expect(wrong).toEqual([]);
  });

  // Purpose: changed files go to one lint run per group, in the groups' order, and an empty group gets no run.
  it('sorts paths into their groups', () => {
    const runs = byGroup(['src/core/x.ts', 'src/app/A.tsx', 'src/app/B.tsx']);
    expect(runs.map(({ group, paths }) => [group.name, paths])).toEqual([
      ["src/app's code", ['src/app/A.tsx', 'src/app/B.tsx']],
      ['the rest', ['src/core/x.ts']],
    ]);
  });

  // Purpose: the line after each group names its memory, and warns once the live heap passes WARN_MB, not at it.
  it("prints each group's memory and warns near the cap", () => {
    expect(groupLine('src/modules', true, 90, { live: WARN_MB, rss: 3900 })).toBe(
      'lint: src/modules: passed after 90 s, live heap 3072 MB, peak memory 3900 MB (heap cap 4096 MB)',
    );
    expect(groupLine('src/modules', false, 90, { live: WARN_MB + 1, rss: 4000 })).toContain(
      "lint: WARNING: src/modules's live heap passed 3072 MB, near the cap",
    );
    expect(groupLine('the rest', false, 5, null)).toBe('lint: the rest: FAILED after 5 s, memory not read (heap cap 4096 MB)');
    // The type check prints the same lines under its own name, and names its own list.
    expect(groupLine('the code', true, 5, { live: WARN_MB + 1, rss: 4000 }, { tool: 'types', list: 'TYPE_GROUPS' })).toContain(
      "\ntypes: WARNING: the code's live heap passed 3072 MB, near the cap: split it in TYPE_GROUPS.",
    );
  });

  // Purpose: a process started with lint-peak.mjs prints a memory line that readPeak reads.
  it('reads the memory line a lint process prints', () => {
    const run = spawnSync(process.execPath, ['--import', './scripts/lint-peak.mjs', '-e', 'Array.from({ length: 1e5 })'], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(run.status).toBe(0);
    const peak = readPeak(run.stderr);
    expect(peak?.live).toBeGreaterThan(0);
    expect(peak?.rss).toBeGreaterThan(0);
    expect(readPeak('no line here')).toBeNull();
  });
});
