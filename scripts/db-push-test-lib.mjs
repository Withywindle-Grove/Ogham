// The pure parts of scripts/db-push-test.mjs (ruled 2026-11-11, db-1; plan docs/plans/process-db-1.md), kept apart so
// the script always runs its main and the tests import these without running it.

/**
 * The versions TEST holds that this branch doesn't, from `supabase migration list` text output: the table rows whose
 * Local column is empty and whose Remote column is a version. Throws when the output has no table whose first two
 * columns are exactly Local and Remote, so a changed CLI format stops the push instead of pushing blind.
 */
export function remoteOnlyVersions(listOutput) {
  // Outside an interactive terminal the CLI prints the list as one JSON line ({"migrations":[{local, remote, time}]};
  // database session 4, 2026-11-12): read the same pairs from it.
  for (const line of listOutput.split(/\r?\n/)) {
    if (!line.trimStart().startsWith('{')) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!parsed || !Array.isArray(parsed.migrations)) continue;
    return parsed.migrations
      .filter((m) => m && (m.local ?? '') === '' && /^\d{14}$/.test(String(m.remote ?? '')))
      .map((m) => String(m.remote));
  }
  const rows = listOutput.split(/\r?\n/).filter((line) => line.includes('|'));
  const cells = (line) => line.split('|').map((cell) => cell.trim());
  const header = rows.findIndex((line) => {
    const [first, second] = cells(line);
    return first === 'Local' && second === 'Remote';
  });
  if (header === -1) throw new Error('could not read the migration list (no Local | Remote table).');
  const versions = [];
  for (const line of rows.slice(header + 1)) {
    const [local = '', remote = ''] = cells(line);
    if (/^-+$/.test(local) || /^-+$/.test(remote)) continue;
    if (local === '' && /^\d{14}$/.test(remote)) versions.push(remote);
  }
  return versions;
}

/**
 * A backstop against misreading the list: a version said to be held only on TEST must not be one of this branch's own
 * files. Throws with the clashing versions.
 */
export function checkHeldAgainstLocal(held, localFiles) {
  const local = new Set(localFiles.map((name) => name.slice(0, 14)));
  const clash = held.filter((version) => local.has(version));
  if (clash.length > 0) throw new Error(`the list says TEST alone holds ${clash.join(', ')}, but this branch has them: stopped rather than guess.`);
}

/** The empty stand-in for a version TEST holds from another pull request: never run, only counted as applied. */
export function stubFile(version) {
  return {
    name: `${version}_held_on_test.sql`,
    text: `-- Stand-in for ${version}, applied to TEST by another open pull request (scripts/db-push-test.mjs).\n`,
  };
}

/**
 * The push's arguments, always with --include-all; with something held, from the temporary copy (`--workdir`,
 * the folder that holds its supabase/), so this branch's migrations go on top of the held ones.
 */
export function pushArgs(dbUrl, held, work) {
  // Always --include-all: a branch's migration can be stamped older than TEST's newest even with nothing held (session 2, 2026-11-12).
  return held.length === 0 ? ['db', 'push', '--db-url', dbUrl, '--include-all'] : ['db', 'push', '--db-url', dbUrl, '--include-all', '--workdir', work];
}

/**
 * The look before the push (#430): the CLI's own dry run with the push's arguments, so its list is the push's. JSON
 * output is asked for by name, because the CLI prints text on a terminal and JSON elsewhere.
 */
export function dryRunArgs(dbUrl, held, work) {
  return [...pushArgs(dbUrl, held, work), '--dry-run', '--output-format', 'json'];
}

/** The push itself, with the look's arguments; `--yes` stops the CLI asking again after this script's own question. */
export function applyArgs(dbUrl, held, work) {
  return [...pushArgs(dbUrl, held, work), '--yes'];
}

/**
 * The migration files the dry run would apply, from its JSON line ({"dryRun":true,"migrations":["<file>.sql",…]}).
 * Throws when there is no such line, so a changed CLI format stops the push instead of pushing blind.
 */
export function pendingFromDryRun(stdout) {
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trimStart().startsWith('{')) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (parsed?.dryRun === true && Array.isArray(parsed.migrations) && parsed.migrations.every((m) => typeof m === 'string')) {
      return parsed.migrations;
    }
  }
  throw new Error('could not read the dry run (no JSON list of migrations): applied nothing.');
}

/** True when the command line holds `--yes` (`npm run db:push:test -- --yes`). */
export function wantsYes(argv) {
  return argv.slice(2).includes('--yes');
}

/**
 * What the script does with the dry run's list: 'nothing' (say so, ask nothing), 'apply' (--yes), 'ask' (a terminal),
 * or 'refuse' (no terminal and no --yes: apply nothing, exit non-zero). An agent's shell is not a terminal, so an
 * agent's push applies only with --yes.
 */
export function decidePush({ pending, terminal, yes }) {
  if (pending.length === 0) return 'nothing';
  if (yes) return 'apply';
  return terminal ? 'ask' : 'refuse';
}

/** Only y or yes (any case, spaces trimmed) applies; anything else, a blank answer included, is a no. */
export function answerApplies(answer) {
  return /^(y|yes)$/i.test(String(answer ?? '').trim());
}
