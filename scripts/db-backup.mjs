// Backs up the MAIN Supabase project before a migration is pushed to it: the structure and the data of our
// own tables, as two SQL files in backups/ (git-ignored, never committed). See docs/testing.md, Backups.
//
// How: the Supabase CLI (linked to the main project) writes a pg_dump script with short-lived connection
// details (`supabase db dump --dry-run`); we run that script with PostgreSQL's own pg_dump (the PostgreSQL 17
// command-line tools), so no Docker is needed and no password is typed. The script is never printed or saved.
//
// It stops unless the CLI is linked to the main project and each dump script it prints names the main project
// (db-backup-lib.mjs): it dumps whatever project the CLI resolves (SUPABASE_PROJECT_ID wins over the link) and names the
// files main-…, so another project would have had its data saved under the main project's name.
//
// `--into=<folder>` saves there instead of backups/: the daily backup (scripts/daily-backup.mjs) uses it, so its files
// never count as the fresh backup a push to main needs.
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { backupFolder, dumpTargetProblem, LINKED_REF_FILE, linkedProjectProblem } from './db-backup-lib.mjs';

const { folder, error } = backupFolder(process.argv.slice(2));
if (error) {
  console.error(`db:backup stopped: ${error}`);
  process.exit(1);
}

let linkedRef = null;
try {
  linkedRef = readFileSync(LINKED_REF_FILE, 'utf8');
} catch {
  // No link: linkedProjectProblem says so.
}
const problem = linkedProjectProblem(linkedRef);
if (problem) {
  console.error(`db:backup stopped: ${problem}`);
  process.exit(1);
}

const windows = process.platform === 'win32';
const PG_BIN = 'C:\\Program Files\\PostgreSQL\\17\\bin';
const BASH = windows ? 'C:\\Program Files\\Git\\bin\\bash.exe' : 'bash';
if (windows && !existsSync(`${PG_BIN}\\pg_dump.exe`)) {
  console.error(`pg_dump not found in ${PG_BIN}. Install the PostgreSQL 17 command-line tools first (docs/testing.md, Backups).`);
  process.exit(1);
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
mkdirSync(folder, { recursive: true });

for (const [label, flags] of [
  ['structure', []],
  ['data', ['--data-only', '--use-copy']],
]) {
  // Our own fixed flags only, so running it as one command line is safe.
  let script;
  try {
    script = execSync(`npx supabase db dump --linked --dry-run ${flags.join(' ')}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    // The error itself holds what the CLI printed, connection details included: never let it reach the screen or a log.
    console.error(`The ${label} backup failed: the Supabase CLI gave no dump script. Check the network and the login (\`npx supabase login\`).`);
    process.exit(1);
  }
  // The script names the project it dumps; it must be the main one (only the reason is printed, never the script).
  const target = dumpTargetProblem(script);
  if (target) {
    console.error(`db:backup stopped: ${target}`);
    process.exit(1);
  }
  // The CLI abbreviates --quote-all-identifiers, which Windows' pg_dump doesn't accept.
  const runnable = script.replaceAll('--quote-all-identifier ', '--quote-all-identifiers ');
  const dump = spawnSync(BASH, ['-s'], {
    input: runnable,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    // Without PGHOSTADDR or PGSERVICE from the caller: either could send pg_dump past the host checked above (#438).
    env: { ...process.env, PGHOSTADDR: undefined, PGSERVICE: undefined, PATH: windows ? `${PG_BIN};${process.env.PATH}` : process.env.PATH },
  });
  const file = `${folder}/main-${stamp}-${label}.sql`;
  if (dump.status !== 0 || !dump.stdout) {
    console.error(`The ${label} backup failed: ${(dump.stderr || 'no output').split('\n').slice(-3).join(' ').trim()}`);
    process.exit(1);
  }
  writeFileSync(file, dump.stdout);
  console.log(`Saved ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
}
