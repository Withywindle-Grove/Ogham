// Set up before each app test in a run of the raw link finder (vitest.links.config.ts): the stand-in's packs hold links,
// and what a test's page shows raw goes to the file the run reads (scripts/links-raw-reporter.mjs).
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { linkedWorld, watchRawLinks } from './rawLinks.ts';

vi.mock('./fakeDb.ts', async (original) => {
  const real = await original<typeof import('./fakeDb.ts')>();
  return { ...real, createFakeDb: (...given: Parameters<typeof real.createFakeDb>) => linkedWorld(real.createFakeDb(...given)) };
});

let stop = () => {};
beforeAll(() => {
  if (typeof document === 'undefined') return;
  const seen = new Set<string>();
  stop = watchRawLinks((raw) => {
    const key = `${raw.place}|${raw.text}`;
    if (seen.has(key)) return;
    seen.add(key);
    const { testPath = '', currentTestName = '' } = expect.getState();
    // The run's own reporter (scripts/links-raw-reporter.mjs) reads these lines.
    console.log(`RAW-LINK ${JSON.stringify({ ...raw, file: testPath.replace(/^.*?\/src\//, 'src/'), test: currentTestName })}`);
  });
});
afterAll(() => stop());
