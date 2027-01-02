// The pack walk's run (`npm run pack:walk`, scripts/pack-walk.mjs; docs/testing.md): its one file, which `npm test` does
// not take. The packs come from the paths in PACK_WALK, read here and handed over in memory. Nothing is written in the
// repository: the runner keeps its results in the computer's own temporary folder.
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { defineConfig } from 'vitest/config';
import { readPackOrBundle } from './scripts/pack-bundle.mjs';
import app from './vite.config.ts';

const { paths, optionsOn } = JSON.parse(process.env.PACK_WALK ?? '{"paths":[],"optionsOn":false}');
const packs = await Promise.all(
  paths.map(async (path) => {
    const read = await readPackOrBundle(basename(path), readFileSync(path));
    return read.ok ? { name: read.name, text: read.text } : { name: '', text: '' };
  }),
);

export default defineConfig({
  ...app,
  cacheDir: join(tmpdir(), 'ogham-pack-walk'),
  test: {
    ...app.test,
    include: ['src/testing/packWalk/*.walk.tsx'],
    provide: { packWalk: { packs, optionsOn } },
    // A large book's classes take minutes: the walk has no time limit but the person who started it.
    testTimeout: 0,
    reporters: ['default'],
  },
});
