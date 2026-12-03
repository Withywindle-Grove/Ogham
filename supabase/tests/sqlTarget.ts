// Where a database test's raw SQL goes (through runSql, sqlQuery.mjs): the same database the other database tests use.
// `--local` when they use the local Supabase (CI), or `--db-url` with SUPABASE_TEST_DB_URL (.env.test) when they use
// the test project, and only if that address is the same project's. Never the main project. Shared by the float check
// (float-columns.test.ts) and the place words' check (place-words-357-stored-types.test.ts).
import { MAIN_PROJECT_REF } from './testProject.ts';

/** The CLI's arguments naming the database the other database tests use; throws when it is not the test project's. */
export function sqlTarget(): string[] {
  const apiUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  if (/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(apiUrl)) return ['--local'];
  const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(apiUrl)?.[1];
  if (!ref) throw new Error('A check that runs SQL needs VITE_SUPABASE_URL in .env.test: the test project, or a local Supabase (see docs/testing.md).');
  if (ref === MAIN_PROJECT_REF) throw new Error('VITE_SUPABASE_URL points at the main project. Use the test project.');
  const dbUrl = (import.meta.env.SUPABASE_TEST_DB_URL as string | undefined)?.trim() ?? '';
  if (!dbUrl) throw new Error('A check that runs SQL needs SUPABASE_TEST_DB_URL in .env.test, the test project\'s database address (see docs/testing.md).');
  if (dbUrl.includes(MAIN_PROJECT_REF)) throw new Error('SUPABASE_TEST_DB_URL points at the main project. Use the test project.');
  if (!dbUrl.includes(ref)) throw new Error('SUPABASE_TEST_DB_URL is not the database of the project in VITE_SUPABASE_URL: give the same project\'s.');
  return ['--db-url', dbUrl];
}
