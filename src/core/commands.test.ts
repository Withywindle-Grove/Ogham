import { describe, expect, it } from 'vitest';
import type { PostgrestError } from '@supabase/supabase-js';
import { createRegistry, defineCommand, failed, fromWrite, isGm, ok, runCommand, STALE, TOO_LONG, type CurrentUser, type UndoKind } from './commands.ts';
import type { Db } from './supabase.ts';
import { describeEntry, groupEntries, type LogSentence } from './events.ts';
import { event, playerReads } from '../testing/logRecordParts.ts';

// A stand-in database that fails the test if anything touches it.
const untouchable = new Proxy({}, {
  get() {
    throw new Error('the database was touched');
  },
}) as unknown as Db;

const gm: CurrentUser = { id: 'user-gm', roles: { reedmouth: 'gm' } };
const player: CurrentUser = { id: 'user-wren', roles: { reedmouth: 'player' } };

const lightLantern = defineCommand({
  name: 'test.lightLantern',
  target: (input: { campaignId: string }) => input,
  allowed: (user, target) => isGm(user, target.campaignId),
  run: async (db: Db) => {
    void db.from; // touches the database: must never happen when refused
    return ok('lit');
  },
});

const harmless = defineCommand({
  name: 'test.harmless',
  target: () => ({}),
  allowed: () => true,
  run: async () => ok('done'),
});

const explodes = defineCommand({
  name: 'test.explodes',
  target: () => ({}),
  allowed: () => true,
  run: async () => {
    throw new Error('The lantern exploded.');
  },
});

function registryWith(...commands: Parameters<ReturnType<typeof createRegistry>['register']>[0][]) {
  const registry = createRegistry();
  for (const command of commands) registry.register(command);
  return registry;
}

