// Database access-rule tests (`npm run test:db`): locally against the shared TEST project, with settings from
// .env.test; on GitHub against a throwaway local Supabase, with settings from environment variables (which
// win over .env.test). On the PC and in a cloud thread, `npm run db:local` writes .env.test.local, which wins over .env.test, to use a
// local Supabase instead (docs/testing.md, "A local test database"). Never the main project. See docs/testing.md.
/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';

// SUPABASE_TEST_DB_URL: the test project's database address, for the tests that run SQL themselves (float-columns.test.ts,
// place-words-357-stored-types.test.ts; sqlTarget.ts) when VITE_SUPABASE_URL is the test project; empty in CI, where
// they use the local Supabase.
// HIDDEN_CANARY_FULL: "1" runs the hidden-values canary's full set (hidden-canary.test.ts); CI sets it at night and in a
// run by hand.
// CLAUDE_CODE_REMOTE: "true" in a cloud thread, where the tests refuse a hosted database (testProject.ts).
const KEYS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_TEST_DB_URL', 'HIDDEN_CANARY_FULL', 'CLAUDE_CODE_REMOTE'] as const;

export default defineConfig(() => {
  const all = loadEnv('test', '.', '');
  const env = Object.fromEntries(KEYS.map((key) => [key, all[key] ?? '']));
  // As `inCloud` in scripts/github-check.mjs: a session on Francis's PC is no cloud thread.
  if (all.OS === 'Windows_NT') env.CLAUDE_CODE_REMOTE = '';
  return {
    test: {
      include: ['supabase/tests/**/*.test.ts'],
      env,
      // One test file at a time: they share one database.
      fileParallelism: false,
      // Each test talks to a server over the internet; allow for a slow moment on the free tier.
      testTimeout: 20_000,
    },
  };
});
