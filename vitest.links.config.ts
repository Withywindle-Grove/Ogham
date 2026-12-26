// The raw link finder's run (`npm run links:raw`; docs/testing.md): the app's own screen tests with links in every pack
// text (src/testing/setupRawLinks.ts). A test's own result does not count here, only what its page showed.
import { defineConfig } from 'vitest/config';
import app from './vite.config.ts';

export default defineConfig({
  ...app,
  test: {
    ...app.test,
    include: ['src/**/*.test.tsx'],
    // The finder's own test draws a raw mark on purpose.
    exclude: ['node_modules/**', 'src/testing/rawLinks.test.tsx'],
    setupFiles: [...(app.test?.setupFiles as string[]), 'src/testing/setupRawLinks.ts'],
    reporters: ['./scripts/links-raw-reporter.mjs'],
  },
});
