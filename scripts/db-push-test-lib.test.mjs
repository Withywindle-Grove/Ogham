// db:push:test and the migrations other pull requests left on TEST (ruled 2026-11-11, db-1; docs/plans/process-db-1.md).
// Purposes:
//   1. A version TEST holds that this branch doesn't is found, so it gets a stand-in and the push can go on.
//   2. Versions both sides hold, and this branch's own new ones, are never stood in for (they're real or still to apply).
//   3. If the list can't be read (no Local | Remote table), the script stops instead of pushing blind.
//   4. A stand-in is an empty, commented SQL file named for its version, so it counts as applied and runs nothing.
//   5. A table whose first columns aren't exactly Local and Remote (a changed CLI) stops the script.
//   6. A version said to be TEST's alone that this branch has is a misreading: the script stops.
//   7. The push always passes --include-all; with something held it runs from the copy.
// Purposes (#430, the push shows its list and asks first):
//   8. The look before the push is the CLI's own dry run, with the push's own arguments, so its list matches the push.
//   9. The pending list is read from the dry run's JSON; an unreadable dry run stops the script instead of pushing blind.
//  10. Nothing to apply stops with no question; on a terminal the script asks, --yes applies, and anywhere else it
//      applies nothing and exits non-zero.
//  11. Only y or yes applies; N, a blank answer or anything else applies nothing.
//  12. The look-then-push step never calls the apply after a refusal, a "no" answer, a failed dry run or an unreadable
//      one; with --yes it applies once, with the apply's own arguments, and returns the push's status.
import { describe, expect, it } from 'vitest';
import { answerApplies, applyArgs, checkHeldAgainstLocal, decidePush, dryRunArgs, lookThenPush, pendingFromDryRun, pushArgs, remoteOnlyVersions, stubFile, wantsYes } from './db-push-test-lib.mjs';

// The shape `supabase migration list` prints (CLI 2.x), with invented versions.
const LIST = [
  'Connecting to remote database...',
  '',
  '  ',
  '   Local          | Remote         | Time (UTC)          ',
  '  ----------------|----------------|---------------------',
  '   20261019170000 | 20261019170000 | 2026-10-19 17:00:00 ',
  '                  | 20261105120000 | 2026-11-05 12:00:00 ',
  '   20261108090000 | 20261108090000 | 2026-11-08 09:00:00 ',
  '                  | 20261110153000 | 2026-11-10 15:30:00 ',
  '   20261111100000 |                | 2026-11-11 10:00:00 ',
  '',
].join('\n');

describe('db:push:test with migrations from other pull requests on TEST', () => {
  it('finds each version TEST holds that this branch does not', () => {
    expect(remoteOnlyVersions(LIST)).toEqual(['20261105120000', '20261110153000']);
  });

  it('never stands in for a shared version or for one of this branch\'s own new ones', () => {
    const held = remoteOnlyVersions(LIST);
    expect(held).not.toContain('20261019170000');
    expect(held).not.toContain('20261111100000');
  });

  it('finds nothing to stand in for when TEST holds only what this branch has', () => {
    const inStep = LIST.split('\n').filter((line) => !line.startsWith('                  |')).join('\n');
    expect(remoteOnlyVersions(inStep)).toEqual([]);
  });

  // The CLI on the PC wrapped every value in backticks (2026-12-06): the held versions must still be found.
  it('finds the held versions when the CLI wraps each value in backticks', () => {
    const ticked = [
      '   Local          | Remote         | Time (UTC)          ',
      '  ----------------|----------------|---------------------',
      '   `20261019120000` | `20261019120000` | `2026-10-19 12:00:00` ',
      '   ` `              | `20261205100000` | `2026-12-05 10:00:00` ',
      '   ` `              | `20261206130000` | `2026-12-06 13:00:00` ',
      '   `20261206140000` | ` `              | `2026-12-06 14:00:00` ',
    ].join('\n');
    expect(remoteOnlyVersions(ticked)).toEqual(['20261205100000', '20261206130000']);
  });

  // A row whose value is neither empty nor a version is a format the script can't read: it must not count as "nothing held".
  it('stops on a row it cannot read, instead of pushing blind', () => {
    const odd = '   Local | Remote | Time (UTC)\n  ---|---|---\n   "" | "20261205100000" | 2026-12-05 10:00:00\n';
    expect(() => remoteOnlyVersions(odd)).toThrow(/could not read the migration list/);
  });

  it('stops when the list has no Local | Remote table, instead of pushing blind', () => {

    expect(() => remoteOnlyVersions('Connecting to remote database...\nsomething else\n')).toThrow(/could not read the migration list/);
  });

  it('writes a stand-in as an empty, commented file named for its version', () => {
    const stub = stubFile('20261110153000');
    expect(stub.name).toBe('20261110153000_held_on_test.sql');
    expect(stub.text.split('\n').filter((line) => line.trim() && !line.startsWith('--'))).toEqual([]);
  });

  it('stops when the columns are not exactly Local then Remote', () => {
    const swapped = LIST.replace('   Local          | Remote         |', '   Remote         | Local          |');
    expect(() => remoteOnlyVersions(swapped)).toThrow(/could not read the migration list/);
  });

  it("stops when a version said to be TEST's alone is one of this branch's own files", () => {
    expect(() => checkHeldAgainstLocal(['20261111100000'], ['20261111100000_fm1_group_log_audience.sql'])).toThrow(/stopped rather than guess/);
    expect(() => checkHeldAgainstLocal(['20261105120000'], ['20261111100000_fm1_group_log_audience.sql'])).not.toThrow();
  });

  it('pushes from the copy with --include-all when something is held', () => {
    expect(pushArgs('postgres://x', ['20261105120000'], 'C:/tmp/grimoire-push-test-1')).toEqual(['db', 'push', '--db-url', 'postgres://x', '--include-all', '--workdir', 'C:/tmp/grimoire-push-test-1']);
  });
  // Purpose (database session 2, 2026-11-12): with nothing held on TEST, a migration stamped older than TEST's newest still
  // goes on: the plain push refused it ("Found local migration files to be inserted before the last migration").
  it('passes --include-all even with nothing held', () => {
    expect(pushArgs('postgres://x', [], '')).toEqual(['db', 'push', '--db-url', 'postgres://x', '--include-all']);
  });
  // Purpose (database session 4, 2026-11-12): outside an interactive terminal the CLI prints the list as JSON
  // ({"migrations":[{"local","remote","time"}]}); the versions TEST holds alone are read from it the same way.
  it('reads the list when the CLI prints it as JSON', () => {
    const json = ['Initialising login role...', 'Connecting to remote database...', JSON.stringify({ migrations: [
      { local: '20261105120000', remote: '20261105120000', time: '2026-11-05 12:00:00' },
      { local: '', remote: '20261105130000', time: '2026-11-05 13:00:00' },
      { local: '20261105140000', remote: '', time: '2026-11-05 14:00:00' },
    ], message: 'Migrations listed' })].join('\n');
    expect(remoteOnlyVersions(json)).toEqual(['20261105130000']);
  });

  // A JSON row with a value that is neither empty nor a version stops the reader, as a table row does (review of PR
  // 1434, delta nit 1: it was read as empty, so a partial list could pass).
  it('stops on a JSON row it cannot read, as on a table row', () => {
    const json = JSON.stringify({ migrations: [{ local: '2026110512000', remote: '20261105120000', time: 'x' }] });
    expect(() => remoteOnlyVersions(json)).toThrow(/could not read the migration list/);
  });
});

