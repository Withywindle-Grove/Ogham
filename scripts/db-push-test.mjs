// Applies supabase/migrations to the TEST project (grimoire-test), never the main one.
// Reads SUPABASE_TEST_DB_URL from .env.test. Run with `npm run db:push:test`.
//
// TEST is shared: it can already hold migrations from other open pull requests that this branch doesn't have
// (ruled 2026-11-11, db-1, docs/design/rulings/m5b-morning-rulings-2026-11-11.md; plan docs/plans/process-db-1.md).
// A plain `supabase db push` refuses then ("Remote migration versions not found in local migrations directory").
// So the script first reads TEST's list, and pushes from a temporary copy of supabase/ that holds an empty stand-in
// file for each version TEST has and this branch doesn't. Those count as applied; this branch's own unapplied
// migrations go on top (--include-all, because they can be older than another branch's). TEST's history table is
// never rewritten (no `migration repair`): the other pull requests rely on it. The pure parts are in
// db-push-test-lib.mjs (tested there).
//
// It asks before applying (#430): the CLI's own dry run lists what the push would apply, then on a terminal the script
// asks; `npm run db:push:test -- --yes` applies without asking. Without a terminal (every agent's shell) and without
// --yes it applies nothing and exits non-zero, so a push meant as a look never lands.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { answerApplies, applyArgs, checkHeldAgainstLocal, decidePush, dryRunArgs, pendingFromDryRun, remoteOnlyVersions, stubFile, wantsYes } from './db-push-test-lib.mjs';

const MAIN_PROJECT_REF = 'nplkqwzjdprpgpklatji';
const CLI = 'node_modules/supabase/dist/supabase.js';

/** Runs the CLI with Node directly, so no shell touches the connection string. */
function cli(args, options = {}) {
  return spawnSync(process.execPath, [resolve(CLI), ...args], options);
}

function fail(message) {
  console.error(`db:push:test stopped: ${message}`);
  process.exit(1);
}

try {
  process.loadEnvFile('.env.test');
} catch {
  fail('.env.test not found. Copy .env.test.example to .env.test and fill it in (see docs/testing.md).');
}

const dbUrl = process.env.SUPABASE_TEST_DB_URL?.trim();
if (!dbUrl) fail('SUPABASE_TEST_DB_URL is empty in .env.test.');
if (dbUrl.includes(MAIN_PROJECT_REF)) fail('SUPABASE_TEST_DB_URL points at the main project. Use the test project.');

const list = cli(['migration', 'list', '--db-url', dbUrl], { encoding: 'utf8' });
if (list.status !== 0) {
  process.stderr.write(list.stderr ?? '');
  fail("could not read the test project's migration list.");
}
let held;
try {
  held = remoteOnlyVersions(list.stdout ?? '');
  checkHeldAgainstLocal(held, readdirSync('supabase/migrations'));
} catch (error) {
  fail(error.message);
}

const yes = wantsYes(process.argv);

if (held.length > 0) {
  console.log(`The test project holds ${held.length} migration(s) from other pull requests; they stay as they are:`);
  for (const version of held) console.log(`  ${version}`);
}

// With something held, the look and the push both run from a temporary copy that holds the stand-ins.
const work = held.length === 0 ? '' : mkdtempSync(join(tmpdir(), 'grimoire-push-test-'));
// Ctrl-C during the push goes to the CLI, which stops; this script then cleans up the copy below.
process.on('SIGINT', () => {});
let status = 1;
try {
  if (work) {
    const supabase = join(work, 'supabase');
    cpSync('supabase/migrations', join(supabase, 'migrations'), { recursive: true });
    cpSync('supabase/config.toml', join(supabase, 'config.toml'));
    for (const version of held) {
      const stub = stubFile(version);
      writeFileSync(join(supabase, 'migrations', stub.name), stub.text);
    }
  }
  status = await lookThenPush();
} finally {
  if (work) rmSync(work, { recursive: true, force: true });
}
process.exit(status);

/**
 * The CLI's own dry run first, then the push only on a yes (#430). Returns the exit status; never calls fail(), whose
 * process.exit would skip the cleanup above.
 */
async function lookThenPush() {
  const look = cli(dryRunArgs(dbUrl, held, work), { encoding: 'utf8' });
  let pending;
  try {
    if (look.status !== 0) throw new Error('the dry run failed: applied nothing.');
    pending = pendingFromDryRun(look.stdout ?? '');
  } catch (error) {
    process.stderr.write(look.stderr ?? '');
    console.error(`db:push:test stopped: ${error.message}`);
    return 1;
  }
  const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const decision = decidePush({ pending, terminal, yes });
  if (decision === 'nothing') {
    console.log('Nothing to apply: the test project already has every migration on this branch.');
    return 0;
  }
  console.log(`${pending.length} migration(s) would be applied to the TEST project:`);
  for (const file of pending) console.log(`  ${file}`);
  if (decision === 'refuse') {
    console.error('Applied nothing: this is not a terminal, so there was no one to ask. To apply them: npm run db:push:test -- --yes');
    return 1;
  }
  if (decision === 'ask' && !(await askToApply())) {
    console.log('Applied nothing.');
    return 1;
  }
  return cli(applyArgs(dbUrl, held, work), { stdio: 'inherit' }).status ?? 1;
}

/** Asks on the terminal; only y or yes applies. Ctrl-C or the end of input counts as no. */
async function askToApply() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const stop = new AbortController();
  rl.on('SIGINT', () => stop.abort());
  rl.on('close', () => stop.abort());
  try {
    return answerApplies(await rl.question('Apply these to the TEST project? [y/N] ', { signal: stop.signal }));
  } catch {
    process.stdout.write('\n');
    return false;
  } finally {
    rl.close();
  }
}
