// Tests for scripts/frames.mjs (retro of the encounter steps loop, finding 1a): it saves a mockup page's frames as
// pictures, so a reviewer can put each approved frame beside its built screen.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { chromiumPath, fileName, parseArgs, pickFrames, run } from './frames.mjs';

const dirs = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const page = () => {
  const dir = mkdtempSync(join(tmpdir(), 'frames-'));
  dirs.push(dir);
  const file = join(dir, '78-steps.html');
  writeFileSync(file, '<div data-frame="78-1"></div>');
  return { dir, file };
};

describe('parseArgs', () => {
  // A page, then frame ids; the pictures go to a folder named after the page unless --out names one.
  it('reads the page, the ids and the folder', () => {
    expect(parseArgs(['docs/x/78-steps.html', '78-1', '78-4'])).toMatchObject({ page: 'docs/x/78-steps.html', ids: ['78-1', '78-4'] });
    expect(parseArgs(['docs/x/78-steps.html']).out).toMatch(/frames[\\/]78-steps$/);
    expect(parseArgs(['a.html', '--out', '/tmp/o']).out).toBe('/tmp/o');
  });

  // No page, a page that is not HTML, or an unknown option is refused.
  it('refuses a missing page, a non-HTML file and an unknown option', () => {
    expect(parseArgs([]).error).toBeDefined();
    expect(parseArgs(['notes.md']).error).toBeDefined();
    expect(parseArgs(['a.html', '--bogus']).error).toBeDefined();
  });
});

describe('pickFrames', () => {
  // With no ids asked, every marked frame, each once; with ids, those; an id the page lacks is named.
  it('picks every frame, the asked ones, or says what is missing', () => {
    expect(pickFrames(['78-1', '78-2', '78-1'], [])).toEqual({ ids: ['78-1', '78-2'] });
    expect(pickFrames(['78-1', '78-2'], ['78-2'])).toEqual({ ids: ['78-2'] });
    expect(pickFrames(['78-1'], ['78-9'])).toEqual({ error: 'missing', missing: ['78-9'], marked: ['78-1'] });
    expect(pickFrames([], [])).toEqual({ error: 'none' });
  });
});

describe('fileName and chromiumPath', () => {
  // A frame id becomes a safe file name.
  it('makes a file name from an id', () => {
    expect(fileName('78-P4')).toBe('78-P4.png');
    expect(fileName('a b/c')).toBe('a-b-c.png');
  });

  // PW_CHROMIUM wins; else the cloud's Chromium where it exists; else Playwright's own.
  it('picks the Chromium to start', () => {
    expect(chromiumPath({ PW_CHROMIUM: '/x/chrome' }, () => true)).toBe('/x/chrome');
    expect(chromiumPath({}, () => true)).toBe('/opt/pw-browsers/chromium_headless_shell');
    expect(chromiumPath({}, () => false)).toBeUndefined();
  });
});

describe('run', () => {
  // The saved files are listed; the browser part is stood in for here.
  it('saves the frames the page marks', async () => {
    const { dir, file } = page();
    const lines = [];
    const save = async (_page, choose, out) => ({ saved: choose(['78-1', '78-4']).ids.map((id) => join(out, fileName(id))) });
    expect(await run([file, '--out', dir], { save, log: (l) => lines.push(l) })).toBe(0);
    expect(lines.join('\n')).toContain(join(dir, '78-4.png'));
  });

  // A page with no data-frame says so, and saves nothing.
  it('says when the page marks no frame', async () => {
    const { file } = page();
    const lines = [];
    expect(await run([file], { save: async (_p, choose) => choose([]), log: (l) => lines.push(l) })).toBe(1);
    expect(lines[0]).toContain('marks no frame');
  });

  // An id the page lacks is named, with the ids it has.
  it('names a frame the page does not have', async () => {
    const { file } = page();
    const lines = [];
    expect(await run([file, '78-9'], { save: async (_p, choose) => choose(['78-1']), log: (l) => lines.push(l) })).toBe(1);
    expect(lines[0]).toContain('has no frame 78-9. Its frames: 78-1');
  });

  // A page that cannot be read stops before the browser starts.
  it('stops on a page that is not there', async () => {
    let started = false;
    const save = async () => ((started = true), { saved: [] });
    expect(await run(['/no/such/page.html'], { save, log: () => {} })).toBe(3);
    expect(started).toBe(false);
  });
});
