// `npm run db:dry-run`: lists the migrations a push to the MAIN project would apply, and applies nothing.
// `npm run db:push:main` runs it after the backup check and before the push (docs/testing.md, Backups). Its one
// argument may be `--include-all`, for a migration stamped older than main's newest.
import { spawnSync } from 'node:child_process';
import { dryRunCommand, failureMessage, isDryRunOutput, readDryRun, refuseArguments } from './db-dry-run-lib.mjs';

const args = process.argv.slice(2);
const refusal = refuseArguments(args);
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

// The CLI prints its dry-run lines on stderr, so both streams are read. A fixed command line (plus `--include-all` at most), as db-backup.mjs.
const run = spawnSync(dryRunCommand(args), { shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const output = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
if (run.status !== 0) {
  console.error(failureMessage(run.status, run.stdout, run.stderr));
  process.exit(1);
}

if (!isDryRunOutput(output)) {
  console.error('The Supabase CLI did not say "DRY RUN", so this script stops. Nothing it printed is trusted.');
  process.exit(1);
}

const result = readDryRun(output);
if (result.kind === 'up-to-date') {
  console.log('Dry run: the main project is up to date. Nothing would be pushed.');
} else if (result.kind === 'would-push') {
  console.log(`Dry run: a push to the main project would apply ${result.files.length} migration(s):`);
  for (const file of result.files) console.log(`  ${file}`);
} else {
  console.error('The dry run listed no migrations and did not say "up to date", so this script stops. Its output:');
  console.error(output.trim());
  process.exit(1);
}