describe('running commands', () => {
  it('runs an allowed command and returns its result', async () => {
    const result = await runCommand(registryWith(harmless), untouchable, player, harmless, {});
    expect(result).toEqual({ ok: true, value: 'done' });
  });

  it("refuses a command the user isn't allowed to run, without touching the database", async () => {
    const result = await runCommand(registryWith(lightLantern), untouchable, player, lightLantern, { campaignId: 'reedmouth' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('not-allowed');
  });

  it('refuses every command when nobody is signed in', async () => {
    const result = await runCommand(registryWith(harmless), untouchable, null, harmless, {});
    expect(result.ok).toBe(false);
  });

  it("refuses to run a command that isn't registered", async () => {
    const result = await runCommand(createRegistry(), untouchable, gm, harmless, {});
    expect(result.ok).toBe(false);
  });

  it('reports a command that throws as failed instead of crashing the screen', async () => {
    const result = await runCommand(registryWith(explodes), untouchable, gm, explodes, {});
    expect(result).toEqual({ ok: false, reason: 'failed', message: 'The lantern exploded.', requestId: expect.any(String) });
  });
});

describe('a retired campaign', () => {
  const retiredGm: CurrentUser = { ...gm, retired: ['reedmouth'] };
  const bringBack = defineCommand({ ...lightLantern, name: 'test.bringBack', whileRetired: true, run: async () => ok('back') });
  const registry = createRegistry();
  registry.register(lightLantern);
  registry.register(bringBack);

  it('refuses every change in it, even for the GM, with a plain message and without touching the database', async () => {
    expect(registry.can(retiredGm, 'test.lightLantern', { campaignId: 'reedmouth' })).toBe(false);
    expect(await runCommand(registry, untouchable, retiredGm, lightLantern, { campaignId: 'reedmouth' })).toEqual({
      ok: false,
      reason: 'not-allowed',
      message: 'This campaign is retired, so nothing in it can change.',
    });
  });

  it('still lets the GM bring it back, and leaves other campaigns alone', async () => {
    expect(await runCommand(registry, untouchable, retiredGm, bringBack, { campaignId: 'reedmouth' })).toEqual({ ok: true, value: 'back' });
    const alsoElsewhere: CurrentUser = { ...retiredGm, roles: { ...gm.roles, fenwick: 'gm' } };
    expect(registry.can(alsoElsewhere, 'test.lightLantern', { campaignId: 'fenwick' })).toBe(true);
  });
});

describe('the registry', () => {
  it('refuses to register two commands with the same name', () => {
    expect(() => registryWith(harmless, harmless)).toThrow(/already registered/);
  });

  it("can() says no to a command that isn't registered", () => {
    expect(createRegistry().can(gm, 'test.harmless', {})).toBe(false);
  });

  it('can() asks the command its own rule', () => {
    const registry = registryWith(lightLantern);
    expect(registry.can(gm, 'test.lightLantern', { campaignId: 'reedmouth' })).toBe(true);
    expect(registry.can(player, 'test.lightLantern', { campaignId: 'reedmouth' })).toBe(false);
    expect(registry.can(null, 'test.lightLantern', { campaignId: 'reedmouth' })).toBe(false);
  });
});

describe('a command’s log sentence (LW2, #1087)', () => {
  // Priya (the GM) lit a lantern; Sam reads the line. The kind is made up, so core's own switch only has its fallback.
  const lit = (type = 'test.lightLantern') =>
    groupEntries([event(type, 'lanterns', 'lantern-1', null, { name: 'Marsh lantern' })])[0]!;
  const withSentence = (describe: LogSentence) => defineCommand({ ...lightLantern, describe });

  it('reads the line in the command’s own sentence first, with core’s words', () => {
    // A command that words its own line is read in its words, and "by" names who did it as core does.
    const registry = registryWith(withSentence((entry, words) => words.by(`lit the ${String(entry.main.after?.name)}`)));
    expect(describeEntry(lit(), playerReads, registry)).toBe('Priya lit the Marsh lantern.');
  });

  it('falls back to core’s words when the sentence answers null', () => {
    // A sentence that says "not mine" (null) leaves the line to describeEntry's own cases, as today.
    const registry = registryWith(withSentence(() => null));
    expect(describeEntry(lit(), playerReads, registry)).toBe(describeEntry(lit(), playerReads));
    expect(describeEntry(lit(), playerReads, registry)).toBe('Priya changed something.');
  });

  it('falls back to core’s words when the kind has no sentence', () => {
    // A command without a sentence, and a kind no command claims, read as they do without the registry.
    const registry = registryWith(lightLantern);
    expect(registry.sentenceOf('test.lightLantern')).toBeUndefined();
    expect(describeEntry(lit(), playerReads, registry)).toBe('Priya changed something.');
    expect(describeEntry(lit('test.unknown'), playerReads, registry)).toBe('Priya changed something.');
  });

  it('refuses a second sentence for one kind', () => {
    // Two modules cannot both claim one line: a kind's second sentence throws.
    const registry = createRegistry();
    registry.registerKind('test.oldLantern', { describe: () => 'one' });
    expect(() => registry.registerKind('test.oldLantern', { describe: () => 'two' })).toThrow(/already has a log sentence/);
  });

  it('refuses a kind of entry named for a registered command, with or without its own sentence', () => {
    // A command's parts sit on its definition: registerKind cannot give a sentence to a command, even one that has none.
    expect(() => registryWith(withSentence(() => 'one')).registerKind('test.lightLantern', { describe: () => 'two' })).toThrow(/is a command/);
    expect(() => registryWith(lightLantern).registerKind('test.lightLantern', { describe: () => 'two' })).toThrow(/is a command/);
    expect(registryWith(lightLantern).sentenceOf('test.lightLantern')).toBeUndefined();
  });

  it('refuses a command registered later under a kind already named by registerKind', () => {
    // The other order: the command would take the kind's sentence unseen, so registering it throws.
    const registry = createRegistry();
    registry.registerKind('test.lightLantern', { describe: () => 'older' });
    expect(() => registry.register(lightLantern)).toThrow(/no command is named for/);
  });

  it('reads a kind no command is named for in the sentence given for it', () => {
    // Old lines of a kind no command writes still read in their module's words; a kind with no parts reads as core does.
    const registry = createRegistry();
    registry.registerKind('test.oldLantern', { describe: (_entry, words) => words.by('put out a lantern') });
    registry.registerKind('test.burnOut', {});
    expect(registry.has('test.oldLantern')).toBe(false);
    expect(describeEntry(lit('test.oldLantern'), playerReads, registry)).toBe('Priya put out a lantern.');
    expect(registry.sentenceOf('test.burnOut')).toBeUndefined();
  });
});

describe('a command’s undo kind (LW5, #1520)', () => {
  const withUndo = (name: string, ...undo: UndoKind[]) => defineCommand({ ...harmless, name, undo });

  // Purpose: a command's own undo kinds land in the registry's lists, a command with two kinds in both, and nothing
  // else (core keeps no lists since LW12, #1527: each module's names moved to their definitions); a command with
  // none is in neither, and with no command that splits a stack there is no split.
  it('answers the commands’ own undo kinds alone, each list sorted, and no split of its own', () => {
    const registry = registryWith(withUndo('test.lightLantern', 'making'), withUndo('test.snuffLantern', 'deletion'), withUndo('test.burnLantern', 'making', 'deletion'), harmless);
    const kinds = registry.undoKinds();
    expect(kinds.makings).toEqual(['test.burnLantern', 'test.lightLantern']);
    expect(kinds.deletions).toEqual(['test.burnLantern', 'test.snuffLantern']);
    expect(kinds.makings).not.toContain('test.snuffLantern');
    expect(kinds.deletions).not.toContain('test.lightLantern');
    expect([...kinds.makings, ...kinds.deletions]).not.toContain('test.harmless');
    expect(kinds.makings).toEqual([...kinds.makings].sort());
    expect(kinds.deletions).toEqual([...kinds.deletions].sort());
    expect(kinds.split).toBeNull();
  });

  // Purpose: a command that names the split on its definition is the registry's split.
  it('answers a command’s own split', () => {
    expect(registryWith(withUndo('test.splitLantern', 'split')).undoKinds().split).toBe('test.splitLantern');
  });

  // Purpose: a kind no command is named for gives its undo kind through registerKind, as it gives its sentence.
  it('answers a kind no command is named for, given through registerKind', () => {
    const registry = createRegistry();
    registry.registerKind('test.lanternGutters', { undo: ['deletion'] });
    expect(registry.undoKinds().deletions).toContain('test.lanternGutters');
    expect(registry.undoKinds().makings).not.toContain('test.lanternGutters');
  });

  // Purpose: one kind cannot be given its undo kind twice, as it cannot be given two sentences.
  it('refuses a kind given its undo kind twice', () => {
    const registry = createRegistry();
    registry.registerKind('test.lanternGutters', { undo: ['deletion'] });
    expect(() => registry.registerKind('test.lanternGutters', { undo: ['making'] })).toThrow(/already has an undo kind/);
  });

  // Purpose: Undo's merge-back names one command, so a second split throws (the split is named only in the registry's lists since LW8).
  it('refuses a second split', () => {
    expect(() => registryWith(withUndo('test.splitLantern', 'split'), withUndo('test.splitWick', 'split'))).toThrow(/Undo merges back only one/);
  });
});

describe('reading database writes', () => {
  const error = (code: string, message: string) => ({ code, message, details: '', hint: '' }) as unknown as PostgrestError;

  it('returns the written row', () => {
    expect(fromWrite({ data: [{ id: 'row-1' }], error: null })).toEqual({ ok: true, value: { id: 'row-1' } });
  });

  it('treats a write the access rules filtered out (no rows) as not allowed', () => {
    expect(fromWrite({ data: [], error: null })).toMatchObject({ ok: false, reason: 'not-allowed' });
  });

  it('treats a permission error from the database as not allowed', () => {
    expect(fromWrite({ data: null, error: error('42501', 'denied') })).toMatchObject({ ok: false, reason: 'not-allowed' });
  });

  it('a save refused because it was made from an old copy is "stale", in the plain words the screens show (M5 step 4)', () => {
    expect(fromWrite({ data: null, error: error('GR409', 'whatever the database said') })).toEqual({ ok: false, reason: 'stale', message: STALE });
    expect(STALE).toBe("That's changed since. Here's the latest.");
  });

  // Purpose: a value over its size limit says so in the approved words, whatever table it is in; another check keeps its own (#1605).
  it('a value too long to store is said in plain words, never as the database wrote it', () => {
    const refused = (constraint: string) => fromWrite({ data: null, error: error('23514', `new row for relation "actors" violates check constraint "${constraint}"`) });
    expect(refused('actors_notes_size')).toEqual({ ok: false, reason: 'failed', message: "That's too long to save. Make it shorter, then try again." });
    expect(refused('requests_entry_size')).toMatchObject({ message: TOO_LONG });
    expect(refused('actors_level_check')).toMatchObject({ message: expect.stringContaining('actors_level_check') });
  });

  it('reports other database errors as failed, with their message', () => {
    expect(fromWrite({ data: null, error: error('23514', 'name is empty') })).toEqual({
      ok: false,
      reason: 'failed',
      message: 'name is empty',
    });
  });
});

describe('fiat', () => {
  // Records the tag each request carries (see eventTags.ts), instead of talking to a database.
  function recordingDb() {
    const tags: { fiat: boolean; reason: string | null; type: string }[] = [];
    const db = {
      from: () => {
        const headers = new Headers();
        queueMicrotask(() => {
          const value = headers.get('x-grimoire-command');
          if (value) tags.push(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)))));
        });
        return { headers };
      },
    } as unknown as Db;
    return { db, tags };
  }

  const editSheet = defineCommand({
    name: 'test.editSheet',
    target: (input: { campaignId: string; ownerUserId: string }) => input,
    allowed: (user, target) => isGm(user, target.campaignId) || target.ownerUserId === user.id,
    // The GM using a player's own power on that player's character is a ruling.
    fiat: (user, target) => isGm(user, target.campaignId) && target.ownerUserId !== user.id,
    run: async (db: Db) => {
      db.from('actors');
      return ok('saved');
    },
  });
  const sheet = { campaignId: 'reedmouth', ownerUserId: 'user-wren' };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("the GM changing a player's character is tagged fiat, with the reason", async () => {
    const { db, tags } = recordingDb();
    await runCommand(registryWith(editSheet), db, gm, editSheet, sheet, { reason: '  The fever breaks. ' });
    await settle();
    expect(tags).toEqual([expect.objectContaining({ type: 'test.editSheet', fiat: true, reason: 'The fever breaks.' })]);
  });

  it("the owner doing the same isn't fiat, and a reason without fiat is dropped", async () => {
    const { db, tags } = recordingDb();
    await runCommand(registryWith(editSheet), db, player, editSheet, sheet, { reason: 'Because' });
    await settle();
    expect(tags).toEqual([expect.objectContaining({ fiat: false, reason: null })]);
  });

  it("a command that can't be fiat never is, even for the GM", async () => {
    const { db, tags } = recordingDb();
    const plain = defineCommand({ ...editSheet, name: 'test.plain', fiat: undefined });
    await runCommand(registryWith(plain), db, gm, plain, sheet, { reason: 'Because' });
    await settle();
    expect(tags).toEqual([expect.objectContaining({ fiat: false, reason: null })]);
  });
});

