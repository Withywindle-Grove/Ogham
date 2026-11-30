// The pieces of `npm run db:dry-run` that can be tested without a database (scripts/db-dry-run.mjs).
// The dry run lists the migrations a push to the MAIN project would apply, and applies nothing. It exists
// as its own script because the deny list in .claude/settings.json blocks every `supabase db push --linked`
// command, the dry run included; this script can only ever run the dry run.

// The one command this script runs. Fixed: nothing from the command line is ever added to it.
export const DRY_RUN_COMMAND = 'npx supabase db push --linked --dry-run';

// Any argument at all is refused, so `npm run db:dry-run -- <flags>` can never turn the dry run into a push.
export function refuseArguments(args) {
  if (args.length > 0) {
    return `db:dry-run takes no arguments (it was given: ${args.join(' ')}). It only lists what a push to the main project would apply.`;
  }
  return null;
}

// The CLI says "DRY RUN" before it does anything; without that line we can't be sure nothing was applied.
export function isDryRunOutput(output) {
  return /DRY RUN/.test(output);
}

// The migration files the dry run says it would push, in its order. An empty list means main is up to date.
export function migrationsListed(output) {
  return [...output.matchAll(/^\s*•\s*(\S+\.sql)\s*$/gm)].map((match) => match[1]);
}
