// A throwaway local Supabase for the database tests, on the PC or a cloud machine (docs/testing.md, "A local test database").
// Usage: npm run db:local -- start|reset|stop|status [--slot N]   (N from 0 to 9; default DB_LOCAL_SLOT, else 1)
//   start   copies supabase/ (config and migrations, not the tests) to .local-db/slot-N/, moves its ports up by
//           N × 100, starts it in Docker (every migration applied from scratch), and writes .env.test.local, so
//           `npm run test:db` talks to it instead of the shared test project.
//   reset   copies the migrations again and rebuilds the database from them (after a migration changed).
//   stop    stops the stack, throws its data away, and removes .env.test.local.
//   status  says whether the slot's stack runs; never prints its keys.
// Needs Docker running; on a cloud machine `start` and `reset` start it (its lines go to .local-db/dockerd.log). Never touches the test project or the main project: it only starts containers on this
// computer. One slot per worktree; two worktrees on the same slot would share one database.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cliArgs, copied, dbPort, ensureDocker, envLocal, envPort, readSlot, slotConfig, slotDir } from './db-local-lib.mjs';
import { inCloud } from './github-check.mjs';
import { runCli } from './db-push-test-lib.mjs';

const ENV_FILE = '.env.test.local';

function fail(message) {
  console.error(`db:local stopped: ${message}`);
  process.exit(1);
}

function run(args, options = { stdio: 'inherit' }) {
  const done = runCli(args, options);
  if (done.error) fail(`the Supabase CLI didn't start: ${done.error.message}. Run npm ci first.`);
  return done;
}

/** Writes .local-db/slot-N/supabase/: the config with this slot's ports and name, and a fresh copy of everything else. */
function prepare(slot) {
  const target = join(slotDir(slot), 'supabase');
  // Everything copied before goes first, so a file since removed from supabase/ (a seed file, say) is not left behind;
  // the CLI's own .temp and .branches stay (the running stack's state).
  if (existsSync(target)) for (const name of readdirSync(target)) if (copied(name)) rmSync(join(target, name), { recursive: true, force: true });
  cpSync('supabase', target, { recursive: true, filter: (from) => copied(relative('supabase', from)) });
  writeFileSync(join(target, 'config.toml'), slotConfig(readFileSync('supabase/config.toml', 'utf8'), slot));
  return dbPort(readFileSync(join(target, 'config.toml'), 'utf8'));
}

/** In a cloud thread, starts Docker when it does not run; elsewhere Docker is the person's to start. */
function startDocker() {
  if (!inCloud()) return;
  const ready = ensureDocker({
    up: () => spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0,
    launch: () => {
      console.log('Starting Docker on this cloud machine.');
      mkdirSync('.local-db', { recursive: true });
      const log = openSync('.local-db/dockerd.log', 'a');
      const child = spawn('dockerd', [], { detached: true, stdio: ['ignore', log, log] });
      child.on('error', () => {}); // Not installed: `up` never answers, and the message below says so.
      child.unref();
    },
    wait: () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000),
  });
  if (!ready) fail('Docker did not start on this cloud machine; .local-db/dockerd.log says why.');
}

function writeEnv(slot, port) {
  const status = run(cliArgs('status', slot), { encoding: 'utf8' });
  if (status.status !== 0) fail(`'supabase status' failed:\n${status.stderr ?? ''}`);
  try {
    writeFileSync(ENV_FILE, envLocal(status.stdout ?? '', port));
  } catch (error) {
    fail(error.message);
  }
}

let action;
let slot;
try {
  action = process.argv[2];
  slot = readSlot(process.argv.slice(3), process.env);
  cliArgs(action ?? '', slot);
} catch (error) {
  fail(error.message);
}
if (!existsSync('supabase/config.toml')) fail('run it from the repository folder (supabase/config.toml not found).');

if (action === 'start') {
  startDocker();
  const port = prepare(slot);
  console.log(`Starting the local Supabase in slot ${slot} (database port ${port}). The first start downloads about 5 GB.`);
  if (run(cliArgs('start', slot)).status !== 0) fail('the local Supabase did not start (the lines above say why). Is Docker running?');
  writeEnv(slot, port);
  console.log(`Ready. ${ENV_FILE} points npm run test:db at slot ${slot}. Stop it with npm run db:local -- stop --slot ${slot}.`);
} else if (action === 'reset') {
  startDocker(); // A restarted cloud machine has Docker stopped (#1950).
  const port = prepare(slot);
  if (run(cliArgs('reset', slot)).status !== 0) fail('the reset failed (the lines above say why).');
  writeEnv(slot, port);
  console.log(`Slot ${slot} rebuilt from the migrations.`);
} else if (action === 'stop') {
  const done = run(cliArgs('stop', slot));
  // Only this slot's file goes: one pointing at another slot's database belongs to that slot's run.
  const port = existsSync(join(slotDir(slot), 'supabase', 'config.toml')) ? dbPort(readFileSync(join(slotDir(slot), 'supabase', 'config.toml'), 'utf8')) : undefined;
  if (existsSync(ENV_FILE) && (port === undefined || envPort(readFileSync(ENV_FILE, 'utf8')) === port)) rmSync(ENV_FILE);
  if (done.status !== 0) fail(`the Supabase CLI could not stop slot ${slot} (the lines above say why).`);
  console.log(`Slot ${slot} stopped and its data thrown away.`);
  console.log(existsSync(ENV_FILE) ? `${ENV_FILE} still points at another slot's database.` : `${ENV_FILE} removed: npm run test:db uses .env.test again.`);
} else {
  const done = run(cliArgs('status', slot), { encoding: 'utf8' });
  console.log(done.status === 0 ? `Slot ${slot} is running.` : `Slot ${slot} is not running.`);
  const port = existsSync(ENV_FILE) ? envPort(readFileSync(ENV_FILE, 'utf8')) : undefined;
  console.log(port === undefined ? `No ${ENV_FILE}: npm run test:db uses .env.test.` : `${ENV_FILE} is there: npm run test:db uses the local database on port ${port}.`);
}
