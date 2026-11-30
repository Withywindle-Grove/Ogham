// `npm run db:dry-run`: lists the migrations a push to the MAIN project would apply, and applies nothing.
// Run it after `npm run db:backup` and before the push (docs/testing.md, Backups). The push itself stays
// Francis's and stays blocked for Claude (.claude/settings.json, deny list).
import { spawnSync } from 'node:child_process';
import { DRY_RUN_COMMAND, isDryRunOutput, readDryRun, refuseArguments } from './db-dry-run-lib.mjs';

const refusal = refuseArguments(process.argv.slice(2));
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

// The CLI prints its dry-run lines on stderr, so both streams are read. A fixed command line, as db-backup.mjs.
const run = spawnSync(DRY_RUN_COMMAND, { shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const output = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
if (run.status !== 0) {
  console.error(`The dry run failed: ${output.trim().split('\n').slice(-3).join(' ')}`);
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