describe('request ids (M5 step 4: a command tried again is applied once)', () => {
  // Records each request's tag, in the order the command makes them.
  function recordingDb() {
    const tags: { requestId: string; part: number; type: string }[] = [];
    const db = {
      from: () => {
        const headers = new Headers();
        queueMicrotask(() => {
          const value = headers.get('x-grimoire-command');
          if (value) tags.push(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)))));
        });
        return { headers };
      },
    } as unknown as Db;
    return { db, tags };
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  // Two requests, then a failure (a lost connection, say).
  const twoSteps = defineCommand({
    name: 'test.twoSteps',
    target: (input: { campaignId: string }) => input,
    allowed: (user, target) => isGm(user, target.campaignId),
    run: async (db: Db) => {
      db.from('actors');
      db.from('inventory_lines');
      return failed('The connection dropped.');
    },
  });

  it("each request a command makes carries the command's one request id and its own number, in order", async () => {
    const { db, tags } = recordingDb();
    await runCommand(registryWith(twoSteps), db, gm, twoSteps, { campaignId: 'reedmouth' });
    await settle();
    expect(tags.map((t) => t.part)).toEqual([0, 1]);
    expect(new Set(tags.map((t) => t.requestId)).size).toBe(1);
  });

  it('a failed run says its request id, and trying again with it sends the same id and the same numbers', async () => {
    const first = recordingDb();
    const failedRun = await runCommand(registryWith(twoSteps), first.db, gm, twoSteps, { campaignId: 'reedmouth' });
    expect(failedRun).toMatchObject({ ok: false, requestId: expect.any(String) });
    const requestId = failedRun.ok ? '' : failedRun.requestId!;
    const again = recordingDb();
    await runCommand(registryWith(twoSteps), again.db, gm, twoSteps, { campaignId: 'reedmouth' }, { requestId });
    await settle();
    await settle();
    expect(again.tags.map((t) => [t.requestId, t.part])).toEqual(first.tags.map((t) => [t.requestId, t.part]));
    expect(again.tags.every((t) => t.requestId === requestId)).toBe(true);
  });
});

