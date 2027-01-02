// The pure parts of the sandbox copy (issue #771): its arguments, which project it may aim at, the table lists, and
// the SQL and paths it builds. The copy itself is tested against a database in supabase/tests/sandbox-copy-771.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  APP_TABLES,
  COPY_TABLES,
  DRY_RUN_MARK,
  HAND_TABLES,
  MAIN_PROJECT_REF,
  OVERRIDES,
  SCOPES,
  SKIP_TABLES,
  copySql,
  dryRunCounts,
  failureText,
  lookProblem,
  lookSql,
  newPath,
  parseArgs,
  presetIds,
  targetProblem,
  unlistedTables,
} from './sandbox-copy-lib.mjs';

const SOURCE = '0f2b5d1e-6c7a-4b8e-9d0f-1a2b3c4d5e6f';
const TARGET = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const PLAYER = '11111111-2222-4333-8444-555555555555';
const TEST_REF = 'abcdefghijklmnopqrst';

describe('sandbox copy: the command line', () => {
  // Purpose: the campaign and the account are given each run, as arguments, with the two switches.
  it('reads the source, the player and the switches', () => {
    expect(parseArgs(['--source', SOURCE, '--player', 'wren@example.test'])).toEqual({ source: SOURCE, player: 'wren@example.test', main: false, dryRun: false });
    expect(parseArgs(['--player', PLAYER, '--source', SOURCE, '--dry-run', '--main'])).toEqual({ source: SOURCE, player: PLAYER, main: true, dryRun: true });
  });

  // Purpose: a missing or malformed argument stops the run in plain words before anything is read.
  it('refuses what it cannot use', () => {
    expect(() => parseArgs(['--player', PLAYER])).toThrow(/--source/);
    expect(() => parseArgs(['--source', 'The Reedmouth Delve', '--player', PLAYER])).toThrow(/uuid/);
    expect(() => parseArgs(['--source', SOURCE])).toThrow(/--player/);
    expect(() => parseArgs(['--source', SOURCE, '--player', "o'brien"])).toThrow(/email or a user id/);
    expect(() => parseArgs(['--source', '--player', PLAYER])).toThrow(/needs a value/);
    expect(() => parseArgs(['--source', SOURCE, '--player', PLAYER, '--force'])).toThrow(/Unknown argument/);
  });
});

describe('sandbox copy: which project', () => {
  const testEnv = {
    VITE_SUPABASE_URL: `https://${TEST_REF}.supabase.co`,
    SUPABASE_SECRET_KEY: 'a-secret',
    SUPABASE_TEST_DB_URL: `postgresql://postgres.${TEST_REF}:pw@pooler.example.test:5432/postgres`,
  };

  // Purpose: without --main it runs only on the test project, whose two addresses must agree.
  it('takes the test project by default, and never the main one', () => {
    expect(targetProblem(testEnv, false)).toBeNull();
    expect(targetProblem({ ...testEnv, VITE_SUPABASE_URL: `https://${MAIN_PROJECT_REF}.supabase.co` }, false)).toMatch(/main project/);
    expect(targetProblem({ ...testEnv, SUPABASE_TEST_DB_URL: `postgresql://postgres.${MAIN_PROJECT_REF}:pw@x/postgres` }, false)).toMatch(/main project/);
    expect(targetProblem({ ...testEnv, SUPABASE_TEST_DB_URL: 'postgresql://postgres.zzzz:pw@x/postgres' }, false)).toMatch(/not the database/);
    expect(targetProblem({ ...testEnv, SUPABASE_SECRET_KEY: '' }, false)).toMatch(/SUPABASE_SECRET_KEY/);
  });

  // Purpose: --main needs the main project's address and a secret key, and nothing else is taken for it.
  it('takes the main project only with --main and its own address', () => {
    expect(targetProblem({ VITE_SUPABASE_URL: `https://${MAIN_PROJECT_REF}.supabase.co`, SUPABASE_SECRET_KEY: 'a-secret' }, true)).toBeNull();
    expect(targetProblem(testEnv, true)).toMatch(/main project/);
    expect(targetProblem({ VITE_SUPABASE_URL: `https://${MAIN_PROJECT_REF}.supabase.co` }, true)).toMatch(/SUPABASE_SECRET_KEY/);
  });
});

