// Tests for scripts/pictures-tip.mjs (retro of Pack tab 10a, finding 3): it puts each frame beside the tip's built
// pictures in one folder that a later Chromium run cannot empty, so a delta review always has its pairs.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { matchesFrame, pairsText, parseArgs, picturesFor, pickCiRun, run } from './pictures-tip.mjs';

const TIP = 'a'.repeat(40);
let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pictures-tip-test-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('parseArgs', () => {
  // A branch, a page and at least one id are needed; anything else is refused with a reason.
  it('reads the branch, the page, the ids and --out, and refuses what is missing', () => {
    expect(parseArgs(['b', 'p.html', '85-A1', '85-B1', '--out', 'x'])).toEqual({ branch: 'b', page: 'p.html', ids: ['85-A1', '85-B1'], out: 'x' });
    expect(parseArgs(['b', 'p.html']).error).toMatch(/frame id/);
    expect(parseArgs(['b', 'p.txt', '1']).error).toMatch(/mockup page/);
    expect(parseArgs(['b', 'p.html', '1', '--fast']).error).toMatch(/unknown option/);
  });
});

describe('matchesFrame', () => {
  // A picture is the frame's when its name is the id, starts with it, holds it between dashes or ends with it, case aside;
  // a longer id that starts the same (85-A1b) is another frame's.
  it('matches the id as a whole part of the name only', () => {
    expect(matchesFrame('layout-screens/85-A1-pack-tab-1180-light.png', '85-A1')).toBe(true);
    expect(matchesFrame('lr6-85-a1-1180-dark.png', '85-A1')).toBe(true);
    expect(matchesFrame('pack-85-A1.png', '85-A1')).toBe(true);
    expect(matchesFrame('85-A1.png', '85-A1')).toBe(true);
    expect(matchesFrame('85-A1b-pack-1180-light.png', '85-A1')).toBe(false);
    expect(matchesFrame('185-A1-pack.png', '85-A1')).toBe(false);
  });
});

describe('picturesFor', () => {
  // Only pictures under layout-screens/ count: a failing test's own screenshot is not a built screen.
  it('keeps layout-screens pictures per id and leaves out the rest', () => {
    const found = picturesFor(['layout-screens/85-A1-x.png', 'layout/some-test/85-A1-failed.png', 'layout-screens/85-B1-y.png', 'layout-screens/notes.txt'], ['85-A1', '85-C1']);
    expect(found.get('85-A1')).toEqual(['layout-screens/85-A1-x.png']);
    expect(found.get('85-C1')).toEqual([]);
  });
});

describe('pickCiRun', () => {
  const full = (id, status = 'completed', drop = []) => ({
    id,
    status,
    artifacts: Array.from({ length: 12 }, (_, i) => i + 1).flatMap((n) => [
      { id: id * 100 + n, name: `layout-screens-index-${n}`, expired: drop.includes(n) },
      { id: id * 1000 + n, name: `layout-screens-${n}`, expired: false },
    ]),
  });
  // The newest completed run that kept every shard wins; a run still going, or one with an expired shard, is passed over.
  it('takes the newest completed run with all twelve shards kept', () => {
    expect(pickCiRun([full(3, 'in_progress'), full(2, 'completed', [7]), full(1)])?.run.id).toBe(1);
    expect(pickCiRun([full(3, 'in_progress')])).toBeUndefined();
    expect(pickCiRun([{ id: 4, status: 'completed', artifacts: [] }])).toBeUndefined();
  });
});

describe('pairsText', () => {
  // A frame with no built picture says so in words, so the reviewer lists it under what it couldn't check.
  it('lists each frame with its built pictures, or says there is none', () => {
    const text = pairsText({ tip: TIP, page: 'm.html', source: 'Chromium', frames: new Map([['1', '1-frame.png']]), built: new Map([['1', []]]) });
    expect(text).toContain('- Frame: 1-frame.png');
    expect(text).toContain('- Built: no built picture');
  });
});

