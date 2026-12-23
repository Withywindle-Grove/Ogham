// npm run db:local: a throwaway local Supabase per slot, so two worktrees on the PC can each test their own migrations.
// Purposes:
//   1. Slot 0 keeps supabase/config.toml's ports and name, so it is the same stack CI starts.
//   2. Slot N moves every port up by N × 100 and gives the stack its own name, so two slots never share a port,
//      a container or a volume.
//   3. The database port is read from [db], not from [db.pooler] or another table.
//   4. A config with no project_id or no [db] port stops the start instead of guessing.
//   5. The slot comes from --slot, then DB_LOCAL_SLOT, then 1; anything but 0 to 9 stops.
//   6. .env.test.local gets the local address, both keys and this slot's database address, without TLS (the CLI's
//      no-TLS warning on stdout broke the SQL checks); it never names a hosted project, and a missing key or an
//      address off this computer stops it.
//   7. The start leaves out the same containers as CI, and every action names the slot's own folder.
//   8. The tests and the CLI's own state are not copied into a slot's folder; the config and migrations are.
//   9. Stop removes .env.test.local only when it names this slot's database, and status says which one it names.
//  10. Only the stack's own ports move; a port outside its range (an outside mail server's) stays.
//  11. On a cloud machine a stopped Docker is started once and waited for; a running one is left alone.
import { describe, expect, it } from 'vitest';
import { EXCLUDED, cliArgs, copied, dbPort, ensureDocker, envLocal, envPort, readSlot, slotConfig, slotDir } from './db-local-lib.mjs';

const CONFIG = [
  'project_id = "grove"',
  '',
  '[api]',
  'port = 54321',
  '',
  '[db]',
  '# Port to use for the local database URL.',
  'port = 54322',
  'shadow_port = 54320',
  '',
  '[db.pooler]',
  'port = 54329',
  '',
  '[edge_runtime]',
  'inspector_port = 8083',
  '# smtp_port = 54325',
].join('\n');

describe('ensureDocker', () => {
  /** A Docker that answers from the `after`-th question on, and what was done to it. */
  const docker = (after) => {
    const done = { asked: 0, launched: 0 };
    return { done, up: () => ++done.asked >= after, launch: () => (done.launched += 1), wait: () => {} };
  };

  it('leaves a running Docker alone (purpose 11)', () => {
    const one = docker(1);
    expect(ensureDocker(one)).toBe(true);
    expect(one.done.launched).toBe(0);
  });

  it('starts it once and waits until it answers, or gives up (purpose 11)', () => {
    const slow = docker(4);
    expect(ensureDocker(slow)).toBe(true);
    expect(slow.done.launched).toBe(1);
    const never = docker(Infinity);
    expect(ensureDocker(never, 3)).toBe(false);
    expect(never.done).toEqual({ asked: 4, launched: 1 });
  });
});

describe('slotConfig', () => {
  it('keeps slot 0 as it is (purpose 1)', () => {
    expect(slotConfig(CONFIG, 0)).toBe(CONFIG);
  });

  it('moves every port up by N × 100 and names the stack after the slot (purpose 2)', () => {
    const out = slotConfig(CONFIG, 2);
    expect(out).toContain('project_id = "grove-slot2"');
    expect(out).toContain('port = 54521');
    expect(out).toContain('port = 54522');
    expect(out).toContain('shadow_port = 54520');
    expect(out).toContain('port = 54529');
    expect(out).toContain('inspector_port = 8083');
    expect(slotConfig(`${CONFIG}\n[auth.email.smtp]\nport = 587`, 2)).toContain('port = 587');
    expect(out).toContain('# smtp_port = 54325');
    expect(out).toContain('# Port to use for the local database URL.');
  });

  it('gives two slots no port in common (purpose 2)', () => {
    // The stack's own ports (54xxx); the edge runtime's inspector port is not the stack's and stays (purpose 10).
    const ports = (toml) => [...toml.matchAll(/^\s*[a-z_]*port\s*=\s*(54\d\d\d)/gm)].map((m) => m[1]);
    const one = new Set(ports(slotConfig(CONFIG, 1)));
    expect(ports(slotConfig(CONFIG, 3)).filter((p) => one.has(p))).toEqual([]);
  });

  it('stops when the config has no project_id or no [db] port (purpose 4)', () => {
    expect(() => slotConfig(CONFIG.replace('project_id = "grove"', ''), 1)).toThrow(/project_id/);
    expect(() => slotConfig('project_id = "grove"\n[api]\nport = 54321', 1)).toThrow(/\[db\]/);
  });
});

