// Tests for scripts/loops-overlap.mjs (retro of the device copy loop, finding 4): it lists the files that open loops'
// pull requests share, so the driver and the coordinator see a meeting before the briefs, not at a merge.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { overlaps, parseArgs, run } from './loops-overlap.mjs';

const dirs = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const check = (pulls, argv = []) => {
  const dir = mkdtempSync(join(tmpdir(), 'loops-overlap-'));
  dirs.push(dir);
  const file = join(dir, 'data.json');
  writeFileSync(file, JSON.stringify(pulls.error ? pulls : { pulls }));
  const lines = [];
  const code = run(argv, { cwd: dir, env: { OGHAM_LOOPS_OVERLAP_DATA: file }, log: (l) => lines.push(l) });
  return { code, out: lines.join('\n') };
};

const pulls = [
  { number: 908, title: 'Spec: device copy', branch: 'device-copy', files: ['src/store/useCampaignStore.ts', 'src/a.ts', 'tests/layout/harness.tsx'] },
  { number: 876, title: 'Spec: speed batch', branch: 'speed-batch', files: ['src/store/useCampaignStore.ts', 'tests/layout/harness.tsx', 'src/b.ts'] },
  { number: 904, title: 'Spec: scene', branch: 'scene', files: ['src/c.ts'] },
  { number: 950, title: 'Fix a typo', branch: 'typo', files: ['src/a.ts'] },
];

describe('overlaps', () => {
  // Each pair that shares a file is listed once, with the shared files sorted; a loop alone is not listed.
  it('lists each pair of loops that share a file', () => {
    const loops = [
      { label: 'A', files: ['x', 'z', 'y'] },
      { label: 'B', files: ['y', 'x'] },
      { label: 'C', files: ['q'] },
    ];
    expect(overlaps(loops)).toEqual([{ a: 'A', b: 'B', files: ['x', 'y'] }]);
  });
});

describe('parseArgs', () => {
  // The options are read, and anything else is refused.
  it('reads --pr, --branch and --all, and refuses others', () => {
    expect(parseArgs(['--pr', '908', '--all'])).toMatchObject({ pr: 908, all: true });
    expect(parseArgs(['--branch', 'level-up'])).toMatchObject({ branch: 'level-up' });
    expect(parseArgs(['--pr', 'x']).error).toBeDefined();
  });
});

describe('run', () => {
  // By default only spec pull requests count: the device copy and speed batch loops share two files.
  it('prints the files that open spec pull requests share', () => {
    const { code, out } = check(pulls);
    expect(code).toBe(0);
    expect(out).toContain('#908 Spec: device copy  and  #876 Spec: speed batch: 2 shared file(s)');
    expect(out).toContain('  src/store/useCampaignStore.ts');
    expect(out).not.toContain('#950');
  });

  // --all takes every open pull request into main.
  it('takes every pull request with --all', () => {
    expect(check(pulls, ['--all']).out).toContain('#908 Spec: device copy  and  #950 Fix a typo: 1 shared file(s)');
  });

  // --pr keeps only the pairs that hold that pull request.
  it('prints only the pairs of one pull request with --pr', () => {
    const { out } = check(pulls, ['--pr', '904']);
    expect(out).toContain('#904 Spec: scene shares no file with another open loop');
    expect(out).not.toContain('2 shared file(s)');
  });

  // An unreadable GitHub is said, not taken as "no overlap".
  it('fails as not checked when GitHub cannot be read', () => {
    const { code, out } = check({ error: 'HTTP 401' });
    expect(code).toBe(3);
    expect(out).toContain('not checked');
  });
});
