// @vitest-environment node
// The libraries' own files in the build (src/buildChunks.ts, #1603): a release that changes only our code leaves their
// names as they were, so a device that has them does not fetch them again.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const folder = mkdtempSync(path.join(tmpdir(), 'ogham-chunks-'));

/** The app's scripts as `npm run build` makes them. `edit` stands for a release: it adds a line to src/main.tsx. */
async function scripts(name, edit = '') {
  const release = {
    name: 'a-release',
    transform: (code, id) => (edit && id.endsWith('/src/main.tsx') ? `${code}\n${edit}` : null),
  };
  const made = await build({
    root: ROOT,
    configFile: path.join(ROOT, 'vite.config.ts'),
    mode: 'production',
    logLevel: 'silent',
    plugins: [release],
    build: { outDir: path.join(folder, name), emptyOutDir: true },
  });
  return made.output.filter((file) => file.type === 'chunk');
}

const chunkOf = (chunks, library) => chunks.find((chunk) => chunk.moduleIds.some((id) => id.includes(`/node_modules/${library}/`)));

describe('the libraries have their own files in the build', () => {
  let before;
  let after;
  beforeAll(async () => {
    // The test runner says "test", which would build React's development version.
    vi.stubEnv('NODE_ENV', 'production');
    before = await scripts('before');
    after = await scripts('after', 'console.info("the next release");');
  }, 120_000);
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true, force: true });
  });

  // Purpose: a release that changes only our code gives the start file a new name (so the test sees a real change).
  it('gives our own start file a new name', () => {
    const start = (chunks) => chunks.find((chunk) => chunk.isEntry).fileName;
    expect(start(after)).not.toBe(start(before));
  });

  // Purpose: the same release leaves each big library's file with the name it had, so nobody downloads it again.
  it.each(['react-dom', '@supabase/supabase-js', 'dexie'])('keeps the name of the file that holds %s', (library) => {
    expect(chunkOf(after, library).fileName).toBe(chunkOf(before, library).fileName);
  });

  // Purpose: a library's file holds no code of ours, so our changes can't rename it.
  it.each(['react-dom', '@supabase/supabase-js', 'dexie'])('keeps our code out of the file that holds %s', (library) => {
    const ours = chunkOf(before, library).moduleIds.filter((id) => !id.includes('/node_modules/'));
    expect(ours).toEqual([]);
  });

  // Purpose: the sign-in page does not wait for the device store's library, which only the signed-in screens use.
  it('does not load dexie at the start', () => {
    const byName = new Map(before.map((chunk) => [chunk.fileName, chunk]));
    const loaded = new Set();
    const load = (name) => {
      if (loaded.has(name) || !byName.has(name)) return;
      loaded.add(name);
      byName.get(name).imports.forEach(load);
    };
    load(before.find((chunk) => chunk.isEntry).fileName);
    expect(loaded.has(chunkOf(before, 'dexie').fileName)).toBe(false);
  });
});
