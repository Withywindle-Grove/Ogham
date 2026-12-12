// The pieces of `npm run db:dry-run` that can be tested without a database (scripts/db-dry-run.mjs).
// The dry run lists the migrations a push to the MAIN project would apply, and applies nothing. It exists
// as its own script because the deny list in .claude/settings.json blocks every `supabase db push --linked`
// command, the dry run included; this script can only ever run the dry run.

// The one command this script runs. Fixed: from the command line only `--include-all` may be added to it.
export const DRY_RUN_COMMAND = 'npx supabase db push --linked --dry-run';

// Every argument but exactly `--include-all` is refused, so `npm run db:dry-run -- <flags>` can never turn the dry run
// into a push. `--include-all` is for a migration stamped older than main's newest: without it the CLI refuses the dry
// run (review of #1220).
export function refuseArguments(args) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--include-all')) return null;
  return `db:dry-run takes no arguments but --include-all (it was given: ${args.join(' ')}). It only lists what a push to the main project would apply.`;
}

/** The one command line: the fixed dry run, with `--include-all` when given. */
export const dryRunCommand = (args) => `${DRY_RUN_COMMAND}${args.includes('--include-all') ? ' --include-all' : ''}`;

// The CLI says "DRY RUN" before it does anything; without that line we can't be sure nothing was applied.
export function isDryRunOutput(output) {
  return /DRY RUN/.test(output);
}

// What the script prints when the CLI exits non-zero: the CLI's whole stderr and stdout, each under its own
// heading, so the real error is never cut off (the last lines alone hid it).
export function failureMessage(exitCode, stdout, stderr) {
  return [
    `The dry run failed (the Supabase CLI exited with ${exitCode}). Nothing was applied.`,
    '--- stderr ---',
    (stderr ?? '').trimEnd(),
    '--- stdout ---',
    (stdout ?? '').trimEnd(),
  ].join('\n');
}

// The migration files the dry run says it would push, in its order.
export function migrationsListed(output) {
  return [...output.matchAll(/^\s*•\s*(\S+\.sql)\s*$/gm)].map((match) => match[1]);
}

// What the dry run found: the files it would push, "up to date" only when the CLI says so, and otherwise
// unreadable (a changed CLI), so the script stops rather than report that nothing would be pushed.
export function readDryRun(output) {
  const files = migrationsListed(output);
  if (files.length > 0) return { kind: 'would-push', files };
  if (/up to date/i.test(output)) return { kind: 'up-to-date', files };
  return { kind: 'unreadable', files };
}