describe('sandbox copy: the tables', () => {
  // Purpose: no table is both copied and left out (or the app's own), and each is named once.
  it('names each table once', () => {
    const all = [...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES, ...APP_TABLES];
    expect(new Set(all).size).toBe(all.length);
  });

  // Purpose: the history and the requests are left out (the issue's list; Q4 = c), and the campaign comes first.
  it('leaves the history and the requests out', () => {
    for (const table of ['events', 'messages', 'sheet_changes', 'rolls', 'place_moves', 'activity_runs', 'requests']) {
      expect([table, SKIP_TABLES.includes(table)]).toEqual([table, true]);
    }
    expect(COPY_TABLES[0]).toBe('campaigns');
  });

  // Purpose: every table the migrations make, less those a later one drops, is named on a list, so a new table can't
  // reach the database test (or a real copy) unlisted (#1217; dungeon turn retro, finding 1).
  it('names every table the migrations make', () => {
    const dir = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
    const files = readdirSync(dir)
      .filter((name) => name.endsWith('.sql'))
      .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }));
    expect(unlistedTables(files)).toEqual([]);
  });

  // Purpose: an invented migration that adds an unlisted table fails, and its message names the table, the file and
  // the lists.
  it('names an unlisted table, its migration and the lists', () => {
    const files = [{ name: '20990101000000_lantern_hooks.sql', text: 'create table public.lantern_hooks (id uuid primary key);' }];
    const problems = unlistedTables(files);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/lantern_hooks/);
    expect(problems[0]).toMatch(/20990101000000_lantern_hooks\.sql/);
    expect(problems[0]).toMatch(/COPY_TABLES/);
    expect(problems[0]).toMatch(/HAND_TABLES/);
    expect(problems[0]).toMatch(/SKIP_TABLES/);
    expect(problems[0]).toMatch(/APP_TABLES/);
  });

  // Purpose: a table on APP_TABLES that has a campaign_id, made with it or added later, fails, because that list is
  // only for tables with no campaign's rows.
  it('keeps campaign tables off the app list', () => {
    const [appTable] = APP_TABLES;
    const made = [{ name: '20990101000000_a.sql', text: `create table public.${appTable} (id uuid, campaign_id uuid);` }];
    const added = [
      { name: '20990101000000_a.sql', text: `create table public.${appTable} (id uuid);` },
      { name: '20990102000000_b.sql', text: `alter table public.${appTable} add column if not exists campaign_id uuid;` },
    ];
    for (const files of [made, added]) {
      const problems = unlistedTables(files);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(new RegExp(`${appTable} is on APP_TABLES but has a campaign_id`));
    }
    expect(unlistedTables([{ name: '20990101000000_a.sql', text: `create table public.${appTable} (id uuid);` }])).toEqual([]);
  });

  // Purpose: a block-comment mark inside a line comment opens no comment, so the table after it is still read.
  it('reads a line comment before a block comment', () => {
    const files = [{ name: '20990101000000_c.sql', text: "-- pictures only: image/*\ncreate table public.lantern_wicks (id uuid);\nselect 1; -- end */" }];
    expect(unlistedTables(files).join('\n')).toMatch(/lantern_wicks/);
  });

  // Purpose: a table a later migration drops or renames, a temporary table, another schema's table and a commented-out
  // line are not asked for; a renamed table is asked for under its new name, with the migration that renamed it.
  it('reads drops, renames, temporary tables, schemas and comments', () => {
    const files = [
      {
        name: '20990101000000_bog.sql',
        text: [
          'create table if not exists bog_lurkers (id uuid);',
          'create table public.mire_marks (id uuid);',
          'create table "public"."reed_notes" (id uuid);',
          'create temp table bog_refile as select 1;',
          'create table private.bog_secrets (id uuid);',
          '-- create table public.old_idea (id uuid);',
          '/* create table public.other_idea (id uuid); */',
        ].join('\n'),
      },
      { name: '20990102000000_bog_drop.sql', text: 'drop table if exists public.bog_lurkers, reed_notes cascade;\nalter table public.mire_marks rename to mire_signs;' },
    ];
    const problems = unlistedTables(files);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/mire_signs/);
    expect(problems[0]).toMatch(/20990102000000_bog_drop\.sql/);
  });

  // Purpose: every special rule names a table that is copied, so none is silently unused.
  it('keeps its special rules to copied tables', () => {
    const tables = [...Object.keys(SCOPES), ...Object.keys(OVERRIDES).map((key) => key.split('.')[0])];
    expect(tables.filter((table) => !COPY_TABLES.includes(table))).toEqual([]);
  });
});

