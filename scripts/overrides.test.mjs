// The `overrides` line in package.json is a workaround with an end (#1600): it gives workbox-build a newer `glob` than
// the one it asks for, because no release it accepts is free of security advisories.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
const manifest = read('package.json');
const { packages } = read('package-lock.json');

describe('the glob override for workbox-build', () => {
  // Purpose: the build uses a glob without the advisories (14 or later), whatever workbox-build asks for.
  it('installs glob 14 or later', () => {
    const installed = Object.entries(packages).filter(([place]) => place.endsWith('node_modules/glob'));
    expect(installed.length).toBeGreaterThan(0);
    for (const [place, { version }] of installed) expect(Number(version.split('.')[0]), place).toBeGreaterThanOrEqual(14);
  });

  // Purpose: when an update of workbox-build asks for another glob, the workaround is looked at again, not forgotten.
  it('is still needed: workbox-build asks for glob 11', () => {
    expect(manifest.overrides['workbox-build'].glob).toBeDefined();
    expect(
      packages['node_modules/workbox-build'].dependencies.glob,
      'workbox-build asks for another glob now: remove its line from "overrides" in package.json, run npm install and npm audit, and delete this test',
    ).toMatch(/^\^11\./);
  });
});
