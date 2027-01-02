// The layout checks' server port: each worktree gets its own, so a local picture run never tests another folder's code.
import { describe, expect, it } from 'vitest';
import { CI_PORT, LOCAL_PORT_COUNT, LOCAL_PORT_FIRST, layoutPort, sourcePort } from './layoutPort.ts';

describe('layoutPort', () => {
  // One folder always gets the same port, so its own server is found again on the next run.
  it('gives the same port for the same folder', () => {
    expect(layoutPort({}, '/home/lantern/wt-bog')).toBe(layoutPort({}, '/home/lantern/wt-bog'));
  });

  // Every folder's port stays inside 5200 to 5699, and two sibling folders differ.
  it('keeps every local port in the fixed range', () => {
    const ports = Array.from({ length: 200 }, (_, i) => layoutPort({}, `/home/lantern/wt-${i}`));
    for (const port of ports) {
      expect(port).toBeGreaterThanOrEqual(LOCAL_PORT_FIRST);
      expect(port).toBeLessThan(LOCAL_PORT_FIRST + LOCAL_PORT_COUNT);
      expect(Number.isInteger(port)).toBe(true);
    }
    expect(layoutPort({}, '/home/lantern/wt-bog')).not.toBe(layoutPort({}, '/home/lantern/wt-fen'));
  });

  // LAYOUT_PORT set by hand wins, locally and in CI alike.
  it('lets LAYOUT_PORT override', () => {
    expect(layoutPort({ LAYOUT_PORT: '5193' }, '/home/lantern/wt-bog')).toBe(5193);
    expect(layoutPort({ LAYOUT_PORT: '5193', CI: 'true' }, '/home/lantern/wt-bog')).toBe(5193);
  });

  // A mistyped LAYOUT_PORT (not a whole number from 1 to 65535) is ignored, so the run takes the port it would have
  // had without it (the folder's own, or 5180 in CI) rather than NaN and a confusing Playwright error.
  it('ignores a LAYOUT_PORT that is not a port', () => {
    const own = layoutPort({}, '/home/lantern/wt-bog');
    for (const typo of ['abc', '', ' ', '0', '-1', '70000', '65536', '5193abc', '1e3', '5193.5', '0x1451']) {
      expect(layoutPort({ LAYOUT_PORT: typo }, '/home/lantern/wt-bog'), typo).toBe(own);
      expect(layoutPort({ LAYOUT_PORT: typo, CI: 'true' }, '/home/lantern/wt-bog'), typo).toBe(CI_PORT);
    }
    expect(layoutPort({ LAYOUT_PORT: '65535' }, '/home/lantern/wt-bog')).toBe(65535);
    expect(layoutPort({ LAYOUT_PORT: ' 5193 ' }, '/home/lantern/wt-bog')).toBe(5193);
  });

  // CI keeps its present port, whatever the folder.
  it('keeps 5180 in CI', () => {
    expect(CI_PORT).toBe(5180);
    expect(layoutPort({ CI: 'true' }, '/home/runner/work/a')).toBe(5180);
    expect(layoutPort({ CI: 'true' }, '/home/runner/work/b')).toBe(5180);
  });
});

describe('the source pages (#2866)', () => {
  // On a computer one server gives both; beside built pages (CI, or LAYOUT_BUILT=1) the source files have their own.
  it('have a port of their own only beside built pages', () => {
    const folder = '/home/lantern/wt-bog';
    expect(sourcePort({}, folder)).toBe(layoutPort({}, folder));
    expect(sourcePort({ CI: 'true' }, folder)).toBe(6180);
    expect(sourcePort({ LAYOUT_BUILT: '1' }, folder)).toBe(layoutPort({}, folder) + 1000);
  });

  // The built pages hold no address of a source file or a package, so a spec that breaks one there would break nothing
  // and could still pass. Helpers count too; the one that names the source pages (sourcePages.ts) is not a use of them.
  it('are opened by every layout spec that names a source file or a package by its address', () => {
    const files = import.meta.glob<string>(['../../tests/layout/*.ts', '../../tests/*.ts', '!**/sourcePages.ts'], { query: '?raw', import: 'default', eager: true });
    const address = /['"`*(]\/(src|node_modules|@fs|@id|@vite)\/|\\\/(src|node_modules)\\\/|\*\.tsx?['"`]/;
    const named = Object.entries(files).filter(([, text]) => address.test(text));
    expect(named.length).toBeGreaterThanOrEqual(7);
    expect(named.filter(([, text]) => !text.includes('baseURL: SOURCE_PAGES')).map(([file]) => file)).toEqual([]);
  });
});
