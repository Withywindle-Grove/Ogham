import { describe, expect, it, vi } from 'vitest';
import { createRegistry, defineCommand, ok, runCommand, type CurrentUser } from './commands.ts';
import { isOwnRequest, noteOwnRequest, onOwnWrite, runAnswered } from './ownWrites.ts';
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

  // A command that says which row it wrote tells the listeners its table, so a part that reads one table alone can read
  // it at once (#2304); a command that says nothing, and one that failed, name no table.
  it('tells the listeners the table a command says it wrote, and none for one that failed', async () => {
    const setSeason = defineCommand({
      name: 'test.setSeason',
      target: () => ({}),
      allowed: () => true,
      wrote: () => ({ table: 'campaigns', id: 'reedmouth' }),
      run: async (_db: Db, _user, input: { works: boolean }) => (input.works ? ok('set') : { ok: false as const, reason: 'failed' as const, message: 'No answer.' }),
    });
    const tables: (string | undefined)[] = [];
    const stop = onOwnWrite((_id, table) => void tables.push(table));
    const registry = registryWith(setSeason);
    await runCommand(registry, db, player, setSeason, { works: true });
    await runCommand(registry, db, player, setSeason, { works: false });
    stop();
    expect(tables).toEqual(['campaigns', undefined]);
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

  // #1194: the caller of a command raises its own reload count in the same moment as the screens' reload (one draw, so
  // one round of reads), and only for its own command; a command that never answered (refused before it was sent, or
  // not logged) says so, and its caller reloads as before.
  it('runAnswered calls back at its own command’s answer only, and says whether it answered', async () => {
    const light = defineCommand({ name: 'test.lightAnswered', target: () => ({}), allowed: () => true, run: async () => ok('lit') });
    const quiet = defineCommand({ name: 'test.quietAnswered', log: 'none', target: () => ({}), allowed: () => true, run: async () => ok('done') });
    const refused = defineCommand({ name: 'test.refusedAnswered', target: () => ({}), allowed: () => false, run: async () => ok('done') });
    const registry = registryWith(light, quiet, refused);
    const order: string[] = [];
    const stop = onOwnWrite(() => order.push('screens'));
    const lit = await runAnswered((requestId) => runCommand(registry, db, player, light, {}, { requestId }), () => order.push('caller'));
    expect(lit.answered).toBe(true);
    expect(lit.value.ok).toBe(true);
    expect(order).toEqual(['screens', 'caller']);
    // Another command's answer while it waits is not its own.
    const other = vi.fn();
    const both = await runAnswered(async (requestId) => {
      await runCommand(registry, db, player, light, {});
      return runCommand(registry, db, player, quiet, {}, { requestId });
    }, other);
    expect(both.answered).toBe(false);
    expect(other).not.toHaveBeenCalled();
    const no = vi.fn();
    expect((await runAnswered((requestId) => runCommand(registry, db, player, refused, {}, { requestId }), no)).answered).toBe(false);
    expect(no).not.toHaveBeenCalled();
    stop();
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
