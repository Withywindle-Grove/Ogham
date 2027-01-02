// Tests for the Claude Code hook that locks applied migrations (scripts/guard-migrations.mjs).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { decide, migrationName, onMain, shellDecide } from './guard-migrations.mjs';

const applied = new Set(['20261020000000_first.sql']);
const isOnMain = (name) => applied.has(name);
const edit = (file_path) => ({ tool_name: 'Edit', tool_input: { file_path } });

describe('the applied-migration lock', () => {
  it('finds the migration name in Windows and Unix paths', () => {
    expect(migrationName('C:\\repo\\supabase\\migrations\\20261020000000_first.sql')).toBe('20261020000000_first.sql');
    expect(migrationName('/repo/supabase/migrations/20261020000000_first.sql')).toBe('20261020000000_first.sql');
    expect(migrationName('/repo/supabase/tests/a.test.ts')).toBeNull();
  });

  it('blocks an edit to a migration that is already on main, and says to write a new one', () => {
    const message = decide(edit('/repo/supabase/migrations/20261020000000_first.sql'), isOnMain);
    expect(message).toMatch(/already on main/);
    expect(message).toMatch(/new migration/);
  });

  it('lets a brand-new migration be written', () => {
    expect(decide(edit('/repo/supabase/migrations/20261099000000_new.sql'), isOnMain)).toBeNull();
  });

  it('lets edits to any other file through', () => {
    expect(decide(edit('/repo/src/core/commands.ts'), isOnMain)).toBeNull();
    expect(decide({}, isOnMain)).toBeNull();
  });

  // Purpose: a local database's throwaway copy of a migration may be edited; the real file by way of that folder may not.
  it('lets an edit to a local database copy through (#1950)', () => {
    const copy = '/repo/.local-db/slot-1/supabase/migrations/20261020000000_first.sql';
    expect(decide(edit(copy), isOnMain)).toBeNull();
    expect(decide(edit(copy.replace(/\//g, '\\')), isOnMain)).toBeNull();
    expect(decide(edit('/repo/.local-db/slot-1/../../supabase/migrations/20261020000000_first.sql'), isOnMain)).toMatch(/already on main/);
    expect(decide(edit('/repo/local-db/slot-1/supabase/migrations/20261020000000_first.sql'), isOnMain)).toMatch(/already on main/);
  });

  // Purpose: when git can't say what main holds, the edit is blocked, and the message says what to run.
  it('blocks an edit when git gives no answer', () => {
    expect(decide(edit('/repo/supabase/migrations/20261099000000_new.sql'), () => undefined)).toMatch(/git fetch origin main/);
  });
});

describe('the lock against shell commands', () => {
  const OLD = 'supabase/migrations/20261020000000_first.sql';
  const NEW = 'supabase/migrations/20261099000000_new.sql';
  const shell = (command, cwd = '/repo') => shellDecide({ tool_input: { command }, cwd }, isOnMain);

  // Purpose: each common way a shell changes, moves or deletes an applied migration is blocked.
  it.each([
    `sed -i s/a/b/ ${OLD}`,
    `perl -pi -e s/a/b/ ${OLD}`,
    `echo x >> ${OLD}`,
    `echo x | tee -a ${OLD}`,
    `rm ${OLD}`,
    `(rm ${OLD})`,
    'rm supabase/migrations/*.sql',
    'rm -r supabase/migrations',
    `mv ${OLD} ${NEW}`,
    'mv supabase/migrations old',
    `cp ${NEW} ${OLD}`,
    `git rm ${OLD}`,
    `git mv ${OLD} ${NEW}`,
    `git checkout HEAD~1 -- ${OLD}`,
    `git restore ${OLD}`,
    `git -C /repo rm ${OLD}`,
    'cd supabase/migrations && rm 20261020000000_first.sql',
    `rm \\\n ${OLD}`,
    `node -e "fs.writeFileSync('${OLD}', '')"`,
    `python3 -c "open('${OLD}', 'w')"`,
  ])('blocks %s', (command) => {
    expect(shell(command)).toMatch(/already on main/);
  });

  // Purpose: reading, a new migration, a copy of an old one to a new name, and putting a file back as main has it go through.
  it.each([
    `cat ${OLD}`,
    `grep '>' ${OLD}`,
    `sed -n 1,5p ${OLD}`,
    `git diff origin/main -- ${OLD}`,
    `git add ${NEW}`,
    `cp ${OLD} ${NEW}`,
    `cp ${OLD} /tmp/copy.sql`,
    `sed -i s/a/b/ ${NEW}`,
    `rm ${NEW}`,
    `mv ${NEW} supabase/migrations/20261099000001_new.sql`,
    `git checkout origin/main -- ${OLD}`,
    `grep first ${OLD} > /tmp/out.txt`,
    'rm notes.txt',
  ])('lets %s through', (command) => {
    expect(shell(command)).toBeNull();
  });

  // Purpose: the copies a local database is built from (.local-db/slot-N/) are throwaway, so a shell may change them (#1950).
  it.each([
    `sed -i s/a/b/ .local-db/slot-1/${OLD}`,
    `rm .local-db/slot-1/${OLD}`,
    'rm -r .local-db/slot-1/supabase/migrations',
    `node -e "fs.writeFileSync('.local-db/slot-1/${OLD}', '')"`,
  ])('lets %s through: a throwaway copy', (command) => {
    expect(shell(command)).toBeNull();
  });

  // Purpose: a copy named beside the real file, or a path that only passes through the copies' folder, frees nothing.
  it.each([
    `rm .local-db/slot-1/${OLD} ${OLD}`,
    `rm .local-db/slot-1/../../${OLD}`,
    `rm .local-db/slot-1/${OLD} && rm -r supabase/migrations`,
    `cp ${NEW} ${OLD} && cd .local-db/slot-1`,
    `cd .local-db/slot-1 && rm ${OLD}`, // The change of folder may fail: every folder named so far counts.
    `node -e "fs.copyFileSync('.local-db/slot-1/${OLD}', '${OLD}')"`,
    `node -e "fs.writeFileSync('.local-db/slot-1/../../${OLD}', '')"`,
  ])('still blocks %s', (command) => {
    expect(shell(command)).toMatch(/already on main/);
  });

  // Purpose: when git can answer from no folder, the write is blocked, and the message does not claim that main has the file.
  it('blocks a write when git gives no answer', () => {
    const message = shellDecide({ tool_input: { command: `rm ${NEW}` }, cwd: '/repo' }, () => undefined);
    expect(message).toMatch(/git can't say/);
    expect(message).not.toMatch(/already on main/);
  });
});

describe('what main holds, with real git', () => {
  let dir;
  const git = (...args) => execFileSync('git', args, { cwd: join(dir, 'grove'), env: withoutGitVariables(process.env), stdio: 'ignore' });
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'guard-migrations-'));
    mkdirSync(join(dir, 'grove/supabase/migrations'), { recursive: true });
    writeFileSync(join(dir, 'grove/supabase/migrations/20261020000000_first.sql'), 'select 1;\n');
    git('init', '-b', 'main');
    git('add', '.');
    git('-c', 'user.name=Ash', '-c', 'user.email=ash@example.test', 'commit', '-m', 'first');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  // Purpose: a cloud thread's project folder is the folder above Ogham, so main is read from the file's own repository.
  it("reads the file's own repository, whatever folder the session started in", () => {
    const run = (name) =>
      spawnSync(process.execPath, [resolve('scripts/guard-migrations.mjs')], {
        cwd: dir,
        env: { ...withoutGitVariables(process.env), CLAUDE_PROJECT_DIR: dir },
        input: JSON.stringify({ cwd: dir, tool_input: { file_path: join(dir, 'grove/supabase/migrations', name) } }),
      }).status;
    expect(run('20261020000000_first.sql')).toBe(2);
    expect(run('20261099000000_new.sql')).toBe(0);
  });

  // Purpose: from the folder above the repository, a command that changes folder first may write a new migration, and may
  // still not write one that main holds (review of the cloud rule, finding 1).
  it('judges a shell command by the repository it changes to', () => {
    const grove = join(dir, 'grove');
    const from = (command) => shellDecide({ tool_input: { command }, cwd: dir });
    const [old, made] = ['supabase/migrations/20261020000000_first.sql', 'supabase/migrations/20261099000000_new.sql'];
    expect(from(`cd ${grove} && cp ${old} ${made}`)).toBeNull();
    expect(from(`cd ${grove} && sed -i s/a/b/ ${made}`)).toBeNull();
    expect(from(`git -C ${grove} mv ${made} supabase/migrations/20261099000001_new.sql`)).toBeNull();
    expect(from(`cd ${grove} && sed -i s/a/b/ ${old}`)).toMatch(/already on main/);
    expect(from(`git -C ${grove} rm ${old}`)).toMatch(/already on main/);
    expect(from(`rm ${old}`)).toMatch(/git can't say/);
  });

  // Purpose: outside a repository, or with no main in it, there is no answer, never "not on main".
  it('gives no answer without a repository or a main branch', () => {
    expect(onMain(join(dir, 'supabase/migrations/20261020000000_first.sql'))).toBeUndefined();
    const noMain = (args) => {
      if (args[0] === 'rev-parse') return dir;
      throw new Error('no such ref');
    };
    expect(onMain(join(dir, 'supabase/migrations/a.sql'), noMain)).toBeUndefined();
  });
});
