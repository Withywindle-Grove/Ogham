// `npm run db:dry-run`: lists the migrations a push to the MAIN project would apply, and applies nothing.
// Run it after `npm run db:backup` and before the push (docs/testing.md, Backups). The push itself stays
// Francis's and stays blocked for Claude (.claude/settings.json, deny list).
import { execSync } from 'node:child_process';
import { DRY_RUN_COMMAND, isDryRunOutput, migrationsListed, refuseArguments } from './db-dry-run-lib.mjs';

const refusal = refuseArguments(process.argv.slice(2));
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

let output;
try {
  output = execSync(DRY_RUN_COMMAND, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
} catch (error) {
  console.error(`The dry run failed: ${String(error.stderr || error.message).trim().split('\n').slice(-3).join(' ')}`);
  process.exit(1);
}

if (!isDryRunOutput(output)) {
  console.error('The Supabase CLI did not say "DRY RUN", so this script stops. Nothing it printed is trusted.');
  process.exit(1);
}

const files = migrationsListed(output);
if (files.length === 0) {
  console.log('Dry run: the main project is up to date. Nothing would be pushed.');
} else {
  console.log(`Dry run: a push to the main project would apply ${files.length} migration(s):`);
  for (const file of files) console.log(`  ${file}`);
}
