// The pure parts of `npm run db:local` (scripts/db-local.mjs): a throwaway local Supabase for the database tests on
// the PC, one per slot, so two worktrees can each have their own (docs/testing.md, "A local test database").
// Slot 0 is supabase/config.toml as it is (CI's ports, 54320-54329); slot N moves every port up by N × 100 and gives
// the stack its own name, so its containers and volumes never meet another slot's.

/** The Supabase containers the database tests don't need (the same list as CI's database shards, check.yml). */
export const EXCLUDED = 'studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta';

export const MAX_SLOT = 9;

/** The range the stack's own ports sit in (config.toml uses 54320 to 54329); slot 9 moves them up to 55229. */
const STACK_PORTS = [54000, 54999];

/** The folder that holds slot N's copy of supabase/ (git-ignored). */
export function slotDir(slot) {
  return `.local-db/slot-${slot}`;
}

/** The slot from the command line (`--slot N` or `--slot=N`), else DB_LOCAL_SLOT, else 1. Throws on anything but 0 to 9. */
export function readSlot(argv, env = {}) {
  const joined = argv.find((arg) => arg.startsWith('--slot='));
  const at = argv.indexOf('--slot');
  let raw = env.DB_LOCAL_SLOT;
  if (joined !== undefined) raw = joined.slice('--slot='.length) || '--slot= with no number';
  else if (at >= 0) raw = argv[at + 1] ?? '--slot with no number';
  if (raw === undefined || raw === '') return 1;
  if (!/^\d$/.test(String(raw)) || Number(raw) > MAX_SLOT) throw new Error(`The slot must be a number from 0 to ${MAX_SLOT}, not "${raw}".`);
  return Number(raw);
}

/**
 * supabase/config.toml for slot N: every `…port = <number>` line of the stack's own range (54000 to 54999) moved up by
 * N × 100, and project_id given the slot. Other ports (an outside mail server's, say) are left as they are.
 * Comments and every other line are kept as they are. Throws when the file has no project_id or no [db] port, so a
 * changed file stops the start instead of starting a stack on another slot's ports.
 */
export function slotConfig(toml, slot) {
  let sawId = false;
  const lines = toml.split(/\r?\n/).map((line) => {
    const id = /^(\s*project_id\s*=\s*")([^"]*)(".*)$/.exec(line);
    if (id) {
      sawId = true;
      return slot === 0 ? line : `${id[1]}${id[2]}-slot${slot}${id[3]}`;
    }
    const port = /^(\s*[a-z_]*port\s*=\s*)(\d+)(.*)$/.exec(line);
    if (port && Number(port[2]) >= STACK_PORTS[0] && Number(port[2]) <= STACK_PORTS[1]) return `${port[1]}${Number(port[2]) + slot * 100}${port[3]}`;
    return line;
  });
  if (!sawId) throw new Error('supabase/config.toml has no project_id line.');
  const out = lines.join('\n');
  if (dbPort(out) === undefined) throw new Error('supabase/config.toml has no port under [db].');
  return out;
}

/** The database port a config.toml names under [db] (not [db.pooler] or another table). */
export function dbPort(toml) {
  let table = '';
  for (const line of toml.split(/\r?\n/)) {
    const head = /^\s*\[([^\]]+)\]/.exec(line);
    if (head) {
      table = head[1].trim();
      continue;
    }
    const port = /^\s*port\s*=\s*(\d+)/.exec(line);
    if (table === 'db' && port) return Number(port[1]);
  }
  return undefined;
}

/** The database port a .env.test.local names in SUPABASE_TEST_DB_URL, or undefined. */
export function envPort(envText) {
  const match = /^SUPABASE_TEST_DB_URL=postgres(?:ql)?:\/\/[^@/]+@[^:/]+:(\d+)\//m.exec(envText);
  return match ? Number(match[1]) : undefined;
}

/** The value of one NAME="value" line of `supabase status -o env`, or ''. */
function statusValue(statusEnv, name) {
  for (const line of statusEnv.split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match && match[1] === name) return match[2].replace(/^"(.*)"$/, '$1');
  }
  return '';
}

/**
 * The lines of .env.test.local for a local stack, from `supabase status -o env` and the slot's database port. Vite's
 * loadEnv reads .env.test.local after .env.test, so `npm run test:db` then talks to the local stack. The database
 * address goes in SUPABASE_TEST_DB_URL, so the SQL checks (sqlTarget.ts) reach this slot's database, not slot 0's.
 * It says sslmode=disable: the local database has no TLS, and without it the CLI (3.4) prints "Connected to … without
 * TLS" on stdout, which breaks the SQL checks' JSON (Home Two's proof, 12 Dec 2026: 8 files failed on it).
 * Throws when the address or a key is missing, or the address isn't on this computer.
 */
export function envLocal(statusEnv, port) {
  const url = statusValue(statusEnv, 'API_URL');
  const publishable = statusValue(statusEnv, 'PUBLISHABLE_KEY') || statusValue(statusEnv, 'ANON_KEY');
  const secret = statusValue(statusEnv, 'SECRET_KEY') || statusValue(statusEnv, 'SERVICE_ROLE_KEY');
  if (!url || !publishable || !secret) throw new Error("Couldn't read the local Supabase's address and keys from 'supabase status'.");
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url)) throw new Error(`The local Supabase's address is not on this computer: ${url}`);
  return [
    '# Written by npm run db:local start; removed by npm run db:local stop. Points npm run test:db at a local Supabase.',
    `VITE_SUPABASE_URL=${url}`,
    `VITE_SUPABASE_PUBLISHABLE_KEY=${publishable}`,
    `SUPABASE_SECRET_KEY=${secret}`,
    `SUPABASE_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`,
    '',
  ].join('\n');
}

/** The CLI arguments for each action, run against slot N's folder. */
export function cliArgs(action, slot) {
  const workdir = ['--workdir', slotDir(slot)];
  if (action === 'start') return ['start', '-x', EXCLUDED, ...workdir];
  if (action === 'reset') return ['db', 'reset', '--local', ...workdir];
  if (action === 'stop') return ['stop', '--no-backup', ...workdir];
  if (action === 'status') return ['status', '-o', 'env', ...workdir];
  throw new Error(`Unknown action "${action}". Use start, reset, stop or status.`);
}

/** Whether a file of supabase/ is copied into a slot's folder: not the tests, nor the CLI's own .temp or .branches. */
export function copied(relativePath) {
  const top = relativePath.replace(/\\/g, '/').split('/')[0];
  return !['tests', '.temp', '.branches', 'CLAUDE.md'].includes(top);
}

/**
 * Starts Docker when it does not run (a cloud machine has it installed, not running). `up()` says whether it answers,
 * `launch()` starts it, `wait()` pauses a second. True when Docker answers, within `tries` seconds.
 */
export function ensureDocker({ up, launch, wait }, tries = 30) {
  if (up()) return true;
  launch();
  for (let i = 0; i < tries; i++) {
    wait();
    if (up()) return true;
  }
  return false;
}
