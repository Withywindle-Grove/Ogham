// Where a database test's raw SQL goes (through runSql, sqlQuery.mjs): the same database the other database tests use.
// `--local` when they use the local Supabase (CI), or `--db-url` with SUPABASE_TEST_DB_URL (.env.test) when they use
// the test project, and only if that address is the same project's. Never the main project. Shared by the float check
// (float-columns.test.ts) and the place words' check (place-words-357-stored-types.test.ts).
// A local Supabase in a slot other than 0 (`npm run db:local`, its ports moved up) names its own database in
// SUPABASE_TEST_DB_URL (.env.test.local): `--local` would reach slot 0's ports, so that address is used instead.
import { IN_CLOUD, MAIN_PROJECT_REF, refuseHostedInCloud } from './testProject.ts';

const LOCAL_DB = /^postgres(ql)?:\/\/[^@/]+@(127\.0\.0\.1|localhost):\d+\//;

/** The CLI's arguments naming the database the other database tests use; throws when it is not the test project's. */
export function sqlTarget(env: Record<string, string | undefined> = import.meta.env, cloud = IN_CLOUD): string[] {
  const apiUrl = env.VITE_SUPABASE_URL?.trim() ?? '';
  if (/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(apiUrl)) {
    const localDb = env.SUPABASE_TEST_DB_URL?.trim() ?? '';
    if (!localDb) return ['--local'];
    if (!LOCAL_DB.test(localDb)) throw new Error('VITE_SUPABASE_URL is a local Supabase but SUPABASE_TEST_DB_URL is not on this computer: give the local database\'s address, or leave it empty.');
    return ['--db-url', localDb];
  }
  refuseHostedInCloud(cloud); // Before the messages below: they ask for an address that a cloud thread never gets (#1950).
  const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(apiUrl)?.[1];
  if (!ref) throw new Error('A check that runs SQL needs VITE_SUPABASE_URL in .env.test: the test project, or a local Supabase (see docs/testing.md).');
  if (ref === MAIN_PROJECT_REF) throw new Error('VITE_SUPABASE_URL points at the main project. Use the test project.');
  const dbUrl = env.SUPABASE_TEST_DB_URL?.trim() ?? '';
  if (!dbUrl) throw new Error('A check that runs SQL needs SUPABASE_TEST_DB_URL in .env.test, the test project\'s database address (see docs/testing.md).');
  if (dbUrl.includes(MAIN_PROJECT_REF)) throw new Error('SUPABASE_TEST_DB_URL points at the main project. Use the test project.');
  if (!dbUrl.includes(ref)) throw new Error('SUPABASE_TEST_DB_URL is not the database of the project in VITE_SUPABASE_URL: give the same project\'s.');
  return ['--db-url', dbUrl];
}
