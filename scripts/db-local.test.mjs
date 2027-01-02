// Tests for the command npm run db:local itself (scripts/db-local.mjs), in a throwaway folder where Docker and the
// Supabase CLI are stand-ins; its pure parts are tested in db-local-lib.test.mjs.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';

const script = fileURLToPath(new URL('./db-local.mjs', import.meta.url));

// The Supabase CLI's stand-in: it works only while "Docker" is up, and writes down what it was asked.
const CLI = `const fs = require('fs');
fs.appendFileSync('asked.txt', process.argv[2] + '\\n');
if (!fs.existsSync('docker-up')) process.exit(1);
if (process.argv[2] === 'status') console.log('API_URL="http://127.0.0.1:54421"\\nPUBLISHABLE_KEY="p"\\nSECRET_KEY="s"');
`;

// The stand-ins are shell scripts, and only a cloud machine (Linux) starts Docker.
describe.skipIf(process.platform === 'win32')('npm run db:local on a cloud machine whose Docker is stopped', () => {
  let root;
  afterEach(() => root && rmSync(root, { recursive: true, force: true }));

  function run(action) {
    root = mkdtempSync(join(tmpdir(), 'db-local-'));
    const write = (path, text) => {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    write('supabase/config.toml', 'project_id = "grove"\n[db]\nport = 54322\n');
    write('node_modules/supabase/dist/supabase.js', CLI);
    write('bin/docker', '#!/bin/sh\ntest -f docker-up\n');
    write('bin/dockerd', '#!/bin/sh\ntouch docker-up\n');
    for (const name of ['docker', 'dockerd']) chmodSync(join(root, 'bin', name), 0o755);
    const env = withoutGitVariables(process.env, { CLAUDE_CODE_REMOTE: 'true', PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH}` });
    return spawnSync(process.execPath, [script, action, '--slot', '1'], { cwd: root, env, encoding: 'utf8' });
  }

  // Purpose: after a restart of the cloud machine, a reset starts Docker as a start does, and does not fail for it (#1950).
  it.each([['start', 'start'], ['reset', 'db']])('starts Docker before a %s', (action, asked) => {
    const done = run(action);
    expect(done.stdout).toContain('Starting Docker on this cloud machine.');
    expect(done.status).toBe(0);
    expect(readFileSync(join(root, 'asked.txt'), 'utf8')).toBe(`${asked}\nstatus\n`);
  });

  // Purpose: only what needs the database starts Docker: to ask for the status does not.
  it('leaves Docker stopped for a status', () => {
    expect(run('status').stdout).toContain('Slot 1 is not running.');
    expect(existsSync(join(root, 'docker-up'))).toBe(false);
  });
});
