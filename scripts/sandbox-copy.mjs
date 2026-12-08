// Copies one campaign's current state into a new sandbox campaign (issue #771): a one-off tool, not a feature.
//
//   node scripts/sandbox-copy.mjs --source <campaign id> --player <account email or user id> [--dry-run] [--main]
//
// The copy is named "<name> (sandbox)". Its GM is the source's GM; every character in it is the sandbox player's, who
// becomes its one player. Packs, their versions, the setting rules, overrides and homebrew are kept; the history (the
// log, messages, sheet changes, rolls and check results, place moves, activity runs, past sessions) and the requests
// are left out, and the copy's log starts with one line saying which campaign it copies. The source is only read.
// The pictures are copied to the new campaign's folder first; if the database part fails, they are taken back.
//
// --dry-run makes the whole copy inside the database, then takes it back, and prints what it would have copied.
// The test project (.env.test) by default. --main aims at the main project: its API address and secret key from .env,
// the database through the Supabase CLI's login. Run it on main only on the owner's yes, after `npm run db:backup`,
// when nobody is playing: while it runs (a few seconds) writes to the copied tables wait, for every campaign.
// Never write the campaign or the account into the repository: they are given here, each time.
import { existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { copyCampaign, MAIN_PROJECT_REF, parseArgs, targetProblem } from './sandbox-copy-lib.mjs';

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const envFile = args.main ? '.env' : '.env.test';
if (!existsSync(envFile)) {
  console.error(`${envFile} is missing.`);
  process.exit(1);
}
process.loadEnvFile(envFile);
const problem = targetProblem(process.env, args.main);
if (problem) {
  console.error(`Stopped: ${problem}`);
  process.exit(1);
}

const target = args.main ? [`--remote=${MAIN_PROJECT_REF}`] : ['--db-url', process.env.SUPABASE_TEST_DB_URL.trim()];
const storage = createClient(process.env.VITE_SUPABASE_URL.trim(), process.env.SUPABASE_SECRET_KEY.trim(), {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage;

console.log(`Copying on the ${args.main ? 'MAIN' : 'test'} project${args.dryRun ? ' (dry run: nothing is kept)' : ''}…`);
try {
  const done = await copyCampaign({ target, storage, source: args.source, player: args.player, dryRun: args.dryRun });
  if (args.dryRun) {
    console.log(`The dry run copied "${done.name}" and took it back. Rows it would copy, by table:`);
    for (const [table, count] of Object.entries(done.counts)) console.log(`  ${table}: ${count}`);
  } else {
    console.log(`Made "${done.name}", campaign id ${done.campaignId}.`);
    if (done.missing.length > 0) {
      console.log(`These files weren't in the source, so the copy has none either: ${done.missing.join(', ')}`);
    }
  }
} catch (error) {
  console.error(`The copy failed, and nothing was kept: ${error.message}`);
  process.exit(1);
}
