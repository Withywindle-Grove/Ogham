// Tests for scripts/migration-realtime-writes.mjs (retro of the player-pack loop, #651, finding 1). Purposes, as sentences:
// - The realtime publication's tables are read from every migration in order: added, dropped, set.
// - A new migration that updates or deletes from a publication table when it runs (top level or in a `do` block) is
//   refused, with its file, its line, the table and what to do; so is a bump of the seen stamps.
// - The same statement inside a function's body is not refused: it runs when the function is called.
// - A table outside the publication, and a comment that names a publication table, are not refused.
// - A line `-- realtime-ok: <reason>` allows the next one flagged statement after it, and only one; a marker with no
//   reason allows nothing and is a problem itself.
// - A direct write to the seen stamps is one flagged statement, so one marker allows it (review of #710, finding 2).
// - Dropping or altering the bump function, and a policy that reads seen_rev, are not refused (review of #710, finding 8).
// - Only new migrations are checked: newer than the newest on origin/main and on no remote branch (a pushed one may
//   be applied to the test project, and an applied migration is never edited).
// - With no origin/main (a fresh CI checkout of a pull request), the check passes with a note.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { fileProblems, realtimeTables, realtimeWrites, run } from './migration-realtime-writes.mjs';

const TABLES = new Set(['events', 'messages']);

describe('the publication', () => {
  it('reads the tables added, dropped and set, in order', () => {
    const texts = [
      'alter publication supabase_realtime add table public.events;',
      '-- alter publication supabase_realtime add table public.not_this;\nalter publication supabase_realtime add table public.lanterns, public.messages;',
      'alter publication supabase_realtime drop table public.lanterns;',
    ];
    expect([...realtimeTables(texts)].sort()).toEqual(['events', 'messages']);
    expect([...realtimeTables([...texts, 'alter publication supabase_realtime set table public.bogs;'])]).toEqual(['bogs']);
  });
});

describe('the statements it flags', () => {
  it('flags an update or a delete on a publication table at top level and in a do block, with its line', () => {
    const sql = [
      'update public.events e set audience = \'gm\';',
      'do $tidy$',
      'begin',
      '  delete from public.messages where body = \'\';',
      'end',
      '$tidy$;',
    ].join('\n');
    expect(realtimeWrites(sql, TABLES)).toEqual([
      { line: 1, what: 'update on public.events, a table in the realtime publication' },
      { line: 4, what: 'delete on public.messages, a table in the realtime publication' },
    ]);
  });

  it('flags a bump of the seen stamps, but not the function that does it being defined', () => {
    const sql = [
      'create or replace function private.bump_seen_revs(reached uuid[]) returns void language sql as $$',
      '  update public.campaign_rules_revs set seen_rev = seen_rev + 1;',
      '$$;',
      'select private.bump_seen_revs(array(select c.id from public.campaigns c));',
    ].join('\n');
    expect(realtimeWrites(sql, TABLES)).toEqual([
      { line: 4, what: 'a bump of the seen stamps (every device fetches its pack cache again)' },
    ]);
  });

  it('counts a direct write to the seen stamps once', () => {
    const sql = [
      'update public.campaign_rules_revs set seen_rev = seen_rev + 1;',
      'insert into public.campaign_rules_revs (campaign_id, seen_rev) values (c, 1)',
      '  on conflict (campaign_id) do update set seen_rev = excluded.seen_rev;',
    ].join('\n');
    expect(realtimeWrites(sql, TABLES)).toEqual([
      { line: 1, what: 'a bump of the seen stamps (every device fetches its pack cache again)' },
      { line: 2, what: 'a bump of the seen stamps (every device fetches its pack cache again)' },
    ]);
  });

  it('leaves the bump function being dropped or altered, and a policy that reads seen_rev, alone', () => {
    const sql = [
      'drop function if exists private.bump_seen_revs(uuid[]);',
      'drop function private.bump_seen_revs(uuid[]);',
      'alter function private.bump_seen_revs(uuid[]) owner to postgres;',
      'revoke execute on function private.bump_seen_revs(uuid[]) from public;',
      'create policy lantern_seen on public.campaign_rules_revs for select using (seen_rev = 0);',
    ].join('\n');
    expect(realtimeWrites(sql, TABLES)).toEqual([]);
  });

  it('leaves a function body, another table, a trigger and a comment alone', () => {
    const sql = [
      'create function public.tidy_lantern() returns void language plpgsql as $body$',
      'begin',
      '  update public.events set audience = \'gm\';',
      'end',
      '$body$;',
      'update public.lanterns set lit = false;',
      'create trigger log_change after update on public.events for each row execute function private.log_change();',
      '-- update public.events is what this does not do',
      'grant select, insert, update, delete on public.messages to service_role;',
    ].join('\n');
    expect(realtimeWrites(sql, TABLES)).toEqual([]);
  });
});