describe('sandbox copy: what it builds', () => {
  // Purpose: only checked ids go into the SQL; a name or a stray quote never does.
  it('puts only ids into the SQL', () => {
    expect(() => copySql({ source: SOURCE, player: "x'; drop table actors; --", preset: { [SOURCE]: TARGET } })).toThrow(/Not an id/);
    expect(() => copySql({ source: SOURCE, player: PLAYER, preset: {} })).toThrow(/Not an id/);
    const sql = copySql({ source: SOURCE, player: PLAYER, preset: { [SOURCE]: TARGET } });
    expect(sql).toContain(`dst uuid := '${TARGET}'::uuid;`);
    expect(sql).toContain('dry boolean := false;');
    expect(copySql({ source: SOURCE, player: PLAYER, preset: { [SOURCE]: TARGET }, dryRun: true })).toContain('dry boolean := true;');
    expect(() => lookSql(SOURCE, "o'brien@example.test")).toThrow(/email or a user id/);
  });

  // Purpose (Q1 = A): the block switches the copied tables' triggers off and every one back on before it ends.
  it('switches triggers off and back on in the one block', () => {
    const sql = copySql({ source: SOURCE, player: PLAYER, preset: { [SOURCE]: TARGET } });
    const off = sql.indexOf('disable trigger user');
    const on = sql.indexOf('enable trigger user');
    expect(off).toBeGreaterThan(0);
    expect(on).toBeGreaterThan(off);
    expect(sql.indexOf('set constraints all immediate')).toBeLessThan(on);
    expect(sql).not.toMatch(/session_replication_role/);
  });

  // Purpose: the script picks the new ids of the campaign, each picture and the homebrew pack, and a file's path
  // follows them.
  it('maps the stored paths to the copy', () => {
    let n = 0;
    const next = () => `00000000-0000-4000-8000-00000000000${(n += 1)}`;
    const assetId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const packId = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
    const preset = presetIds(SOURCE, { assets: [{ id: assetId }], homebrew: packId }, next);
    expect(preset).toEqual({
      [SOURCE]: '00000000-0000-4000-8000-000000000001',
      [assetId]: '00000000-0000-4000-8000-000000000002',
      [packId]: '00000000-0000-4000-8000-000000000003',
    });
    expect(newPath(`${SOURCE}/${assetId}`, preset)).toBe('00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002');
    expect(newPath('notes/plain.png', preset)).toBe('notes/plain.png');
  });

  // Purpose: a dry run's counts are read back from what the CLI printed, and an ordinary failure is not taken for one.
  it('reads a dry run report', () => {
    expect(dryRunCounts(`failed to execute query: error: ${DRY_RUN_MARK} {"actors": 5, "notes": {"x": 1}}\nTry again`)).toEqual({ actors: 5, notes: { x: 1 } });
    expect(dryRunCounts('failed to execute query: error: lock timeout')).toBeNull();
  });

  // Purpose: when a run fails, the message names the fault and does not start with the CLI's deprecation warnings (#927).
  it('leaves the CLI warning lines out of a failure', () => {
    const stderr = 'Warning: --db-url is deprecated and will be removed in v4. Use --remote=<db-url> instead\r\nWARN: auth.sms.enable_signup is deprecated\nfailed to execute query: lock timeout\n';
    expect(failureText(stderr)).toBe('failed to execute query: lock timeout');
  });

  // Purpose: when the CLI said nothing but warnings, the person still sees what it said (#927).
  it('keeps the warnings when there is nothing else', () => {
    expect(failureText('Warning: --db-url is deprecated\n')).toBe('Warning: --db-url is deprecated');
  });

  // Purpose: the copy does not start without a source, a GM and a sandbox player who is not that GM.
  it('says why it cannot start', () => {
    const look = { campaign: { id: SOURCE, name: 'The Reedmouth Delve' }, gm: PLAYER, player: TARGET, assets: [], homebrew: null };
    expect(lookProblem(look)).toBeNull();
    expect(lookProblem({ ...look, campaign: null })).toMatch(/No campaign/);
    expect(lookProblem({ ...look, gm: null })).toMatch(/no GM/);
    expect(lookProblem({ ...look, player: null })).toMatch(/No account/);
    expect(lookProblem({ ...look, player: PLAYER })).toMatch(/can't be the campaign's GM/);
  });
});