describe('dbPort', () => {
  it('reads the port under [db], not the pooler one (purpose 3)', () => {
    expect(dbPort(CONFIG)).toBe(54322);
    expect(dbPort(slotConfig(CONFIG, 4))).toBe(54722);
  });

  it('reads a Windows checkout (CRLF) the same (purpose 3)', () => {
    expect(dbPort(CONFIG.replace(/\n/g, '\r\n'))).toBe(54322);
  });
});

describe('readSlot', () => {
  it('takes --slot first, then DB_LOCAL_SLOT, then 1 (purpose 5)', () => {
    expect(readSlot(['--slot', '3'], { DB_LOCAL_SLOT: '2' })).toBe(3);
    expect(readSlot([], { DB_LOCAL_SLOT: '2' })).toBe(2);
    expect(readSlot([], {})).toBe(1);
    expect(readSlot(['--slot', '0'], {})).toBe(0);
    expect(readSlot(['--slot=2'], { DB_LOCAL_SLOT: '3' })).toBe(2);
  });

  it('stops on anything but 0 to 9, and on --slot with no number (purpose 5)', () => {
    expect(() => readSlot(['--slot', '10'], {})).toThrow(/0 to 9/);
    expect(() => readSlot(['--slot', 'x'], {})).toThrow(/0 to 9/);
    expect(() => readSlot(['--slot'], { DB_LOCAL_SLOT: '2' })).toThrow(/no number/);
    expect(() => readSlot(['--slot='], {})).toThrow(/0 to 9/);
  });
});

describe('envLocal', () => {
  const STATUS = ['API_URL="http://127.0.0.1:54421"', 'PUBLISHABLE_KEY="sb_publishable_invented"', 'SECRET_KEY="sb_secret_invented"', 'DB_URL="postgresql://x"'].join('\n');

  it('writes the address, both keys and the slot database address (purpose 6)', () => {
    const out = envLocal(STATUS, 54422);
    expect(out).toContain('VITE_SUPABASE_URL=http://127.0.0.1:54421');
    expect(out).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_invented');
    expect(out).toContain('SUPABASE_SECRET_KEY=sb_secret_invented');
    // sslmode=disable: without it the CLI prints a no-TLS line on stdout and the SQL checks' JSON breaks.
    expect(out).toContain('SUPABASE_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54422/postgres?sslmode=disable\n');
    expect(out).not.toMatch(/supabase\.co/);
  });

  it('names the slot database port, which stop and status read back (purpose 9)', () => {
    expect(envPort(envLocal(STATUS, 54422))).toBe(54422);
    expect(envPort('VITE_SUPABASE_URL=https://invented.supabase.co\n')).toBeUndefined();
  });

  it('falls back to the older key names (purpose 6)', () => {
    const old = 'API_URL="http://127.0.0.1:54321"\nANON_KEY="anon-invented"\nSERVICE_ROLE_KEY="service-invented"';
    expect(envLocal(old, 54322)).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=anon-invented');
    expect(envLocal(old, 54322)).toContain('SUPABASE_SECRET_KEY=service-invented');
  });

  it('stops on a missing key or an address off this computer (purpose 6)', () => {
    expect(() => envLocal('API_URL="http://127.0.0.1:54321"\nPUBLISHABLE_KEY="p"', 54322)).toThrow(/address and keys/);
    expect(() => envLocal(STATUS.replace('http://127.0.0.1:54421', 'https://invented.supabase.co'), 54322)).toThrow(/not on this computer/);
  });
});

describe('cliArgs', () => {
  it('leaves out the same containers as CI and names the slot folder (purpose 7)', () => {
    expect(cliArgs('start', 2)).toEqual(['start', '-x', EXCLUDED, '--workdir', '.local-db/slot-2']);
    expect(EXCLUDED).toBe('studio,imgproxy,edge-runtime,logflare,vector,supavisor,mailpit,postgres-meta');
    expect(cliArgs('reset', 2)).toEqual(['db', 'reset', '--local', '--workdir', slotDir(2)]);
    expect(cliArgs('stop', 2)).toEqual(['stop', '--no-backup', '--workdir', slotDir(2)]);
    expect(cliArgs('status', 2)).toEqual(['status', '-o', 'env', '--workdir', slotDir(2)]);
    expect(() => cliArgs('push', 2)).toThrow(/Unknown action/);
  });
});

describe('copied', () => {
  it('copies the config and migrations, not the tests or the CLI state (purpose 8)', () => {
    expect(copied('config.toml')).toBe(true);
    expect(copied('migrations/20261212000000_x.sql')).toBe(true);
    expect(copied('migrations\\20261212000000_x.sql')).toBe(true);
    expect(copied('tests/a.test.ts')).toBe(false);
    expect(copied('.temp/project-ref')).toBe(false);
    expect(copied('.branches/x')).toBe(false);
    expect(copied('')).toBe(true);
  });
});
