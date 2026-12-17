// Runs one SQL statement through the Supabase CLI without waiting for it, for a database test that needs a statement
// still at work while it sends requests (fix-732-repeat-overlap.test.ts: a lock held while two copies of one request
// arrive). The waiting twin is runSql (sqlQuery.mjs); plain JavaScript for the same reason (the tests' TypeScript has no
// Node types). Run with Node directly, so no shell touches the connection string.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const CLI = resolve('node_modules/supabase/dist/supabase.js');

/** @param {string[]} target `['--local']` or `['--db-url', url]` @param {string} sql one statement @returns {Promise<string>} */
export function runSqlLater(target, sql) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [CLI, 'db', 'query', '--agent', 'no', '-o', 'json', '--yes', ...target, '--', sql]);
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', fail);
    child.on('close', (status) => {
      if (status === 0) done(out);
      else fail(new Error(`The database query failed: ${err || out || `the Supabase CLI ended with no message (status ${status})`}`));
    });
  });
}