describe('the row a command wrote (FX3-15, #866)', () => {
  // Commands that declare the row they wrote, worked out from their input and their answer.
  const markRope = defineCommand({
    name: 'test.markRope',
    target: () => ({}),
    allowed: () => true,
    run: async (_db, _user, input: { lineId: string; fail?: boolean }) => (input.fail ? failed<string>('The rope is gone.') : ok(`marked ${input.lineId}`)),
    wrote: (input) => ({ table: 'inventory_lines', id: input.lineId }),
  });
  const countReset = defineCommand({
    name: 'test.countReset',
    target: () => ({}),
    allowed: () => true,
    run: async () => ok({ count: 0, row: null as string | null }),
    wrote: (_input: object, answer) => (answer.row === null ? null : { table: 'shop_stock', id: answer.row }),
  });

  // Purpose: an Undo can take back exactly what the command changed, because the command's answer names that row and the
  // request that changed it (std-49: an older toast's Undo takes back its own change, not the row's newest).
  it('a command that declares its row answers it with its result', async () => {
    const result = await runCommand(registryWith(markRope), untouchable, player, markRope, { lineId: 'line-rope' });
    expect(result).toEqual({ ok: true, value: 'marked line-rope', target: { table: 'inventory_lines', id: 'line-rope', request: expect.stringMatching(/./) as string } });
  });

  // Purpose: a command that changed no row says so plainly (null), never with an empty id.
  it('a command that changed no row answers null', async () => {
    const result = await runCommand(registryWith(countReset), untouchable, player, countReset, {});
    expect(result).toEqual({ ok: true, value: { count: 0, row: null }, target: null });
  });

  // Purpose: a refused or failed command names no row, so no toast offers an Undo of it.
  it('a failed command answers no row', async () => {
    const result = await runCommand(registryWith(markRope), untouchable, player, markRope, { lineId: 'line-rope', fail: true });
    expect(result.ok).toBe(false);
    expect('target' in result).toBe(false);
  });

  // Purpose: a command that declares nothing answers as before, with no `target` at all.
  it('a command that declares no row answers as before', async () => {
    const registry = registryWith(markRope, countReset, harmless);
    expect(await runCommand(registry, untouchable, player, harmless, {})).toStrictEqual({ ok: true, value: 'done' });
  });
});
