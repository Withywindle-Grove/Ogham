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
  it('goes on for the main project and stops for any other link, or none', async () => {
    const { MAIN_PROJECT_REF, linkedProjectProblem } = await lib();
    expect(linkedProjectProblem(MAIN_PROJECT_REF)).toBeNull();
    expect(linkedProjectProblem(`${MAIN_PROJECT_REF}\n`)).toBeNull();
    expect(linkedProjectProblem('abcdefghijklmnopqrst')).toMatch(/not the main project/);
    for (const none of ['', '  \n', undefined, null]) expect(linkedProjectProblem(none), String(none)).toMatch(/isn't linked/);
  });

  it('checks for the same main project as db:push:test', async () => {
    const { MAIN_PROJECT_REF } = await lib();
    expect(MAIN_PROJECT_REF).toMatch(/^[a-z]{20}$/);
    expect(source('db-push-test.mjs')).toContain(`const MAIN_PROJECT_REF = '${MAIN_PROJECT_REF}';`);
  });

  it('reads the CLI’s link and checks it before it asks for a dump', async () => {
    const { LINKED_REF_FILE } = await lib();
    expect(LINKED_REF_FILE).toBe('supabase/.temp/project-ref');
    const backup = source('db-backup.mjs');
    const read = backup.indexOf('readFileSync(LINKED_REF_FILE');
    const check = backup.indexOf('linkedProjectProblem(');
    expect(read).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(read);
    expect(check).toBeLessThan(backup.indexOf('npx supabase db dump'));
  });

  // Purpose (review of #414): the CLI can dump another project than the link file names (its --project-ref flag, then
  // SUPABASE_PROJECT_ID, win over supabase/.temp/project-ref), so the backup goes on only when the dump script itself
  // names the main project, in its host or its user; and the refusal never repeats the script or any of its values.
  it('goes on only when the dump script itself names the main project, and never repeats the script', async () => {
    const { MAIN_PROJECT_REF, dumpTargetProblem } = await lib();
    const script = (host, user) => `export PGHOST="${host}"\nexport PGUSER="${user}"\nexport PGPASSWORD="not-a-real-password"\npg_dump --schema-only\n`;
    expect(dumpTargetProblem(script(`db.${MAIN_PROJECT_REF}.supabase.co`, 'cli_login_postgres'))).toBeNull();
    expect(dumpTargetProblem(script('aws-0-eu-west-2.pooler.supabase.com', `cli_login_postgres.${MAIN_PROJECT_REF}`))).toBeNull();
    const other = dumpTargetProblem(script('db.abcdefghijklmnopqrst.supabase.co', 'cli_login_postgres'));
    expect(other).toMatch(/not the main project/);
    expect(other).toMatch(/SUPABASE_PROJECT_ID/);
    expect(other).not.toMatch(/not-a-real-password|abcdefghijklmnopqrst|PGHOST|pooler/);
    // A longer name that only contains the main project's ref is not the main project.
    expect(dumpTargetProblem(script(`db.x${MAIN_PROJECT_REF}.supabase.co`, 'cli_login_postgres'))).toMatch(/not the main project/);
    for (const nothing of ['', undefined, null]) expect(dumpTargetProblem(nothing), String(nothing)).toMatch(/not the main project/);
  });

  // Purpose (#429): the main project's ref counts only where it names the target, in the host (db.<ref>.supabase.co)
  // or the pooler's user (<role>.<ref>); the ref anywhere else in the script (the password, the database name, a query
  // string, a longer host) does not make another project's dump pass.
  it('counts the main project only in the host or the pooler user, nowhere else in the script', async () => {
    const { MAIN_PROJECT_REF: ref, dumpTargetProblem } = await lib();
    const script = ({ host = 'db.abcdefghijklmnopqrst.supabase.co', user = 'cli_login_postgres', password = 'not-a-real-password', database = 'postgres', extra = '' }) =>
      `export PGHOST="${host}"\nexport PGPORT="5432"\nexport PGUSER="${user}"\nexport PGPASSWORD="${password}"\nexport PGDATABASE="${database}"\n${extra}pg_dump --schema-only\n`;
    expect(dumpTargetProblem(script({ host: `db.${ref}.supabase.co` }))).toBeNull();
    expect(dumpTargetProblem(script({ host: 'aws-0-eu-west-2.pooler.supabase.com', user: `postgres.${ref}` }))).toBeNull();
    const elsewhere = {
      'the password': script({ password: ref }),
      'the database name': script({ database: ref }),
      'a query string': script({ extra: `# https://supabase.com/dashboard?ref=${ref}\n` }),
      'a host that only starts with it': script({ host: `db.${ref}.supabase.co.lantern.example` }),
      'a pooler user that only starts with it': script({ host: 'aws-0-eu-west-2.pooler.supabase.com', user: `postgres.${ref}.bog` }),
      'a comment naming the host': script({ extra: `# was db.${ref}.supabase.co\n` }),
    };
    for (const [where, text] of Object.entries(elsewhere)) expect(dumpTargetProblem(text), where).toMatch(/not the main project/);
  });

  // Purpose (review of #438): the main project's pooler user counts only when the host is the pooler; a direct host of
  // another project with that user still dumps the other project.
  it('counts the pooler user only when the host is the pooler', async () => {
    const { MAIN_PROJECT_REF: ref, dumpTargetProblem } = await lib();
    const script = (host, user) => `export PGHOST="${host}"\nexport PGUSER="${user}"\npg_dump --schema-only\n`;
    expect(dumpTargetProblem(script('aws-0-eu-west-2.pooler.supabase.com', `postgres.${ref}`))).toBeNull();
    expect(dumpTargetProblem(script('db.abcdefghijklmnopqrst.supabase.co', `postgres.${ref}`))).toMatch(/not the main project/);
    expect(dumpTargetProblem(script('pooler.supabase.com.lantern.example', `postgres.${ref}`))).toMatch(/not the main project/);
  });

  // Purpose (review of #438): bash takes the last export, so a second host after the main one decides the target; and a
  // host set any other way than one plain export line (a second PGHOST= the reader skips, -h, --host or a URL) stops
  // the backup, as the reader can't be sure which host bash would use.
  it('reads the host bash would use, and stops when the host is set any other way', async () => {
    const { MAIN_PROJECT_REF: ref, dumpTargetProblem } = await lib();
    const main = `export PGHOST="db.${ref}.supabase.co"\nexport PGUSER="cli_login_postgres"\n`;
    expect(dumpTargetProblem(`${main}pg_dump --schema-only\n`)).toBeNull();
    const other = {
      'the main host first, another second': `${main}export PGHOST="db.abcdefghijklmnopqrst.supabase.co"\npg_dump\n`,
      'a second PGHOST= the reader skips': `${main}PGHOST=db.abcdefghijklmnopqrst.supabase.co pg_dump\n`,
      'a second PGUSER= the reader skips': `${main}PGUSER=postgres pg_dump\n`,
      'a host flag -h': `${main}pg_dump -h db.abcdefghijklmnopqrst.supabase.co\n`,
      'a host flag --host': `${main}pg_dump --host=db.abcdefghijklmnopqrst.supabase.co\n`,
      'a connection URL': `${main}pg_dump postgresql://postgres@db.abcdefghijklmnopqrst.supabase.co/postgres\n`,
    };
    for (const [where, text] of Object.entries(other)) expect(dumpTargetProblem(text), where).toMatch(/not the main project/);
  });

  // Purpose (review of #438): the dump runs without PGHOSTADDR or PGSERVICE from the caller's environment, either of
  // which could send pg_dump to another server than the host the check read.
  it('runs the dump without PGHOSTADDR or PGSERVICE', () => {
    const backup = source('db-backup.mjs');
    const env = backup.slice(backup.indexOf('spawnSync(BASH'));
    expect(env).toMatch(/PGHOSTADDR/);
    expect(env).toMatch(/PGSERVICE/);
  });

  // Purpose (review of #414): db-backup.mjs checks each dump script before it runs it, never after.
  it('checks each dump script before it runs it', async () => {
    const backup = source('db-backup.mjs');
    const asked = backup.indexOf('npx supabase db dump');
    const checked = backup.indexOf('dumpTargetProblem(');
    expect(checked).toBeGreaterThan(asked);
    expect(checked).toBeLessThan(backup.indexOf('spawnSync(BASH'));
  });

  // Purpose (review of #414): with no link at all, the backup says to link the main project in this folder
  // (`supabase link`), as the CLI reads the link from the folder it runs in.
  it('says to link the main project in this folder when there is no link', async () => {
    const { linkedProjectProblem } = await lib();
    for (const none of ['', undefined]) {
      expect(linkedProjectProblem(none)).toMatch(/in this folder/);
      expect(linkedProjectProblem(none)).toMatch(/supabase link/);
    }
  });
});
