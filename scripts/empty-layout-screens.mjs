// Playwright global setup for playwright.chromium.config.ts (menu put-away retro, change 5, #1242).
// It empties test-results/layout-screens/ once at the start of a run, so a picture there is always from this run.
// The folder itself stays. CI starts from a clean checkout and uses playwright.config.ts, which does not run this.
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const LAYOUT_SCREENS = join('test-results', 'layout-screens');

/** Remove everything inside `dir`, keep `dir`, and create it when missing. Returns the count removed. */
export function emptyFolder(dir) {
  mkdirSync(dir, { recursive: true });
  const names = readdirSync(dir);
  for (const name of names) rmSync(join(dir, name), { recursive: true, force: true });
  return names.length;
}

export default function globalSetup() {
  emptyFolder(LAYOUT_SCREENS);
}
