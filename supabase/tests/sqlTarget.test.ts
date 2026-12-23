// Where the SQL checks send their SQL (sqlTarget.ts). Needs no database.
// Purposes:
//   1. With a local Supabase and no database address (CI), the checks use the CLI's `--local`.
//   2. With a local Supabase and a local database address (`npm run db:local`, a slot), they use that address.
//   3. With a local Supabase and a database address off this computer, they stop, so a local run never reaches a
//      hosted database.
//   4. With the test project, they use its own database address, and never the main project's.
//   5. In a cloud thread they never use the test project: only a database on that machine.
import { describe, expect, it } from 'vitest';
import { sqlTarget } from './sqlTarget.ts';
import { MAIN_PROJECT_REF } from './testProject.ts';

const LOCAL_API = 'http://127.0.0.1:54421';

describe('sqlTarget', () => {
  it('uses --local with a local Supabase and no database address (purpose 1)', () => {
    expect(sqlTarget({ VITE_SUPABASE_URL: LOCAL_API, SUPABASE_TEST_DB_URL: '' })).toEqual(['--local']);
  });

  it("uses a slot's own local database address (purpose 2)", () => {
    const db = 'postgresql://postgres:postgres@127.0.0.1:54422/postgres?sslmode=disable';
    expect(sqlTarget({ VITE_SUPABASE_URL: LOCAL_API, SUPABASE_TEST_DB_URL: db })).toEqual(['--db-url', db]);
  });

  it('stops when the API is local but the database address is not (purpose 3)', () => {
    const hosted = 'postgresql://postgres.inventedref:pw@aws-0-invented.pooler.supabase.com:5432/postgres';
    expect(() => sqlTarget({ VITE_SUPABASE_URL: LOCAL_API, SUPABASE_TEST_DB_URL: hosted })).toThrow(/not on this computer/);
  });

  it("uses the test project's own database address, never the main project's (purpose 4)", () => {
    const db = 'postgresql://postgres.inventedref:pw@aws-0-invented.pooler.supabase.com:5432/postgres';
    expect(sqlTarget({ VITE_SUPABASE_URL: 'https://inventedref.supabase.co', SUPABASE_TEST_DB_URL: db }, false)).toEqual(['--db-url', db]);
    expect(() => sqlTarget({ VITE_SUPABASE_URL: `https://${MAIN_PROJECT_REF}.supabase.co`, SUPABASE_TEST_DB_URL: db })).toThrow(/main project/);
  });

  it('stops on the test project in a cloud thread, and still takes a local database there (purpose 5)', () => {
    const db = 'postgresql://postgres.inventedref:pw@aws-0-invented.pooler.supabase.com:5432/postgres';
    expect(() => sqlTarget({ VITE_SUPABASE_URL: 'https://inventedref.supabase.co', SUPABASE_TEST_DB_URL: db }, true)).toThrow(/cloud thread/);
    expect(sqlTarget({ VITE_SUPABASE_URL: LOCAL_API, SUPABASE_TEST_DB_URL: '' }, true)).toEqual(['--local']);
  });
});