describe('the marker', () => {
  const file = 'supabase/migrations/20261210000000_bog_lurker.sql';

  it('allows the next one flagged statement, and only one', () => {
    const sql = [
      '-- realtime-ok: twelve rows, before the evening session',
      'update public.events set audience = \'gm\' where id = any (ids);',
      'update public.messages set body = \'\';',
    ].join('\n');
    expect(fileProblems(file, sql, TABLES)).toEqual([
      `${file}:3: update on public.messages, a table in the realtime publication, when the migration runs. On the main project every listening device gets each changed row. Leave it out, or add "-- realtime-ok: <why it is safe>" on a line above it.`,
    ]);
  });

  it('one marker allows a direct write to the seen stamps', () => {
    const sql = '-- realtime-ok: a new campaign table, no device holds it yet\nupdate public.campaign_rules_revs set seen_rev = seen_rev + 1;';
    expect(fileProblems(file, sql, TABLES)).toEqual([]);
  });

  it('a marker with no reason allows nothing, and says so', () => {
    const sql = '-- realtime-ok:\nupdate public.events set audience = \'gm\';';
    const problems = fileProblems(file, sql, TABLES);
    expect(problems[0]).toBe(`${file}:1: "-- realtime-ok:" needs a reason after it.`);
    expect(problems[1]).toContain(`${file}:2: update on public.events`);
  });

  it('a marker below the statement does not allow it', () => {
    const sql = 'update public.events set audience = \'gm\';\n-- realtime-ok: too late';
    expect(fileProblems(file, sql, TABLES)).toHaveLength(1);
  });
});

describe('which migrations it checks', () => {
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  let repo;
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
  const write = (name, text) => {
    mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
    writeFileSync(path.join(repo, 'supabase/migrations', name), text);
  };
  const problems = () => {
    const lines = [];
    const code = run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line) });
    return { code, lines };
  };
  const WRITE = 'update public.events set audience = \'gm\';\n';

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'migration-realtime-writes-'));
    git('init', '-q', '-b', 'main');
    write('20261101000000_lantern_wardens.sql', 'alter publication supabase_realtime add table public.events;\n' + WRITE);
    git('add', '.');
    git('commit', '-qm', 'main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', '-b', 'mossy-tower');
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('refuses a new migration, but not the ones on main', () => {
    write('20261210000000_mossy_tower.sql', WRITE);
    const { code, lines } = problems();
    expect(code).toBe(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^supabase\/migrations\/20261210000000_mossy_tower\.sql:1: update on public\.events/);
  });

  // Purpose: a migration named on the ruled list passes the realtime check too; another new one is still refused.
  it('lets through a migration on the ruled list, and only that one', () => {
    write('20261210000000_mossy_tower.sql', WRITE);
    write('20261211000000_mossy_tower_two.sql', WRITE);
    const lines = [];
    const code = run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line), exceptions: new Map([['20261210000000', 'ruled']]) });
    expect(code).toBe(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^supabase\/migrations\/20261211000000_mossy_tower_two\.sql:1:/);
  });

  it('does not check a migration already pushed to a remote branch', () => {
    write('20261210000000_mossy_tower.sql', WRITE);
    git('add', '.');
    git('commit', '-qm', 'pushed');
    git('update-ref', 'refs/remotes/origin/mossy-tower', 'HEAD');
    expect(problems()).toEqual({ code: 0, lines: [] });
  });

  it('passes with a note when there is no origin/main', () => {
    git('update-ref', '-d', 'refs/remotes/origin/main');
    write('20261210000000_mossy_tower.sql', WRITE);
    expect(problems()).toEqual({
      code: 0,
      lines: ['Migration writes to realtime tables: no origin/main here (run git fetch origin), so nothing to compare with.'],
    });
  });
});
