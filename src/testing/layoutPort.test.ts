// The layout checks' server port: each worktree gets its own, so a local picture run never tests another folder's code.
import { describe, expect, it } from 'vitest';
import { CI_PORT, LOCAL_PORT_COUNT, LOCAL_PORT_FIRST, layoutPort } from './layoutPort.ts';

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

  // CI keeps its present port, whatever the folder.
  it('keeps 5180 in CI', () => {
    expect(CI_PORT).toBe(5180);
    expect(layoutPort({ CI: 'true' }, '/home/runner/work/a')).toBe(5180);
    expect(layoutPort({ CI: 'true' }, '/home/runner/work/b')).toBe(5180);
  });
});