// The shape `supabase db push --dry-run --output-format json` prints on stdout (CLI 2.119), with invented names.
// Hand-typed from a read-only dry run on TEST from a temporary copy holding one invented file (#430's first build); the
// review asked for the real line, but `npm run db:push:test` prints only its own summary, never the CLI's JSON, so the
// sample stays (review fix, 3 Dec).
const dryRun = (migrations, upToDate = migrations.length === 0) =>
  `${JSON.stringify({ upToDate, dryRun: true, migrations, seeds: [], roles: [], message: upToDate ? 'Remote database is up to date.' : 'Finished supabase db push.' })}\n`;

describe('db:push:test shows its list and asks before applying (#430)', () => {
  it('looks first with the push\'s own arguments plus a JSON dry run, held stand-ins included', () => {
    expect(dryRunArgs('postgres://x', ['20261105120000'], 'C:/tmp/grimoire-push-test-1')).toEqual([
      ...pushArgs('postgres://x', ['20261105120000'], 'C:/tmp/grimoire-push-test-1'), '--dry-run', '--output-format', 'json',
    ]);
    expect(dryRunArgs('postgres://x', [], '')).toEqual(['db', 'push', '--db-url', 'postgres://x', '--include-all', '--dry-run', '--output-format', 'json']);
  });

  it('applies with the same arguments as the look, telling the CLI not to ask a second time', () => {
    expect(applyArgs('postgres://x', ['20261105120000'], 'C:/tmp/w')).toEqual([...pushArgs('postgres://x', ['20261105120000'], 'C:/tmp/w'), '--yes']);
    expect(applyArgs('postgres://x', [], '')).not.toContain('--dry-run');
  });

  it('reads the migrations the dry run would apply', () => {
    const out = ['Initialising login role...', dryRun(['20261203100000_bog_lurker_den.sql', '20261203110000_lantern_warden.sql'])].join('\n');
    expect(pendingFromDryRun(out)).toEqual(['20261203100000_bog_lurker_den.sql', '20261203110000_lantern_warden.sql']);
  });

  it('reads an up-to-date dry run as nothing to apply', () => {
    expect(pendingFromDryRun(dryRun([]))).toEqual([]);
  });

  it('stops when the dry run printed no readable list, instead of pushing blind', () => {
    expect(() => pendingFromDryRun('Would push these migrations:\n • 20261203100000_bog_lurker_den.sql\n')).toThrow(/could not read the dry run/);
    expect(() => pendingFromDryRun(JSON.stringify({ dryRun: false, migrations: [] }))).toThrow(/could not read the dry run/);
    expect(() => pendingFromDryRun(JSON.stringify({ dryRun: true }))).toThrow(/could not read the dry run/);
    expect(() => pendingFromDryRun(JSON.stringify({ dryRun: true, migrations: [42] }))).toThrow(/could not read the dry run/);
  });

  it('says there is nothing to apply, with no question, wherever it runs', () => {
    for (const terminal of [true, false]) {
      for (const yes of [true, false]) expect(decidePush({ pending: [], terminal, yes })).toBe('nothing');
    }
  });

  it('asks on a terminal without --yes', () => {
    expect(decidePush({ pending: ['20261203100000_bog_lurker_den.sql'], terminal: true, yes: false })).toBe('ask');
  });

  it('applies without asking with --yes, on a terminal or not', () => {
    expect(decidePush({ pending: ['20261203100000_bog_lurker_den.sql'], terminal: true, yes: true })).toBe('apply');
    expect(decidePush({ pending: ['20261203100000_bog_lurker_den.sql'], terminal: false, yes: true })).toBe('apply');
  });

  it('applies nothing off a terminal without --yes', () => {
    expect(decidePush({ pending: ['20261203100000_bog_lurker_den.sql'], terminal: false, yes: false })).toBe('refuse');
  });

  it('applies only on y or yes, in any case and with spaces around', () => {
    for (const answer of ['y', 'Y', 'yes', 'YES', ' yes ', 'Yes\n']) expect(answerApplies(answer)).toBe(true);
    for (const answer of ['', ' ', 'n', 'N', 'no', 'yep', 'y es', 'ok', undefined]) expect(answerApplies(answer)).toBe(false);
  });

  it('takes --yes from the command line and nothing else as a yes', () => {
    expect(wantsYes(['node', 'db-push-test.mjs', '--yes'])).toBe(true);
    expect(wantsYes(['node', 'db-push-test.mjs'])).toBe(false);
    expect(wantsYes(['node', 'db-push-test.mjs', '-y'])).toBe(false);
    expect(wantsYes(['node', 'db-push-test.mjs', '--yes=false'])).toBe(false);
  });
});

