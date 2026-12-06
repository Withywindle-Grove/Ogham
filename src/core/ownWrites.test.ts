import { describe, expect, it, vi } from 'vitest';
import { createRegistry, defineCommand, ok, runCommand, type CurrentUser } from './commands.ts';
import { isOwnRequest, noteOwnRequest, onOwnWrite, ownLineOwesReload, ownWriteDone } from './ownWrites.ts';
import type { Db } from './supabase.ts';

// A stand-in database: these commands never read or write through it.
const db = {} as unknown as Db;
const player: CurrentUser = { id: 'user-wren', roles: { reedmouth: 'player' } };

function registryWith(...commands: Parameters<ReturnType<typeof createRegistry>['register']>[0][]) {
  const registry = createRegistry();
  for (const command of commands) registry.register(command);
  return registry;
}

describe('this device’s own writes', () => {
  // The screens reload when a logged command answers, and its request id is known, so its log lines coming back
  // over the live connection can be told from another device's.
  it('a logged command tells the listeners once when it answers, and its request id is known as this page’s own', async () => {
    const seen: boolean[] = [];
    let id: string | undefined;
    const light = defineCommand({
      name: 'test.lightLantern',
      target: () => ({}),
      allowed: () => true,
      run: async (_db: Db, _user, _input: object, meta) => {
        // Known before the command answers: a line can come back before the answer does.
        id = meta?.requestId;
        seen.push(isOwnRequest(id));
        return ok('lit');
      },
    });
    const heard = vi.fn();
    const stop = onOwnWrite(heard);
    const result = await runCommand(registryWith(light), db, player, light, {});
    stop();
    expect(result.ok).toBe(true);
    expect(seen).toEqual([true]);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(isOwnRequest(id)).toBe(true);
  });

  // A command that failed may still have changed something before it failed: the screens reload all the same.
  it('a logged command that throws still tells the listeners', async () => {
    const explodes = defineCommand({
      name: 'test.explodes',
      target: () => ({}),
      allowed: () => true,
      run: async () => {
        throw new Error('The lantern exploded.');
      },
    });
    const heard = vi.fn();
    const stop = onOwnWrite(heard);
    const result = await runCommand(registryWith(explodes), db, player, explodes, {});
    stop();
    expect(result.ok).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  // A command whose answer never came may still be written a moment later (the connection dropped after the request
  // left): the screens reloaded too early, so its lines must reload them like another device's would.
  it('a command that throws or comes back failed is not known as this page’s own afterwards', async () => {
    const lost = defineCommand({
      name: 'test.lostAnswer',
      target: () => ({}),
      allowed: () => true,
      run: async () => {
        throw new Error('Failed to fetch');
      },
    });
    const refused = defineCommand({
      name: 'test.refusedByDatabase',
      target: () => ({}),
      allowed: () => true,
      run: async () => ({ ok: false as const, reason: 'failed' as const, message: 'The reeds are too wet.' }),
    });
    const registry = registryWith(lost, refused);
    for (const command of [lost, refused]) {
      const result = await runCommand(registry, db, player, command, {});
      expect(result.ok).toBe(false);
      const id = result.ok ? undefined : result.requestId;
      expect(typeof id).toBe('string');
      expect(isOwnRequest(id)).toBe(false);
    }
  });

  // A command that writes no log line (log: 'none') reloaded nothing before and reloads nothing now; a refused
  // command never ran.
  it('a command that is not logged, or is refused, tells nobody', async () => {
    const quiet = defineCommand({ name: 'test.quiet', log: 'none', target: () => ({}), allowed: () => true, run: async () => ok('done') });
    const refused = defineCommand({ name: 'test.refused', target: () => ({}), allowed: () => false, run: async () => ok('done') });
    const heard = vi.fn();
    const stop = onOwnWrite(heard);
    await runCommand(registryWith(quiet), db, player, quiet, {});
    await runCommand(registryWith(refused), db, player, refused, {});
    stop();
    expect(heard).not.toHaveBeenCalled();
  });

  // A request id of another device, or a line with none, is not this page's own.
  it('knows nothing of a request id it never ran', () => {
    expect(isOwnRequest('never-run')).toBe(false);
    expect(isOwnRequest(undefined)).toBe(false);
    expect(isOwnRequest(null)).toBe(false);
  });

  // The list of ids is bounded: the oldest is forgotten first, and a late line of a forgotten id just reloads.
  it('forgets the oldest ids past its bound and keeps the newest', () => {
    noteOwnRequest('oldest');
    for (let n = 0; n < 500; n += 1) noteOwnRequest(`later-${n}`);
    expect(isOwnRequest('oldest')).toBe(false);
    expect(isOwnRequest('later-499')).toBe(true);
  });

  // A listener that was stopped hears nothing more.
  it('stops telling a listener that was stopped', async () => {
    const light = defineCommand({ name: 'test.light', target: () => ({}), allowed: () => true, run: async () => ok('lit') });
    const heard = vi.fn();
    onOwnWrite(heard)();
    await runCommand(registryWith(light), db, player, light, {});
    expect(heard).not.toHaveBeenCalled();
  });
});

// A stand-in connection that takes a table or a function call and answers nothing: the commands below only name them.
const naming = {
  from: () => ({ headers: new Headers() }),
  rpc: () => ({ setHeader: () => ({}) }),
} as unknown as Db;

/** Runs a test command and gives back what the listeners heard: its tables, or null for "not known". */
async function heardFrom(command: Parameters<typeof registryWith>[0]): Promise<(readonly string[] | null)[]> {
  const heard: (readonly string[] | null)[] = [];
  const stop = onOwnWrite((tables) => heard.push(tables));
  await runCommand(registryWith(command), naming, player, command as never, {} as never);
  stop();
  return heard;
}

describe('the tables an own command tells the screens (reload by table, fix A1)', () => {
  // The screens reload only the parts that read what a command wrote, so the command must pass on every table it named.
  it('a command that writes rows itself tells the tables it named', async () => {
    const stow = defineCommand({
      name: 'test.stowRope',
      target: () => ({}),
      allowed: () => true,
      run: async (tagged: Db) => {
        tagged.from('inventory_lines' as never);
        tagged.from('actors' as never);
        return ok('stowed');
      },
    });
    expect(await heardFrom(stow)).toEqual([['inventory_lines', 'actors']]);
  });

  // The device cannot see what a database function writes: with no list from the command, every part must reload.
  it('a command that calls a database function, and names no tables for it, tells "not known"', async () => {
    const ring = defineCommand({
      name: 'test.ringBell',
      target: () => ({}),
      allowed: () => true,
      run: async (tagged: Db) => {
        tagged.from('actors' as never);
        (tagged.rpc as unknown as (name: string) => unknown)('ring_bell');
        return ok('rung');
      },
    });
    expect(await heardFrom(ring)).toEqual([null]);
  });

  // A command that says what its function writes gets a reload by table: its own list, with the tables it named.
  it('a command that calls a database function and lists its tables tells both lists', async () => {
    const ring = defineCommand({
      name: 'test.ringBellListed',
      target: () => ({}),
      allowed: () => true,
      changes: ['sessions'],
      run: async (tagged: Db) => {
        tagged.from('actors' as never);
        (tagged.rpc as unknown as (name: string) => unknown)('ring_bell');
        return ok('rung');
      },
    });
    expect(await heardFrom(ring)).toEqual([['actors', 'sessions']]);
  });
});

describe('an own line that comes back after the answer (reload by table, fix A1)', () => {
  // A command's list of tables can miss one. Its log line then says so, and the parts that read that table must
  // reload late and not never; a table the answer's reload covered must not reload twice.
  it('owes a reload only for a table the answer did not cover, and only once', () => {
    noteOwnRequest('request-listed');
    ownWriteDone('request-listed', ['actors']);
    expect(ownLineOwesReload('request-listed', 'actors')).toBe(false);
    expect(ownLineOwesReload('request-listed', 'sessions')).toBe(true);
    expect(ownLineOwesReload('request-listed', 'sessions')).toBe(false);
  });

  // When the answer reloaded everything, no line of that command owes anything more.
  it('owes nothing when the answer reloaded everything', () => {
    noteOwnRequest('request-all');
    ownWriteDone('request-all');
    expect(ownLineOwesReload('request-all', 'sessions')).toBe(false);
  });

  // A line that comes back before the answer: the answer's reload is still to come and will cover it.
  it('owes nothing before the command has answered', () => {
    noteOwnRequest('request-early');
    expect(ownLineOwesReload('request-early', 'sessions')).toBe(false);
  });
});
