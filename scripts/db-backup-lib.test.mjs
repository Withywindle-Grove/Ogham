// db:backup and the project it dumps (audit 2026-12-02, finding 8). The backup dumps whichever project the Supabase CLI
// is linked to and names the files main-…, so it must stop unless that project is the main one.
// Purposes:
//   1. The backup goes on only when the linked project (supabase/.temp/project-ref) is the main project; another
//      project (the test one), an empty ref or no link at all stops it with a plain reason.
//   2. The main project the backup checks for is the same one db:push:test refuses (scripts/db-push-test.mjs).
//   3. db-backup.mjs checks the link before it asks the CLI for a dump.
// The backup script itself is never run or imported here: its top level dumps whatever is linked.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Imported when the test runs, so this file loads before the helper exists (bq-6: the test comes first).
const LIB = './db-backup-lib.mjs';
const lib = () => import(/* @vite-ignore */ LIB);
const source = (name) => readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

describe('db:backup dumps only the main project', () => {
  it.fails('goes on for the main project and stops for any other link, or none', async () => {
    const { MAIN_PROJECT_REF, linkedProjectProblem } = await lib();
    expect(linkedProjectProblem(MAIN_PROJECT_REF)).toBeNull();
    expect(linkedProjectProblem(`${MAIN_PROJECT_REF}\n`)).toBeNull();
    expect(linkedProjectProblem('abcdefghijklmnopqrst')).toMatch(/not the main project/);
    for (const none of ['', '  \n', undefined, null]) expect(linkedProjectProblem(none), String(none)).toMatch(/isn't linked/);
  });

  it.fails('checks for the same main project as db:push:test', async () => {
    const { MAIN_PROJECT_REF } = await lib();
    expect(MAIN_PROJECT_REF).toMatch(/^[a-z]{20}$/);
    expect(source('db-push-test.mjs')).toContain(`const MAIN_PROJECT_REF = '${MAIN_PROJECT_REF}';`);
  });

  it.fails('reads the CLI’s link and checks it before it asks for a dump', async () => {
    const { LINKED_REF_FILE } = await lib();
    expect(LINKED_REF_FILE).toBe('supabase/.temp/project-ref');
    const backup = source('db-backup.mjs');
    const read = backup.indexOf('readFileSync(LINKED_REF_FILE');
    const check = backup.indexOf('linkedProjectProblem(');
    expect(read).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(read);
    expect(check).toBeLessThan(backup.indexOf('npx supabase db dump'));
  });
});