// A stand-in for the CLI: answers the dry run with `look`, the apply with `applyStatus`, and records every call.
function fakeCli(look, applyStatus = 0) {
  const calls = [];
  const run = (args) => {
    calls.push(args);
    return args.includes('--dry-run') ? look : { status: applyStatus, stdout: '', stderr: '' };
  };
  return { calls, run };
}
const quiet = { log: () => {}, error: () => {}, stderr: () => {} };
const PENDING = { status: 0, stdout: dryRun(['20261203100000_bog_lurker_den.sql']), stderr: '' };

describe('db:push:test never applies without a yes (#430, review fix)', () => {
  const base = { dbUrl: 'postgres://x', held: ['20261105120000'], work: 'C:/tmp/w', io: quiet };

  it('applies nothing off a terminal without --yes: only the dry run is run', async () => {
    const cli = fakeCli(PENDING);
    expect(await lookThenPush({ ...base, yes: false, terminal: false, run: cli.run, ask: async () => true })).toBe(1);
    expect(cli.calls).toEqual([dryRunArgs('postgres://x', ['20261105120000'], 'C:/tmp/w')]);
  });

  it('applies nothing when the answer is no', async () => {
    const cli = fakeCli(PENDING);
    expect(await lookThenPush({ ...base, yes: false, terminal: true, run: cli.run, ask: async () => false })).toBe(1);
    expect(cli.calls).toHaveLength(1);
    expect(cli.calls[0]).toContain('--dry-run');
  });

  it('applies nothing when the dry run fails, even with --yes', async () => {
    const cli = fakeCli({ ...PENDING, status: 1 });
    expect(await lookThenPush({ ...base, yes: true, terminal: false, run: cli.run, ask: async () => true })).toBe(1);
    expect(cli.calls).toHaveLength(1);
    expect(cli.calls[0]).toContain('--dry-run');
  });

  it('applies nothing when the dry run printed no readable list, even with --yes', async () => {
    const cli = fakeCli({ status: 0, stdout: 'Would push these migrations:\n', stderr: '' });
    expect(await lookThenPush({ ...base, yes: true, terminal: false, run: cli.run, ask: async () => true })).toBe(1);
    expect(cli.calls).toHaveLength(1);
  });

  it('applies once with --yes, with the apply\'s own arguments, and returns its status', async () => {
    const cli = fakeCli(PENDING, 7);
    expect(await lookThenPush({ ...base, yes: true, terminal: false, run: cli.run, ask: async () => false })).toBe(7);
    expect(cli.calls).toEqual([dryRunArgs('postgres://x', ['20261105120000'], 'C:/tmp/w'), applyArgs('postgres://x', ['20261105120000'], 'C:/tmp/w')]);
  });

  it('applies on a terminal when the answer is yes', async () => {
    const cli = fakeCli(PENDING);
    expect(await lookThenPush({ ...base, yes: false, terminal: true, run: cli.run, ask: async () => true })).toBe(0);
    expect(cli.calls[1]).toEqual(applyArgs('postgres://x', ['20261105120000'], 'C:/tmp/w'));
  });
});
