// db:dry-run, the main project's dry run as its own script (scripts/db-dry-run.mjs).
// Purposes:
//   1. The command it runs is always a dry run against the linked project, and never anything else.
//   2. Any argument but exactly `--include-all` is refused, so extra flags can never turn the dry run into a push.
//   3. Output without the CLI's "DRY RUN" line is not trusted.
//   4. The migration files the dry run lists are read back in order.
//   5. "Up to date" is reported only when the CLI says so; output with neither files nor that line stops the script.
//   6. When the CLI fails, its whole stderr and stdout are shown, so the real error is never cut off.
import { describe, expect, it } from 'vitest';
import { DRY_RUN_COMMAND, dryRunCommand, failureMessage, isDryRunOutput, migrationsListed, readDryRun, refuseArguments } from './db-dry-run-lib.mjs';

// The shape `supabase db push --dry-run` prints (CLI 2.x), with invented file names.
const OUTPUT = [
  'Initialising login role...',
  'DRY RUN: migrations will *not* be pushed to the database.',
  'Connecting to remote database...',
  'Would push these migrations:',
  ' • 20260101100000_lantern_warden_a.sql',
  ' • 20260101110000_bog_lurker_b.sql',
  'Finished supabase db push.',
].join('\n');

describe('db:dry-run', () => {
  it('only ever runs the dry run against the linked project', () => {
    expect(DRY_RUN_COMMAND).toBe('npx supabase db push --linked --dry-run');
  });

  it('refuses any argument but exactly --include-all', () => {
    expect(refuseArguments([])).toBeNull();
    expect(refuseArguments(['--dry-run=false'])).toMatch(/takes no arguments/);
    // Exactly --include-all is let through (review of #1220: CLI 3.4.0 refuses a plain dry run on an out-of-order
    // file), and adds only that word to the fixed command.
    expect(refuseArguments(['--include-all'])).toBeNull();
    expect(refuseArguments(['--include-all', '--dry-run=false'])).toMatch(/takes no arguments but --include-all/);
    expect(dryRunCommand(['--include-all'])).toBe('npx supabase db push --linked --dry-run --include-all');
    expect(dryRunCommand([])).toBe(DRY_RUN_COMMAND);
  });

  it('trusts only output that says DRY RUN', () => {
    expect(isDryRunOutput(OUTPUT)).toBe(true);
    expect(isDryRunOutput('Applying migration 20260101100000_lantern_warden_a.sql...')).toBe(false);
  });

  it('reads the listed migration files in order', () => {
    expect(migrationsListed(OUTPUT)).toEqual(['20260101100000_lantern_warden_a.sql', '20260101110000_bog_lurker_b.sql']);
    expect(readDryRun(OUTPUT)).toEqual({ kind: 'would-push', files: ['20260101100000_lantern_warden_a.sql', '20260101110000_bog_lurker_b.sql'] });
  });

  it('says up to date only when the CLI does, and otherwise stops', () => {
    expect(readDryRun('DRY RUN: migrations will *not* be pushed to the database.\nRemote database is up to date.').kind).toBe('up-to-date');
    expect(readDryRun('DRY RUN: migrations will *not* be pushed to the database.\nWould push these migrations:\n - 20260101100000_lantern_warden_a.sql').kind).toBe('unreadable');
  });

  it('shows the whole of both streams when the CLI fails', () => {
    const stderr = ['Initialising login role...', 'Connecting to remote database...', 'Remote migration versions not found in local migrations directory.', 'Make sure your local git repo is up-to-date.', 'Try rerunning the command with --debug.'].join('\n');
    const message = failureMessage(1, 'Lantern Warden line on stdout\n', stderr);
    expect(message).toMatch(/exited with 1/);
    expect(message).toContain(stderr);
    expect(message).toContain('Lantern Warden line on stdout');
    expect(message.indexOf('--- stderr ---')).toBeLessThan(message.indexOf('--- stdout ---'));
  });
});