describe('run', () => {
  /** Fakes: a frames script that writes `<id>.png` for each id, git at the tip, and a Chromium run that draws `drawn`. */
  const fakes = ({ head = TIP, drawn = [], specs = 'tests/layout/pack.spec.ts', ci } = {}) => {
    const calls = { chromium: [] };
    const deps = {
      cwd: dir,
      log: () => {},
      frames: (_page, ids, out) => {
        for (const id of ids) writeFileSync(join(out, `${id}.png`), 'frame');
        return 0;
      },
      git: (...args) => {
        if (args[0] === 'rev-parse' && args[1] === 'HEAD') return head;
        if (args[0] === 'rev-parse') return TIP;
        if (args[0] === 'remote') return ci ? 'https://github.com/o/r.git' : 'file:///nowhere';
        if (args[0] === 'grep') return specs;
        return '';
      },
      chromium: (list) => {
        calls.chromium.push(list);
        const screens = join(dir, 'test-results', 'layout-screens');
        mkdirSync(screens, { recursive: true });
        for (const name of drawn) writeFileSync(join(screens, name), 'built');
        return 0;
      },
      gh: ci?.gh ?? (() => ({ error: 'offline' })),
      download: ci?.download ?? (() => false),
    };
    return { deps, calls };
  };
  const outDir = () => join(dir, 'test-results', 'pictures-tip', TIP.slice(0, 8));

  // With no full CI run, the specs that name the frame run in Chromium, and each pair lands in the tip's folder.
  it('pairs each frame with the Chromium run built pictures in one folder', () => {
    const { deps, calls } = fakes({ drawn: ['85-A1-pack-1180-light.png', 'other-1180-light.png'] });
    expect(run(['pack-tab', 'm.html', '85-A1'], deps)).toBe(0);
    expect(calls.chromium).toEqual([['tests/layout/pack.spec.ts']]);
    expect(readdirSync(outDir()).sort()).toEqual(['85-A1-built-85-A1-pack-1180-light.png', '85-A1-frame.png', 'pairs.md']);
    expect(readFileSync(join(outDir(), 'pairs.md'), 'utf8')).toContain('Chromium run on aaaaaaaa');
  });

  // A frame no built picture matches fails the run, so the brief cannot pass it off as paired.
  it('fails when a frame has no built picture', () => {
    const { deps } = fakes({ drawn: ['85-A1-pack-1180-light.png'] });
    expect(run(['pack-tab', 'm.html', '85-A1', '85-B1'], deps)).toBe(1);
    expect(readFileSync(join(outDir(), 'pairs.md'), 'utf8')).toMatch(/## 85-B1\n\n- Frame: 85-B1-frame.png\n- Built: no built picture/);
  });

  // A Chromium run off the tip would picture the wrong commit: it stops before running anything.
  it('refuses a Chromium run when the working tree is not at the tip', () => {
    const { deps, calls } = fakes({ head: 'b'.repeat(40) });
    expect(run(['pack-tab', 'm.html', '85-A1'], deps)).toBe(3);
    expect(calls.chromium).toEqual([]);
  });

  // A full CI run on the tip wins: only the shard whose index lists the frame's picture is downloaded, and no
  // Chromium run starts (the working tree need not be at the tip).
  it('takes the pictures from the newest full Check run on the tip', () => {
    const artifacts = Array.from({ length: 12 }, (_, i) => i + 1).flatMap((n) => [
      { id: 100 + n, name: `layout-screens-index-${n}`, expired: false },
      { id: 200 + n, name: `layout-screens-${n}`, expired: false },
    ]);
    const downloaded = [];
    const ci = {
      gh: (path) => (path.includes('/workflows/') ? { json: { workflow_runs: [{ id: 9, status: 'completed', html_url: 'https://ci/9' }] } } : { json: { artifacts } }),
      download: (_repo, id, to) => {
        downloaded.push(id);
        mkdirSync(join(to, 'layout-screens'), { recursive: true });
        if (id === 105) writeFileSync(join(to, 'layout-screens-index.txt'), 'layout-screens/85-A1-pack-1180-light.png\n');
        else if (id > 100 && id < 113) writeFileSync(join(to, 'layout-screens-index.txt'), 'layout-screens/other.png\n');
        if (id === 205) writeFileSync(join(to, 'layout-screens', '85-A1-pack-1180-light.png'), 'webkit');
        return true;
      },
    };
    const { deps, calls } = fakes({ head: 'b'.repeat(40), ci });
    expect(run(['pack-tab', 'm.html', '85-A1'], deps)).toBe(0);
    expect(calls.chromium).toEqual([]);
    expect(downloaded.filter((id) => id > 200)).toEqual([205]);
    expect(readFileSync(join(outDir(), '85-A1-built-85-A1-pack-1180-light.png'), 'utf8')).toBe('webkit');
    expect(readFileSync(join(outDir(), 'pairs.md'), 'utf8')).toContain('Check run https://ci/9');
  });
});
