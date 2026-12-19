// The parts of scripts/db-push-test.mjs that can be tested (ruled 2026-11-11, db-1; plan docs/plans/process-db-1.md),
// kept apart so the script always runs its main and the tests import these without running it. All are pure except
// runCli and lookThenPush, which takes its CLI runner and its question as parameters so a test can stand in for both.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const CLI = 'node_modules/supabase/dist/supabase.js';

/** Runs the CLI with Node directly, so no shell touches the connection string. */
export function runCli(args, options = {}) {
  return spawnSync(process.execPath, [resolve(CLI), ...args], options);
}

/**
 * The rows of `supabase migration list` output as { local, remote } pairs (each a version or ''), in order. Throws when
 * the output has no table whose first two columns are exactly Local and Remote, or a row it cannot read, so a changed
 * CLI format stops the caller instead of reading blind. One reader for every caller (cs-36): db:push:test reads the
 * versions held only remotely, db:push:main the versions MAIN holds (dungeon maps retro, finding 1).
 */
export function migrationListRows(listOutput) {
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
    return parsed.migrations.map((m) => {
      const pair = { local: String(m?.local ?? '').trim(), remote: String(m?.remote ?? '').trim() };
      // As a table row: a value that is neither empty nor a version stops the reader (review of PR 1434, delta nit 1).
      if (![pair.local, pair.remote].every((value) => value === '' || /^\d{14}$/.test(value))) throw new Error(`could not read the migration list (the entry ${JSON.stringify(m)}).`);
      return pair;
    });
  }
  const rows = listOutput.split(/\r?\n/).filter((line) => line.includes('|'));
  // The CLI may wrap each value in backticks, an empty one included (` `; seen 2026-12-06 on the PC: every held
  // version was missed, and the CLI's push then refused).
  const cells = (line) => line.split('|').map((cell) => cell.replaceAll('`', '').trim());
  const header = rows.findIndex((line) => {
    const [first, second] = cells(line);
    return first === 'Local' && second === 'Remote';
  });
  if (header === -1) throw new Error('could not read the migration list (no Local | Remote table).');
  const pairs = [];
  for (const line of rows.slice(header + 1)) {
    const [local = '', remote = ''] = cells(line);
    if (/^-+$/.test(local) || /^-+$/.test(remote)) continue;
    // A value that is neither empty nor a version means a format this can't read: stop instead of pushing blind.
    if (![local, remote].every((value) => value === '' || /^\d{14}$/.test(value))) throw new Error(`could not read the migration list (the row "${line.trim()}").`);
    pairs.push({ local, remote });
  }
  return pairs;
}

/**
 * The versions TEST holds that this branch doesn't: the rows whose Local column is empty and whose Remote column is a
 * version. Throws as migrationListRows does.
 */
export function remoteOnlyVersions(listOutput) {
  return migrationListRows(listOutput)
    .filter(({ local, remote }) => local === '' && remote !== '')
    .map(({ remote }) => remote);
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

const consoleIo = { log: (text) => console.log(text), error: (text) => console.error(text), stderr: (text) => process.stderr.write(text) };

/**
 * The CLI's own dry run first, then the push only on a yes (#430). Returns the exit status; never exits the process, so
 * the script's cleanup of the temporary copy always runs. `ask` puts the question on the terminal and resolves to true
 * for a yes; `run` (the CLI) and `terminal` default to the real ones.
 */
export async function lookThenPush({ dbUrl, held, work, yes, ask, run = runCli, terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY), io = consoleIo }) {
  const look = run(dryRunArgs(dbUrl, held, work), { encoding: 'utf8' });
  let pending;
  try {
    if (look.status !== 0) throw new Error('the dry run failed: applied nothing.');
    pending = pendingFromDryRun(look.stdout ?? '');
  } catch (error) {
    // The CLI says why it refused on stdout (the JSON output's place); without it the person sees no reason.
    if (look.status !== 0) io.stderr(look.stdout ?? '');
    io.stderr(look.stderr ?? '');
    io.error(`db:push:test stopped: ${error.message}`);
    return 1;
  }
  const decision = decidePush({ pending, terminal, yes });
  if (decision === 'nothing') {
    io.log('Nothing to apply: the test project already has every migration on this branch.');
    return 0;
  }
  io.log(`${pending.length} migration(s) would be applied to the TEST project:`);
  for (const file of pending) io.log(`  ${file}`);
  if (decision === 'refuse') {
    io.error('Applied nothing: this is not a terminal, so there was no one to ask. To apply them: npm run db:push:test -- --yes');
    return 1;
  }
  if (decision === 'ask' && !(await ask())) {
    io.log('Applied nothing.');
    return 1;
  }
  return run(applyArgs(dbUrl, held, work), { stdio: 'inherit' }).status ?? 1;
}
