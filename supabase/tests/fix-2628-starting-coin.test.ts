// #2628: the starting coin (supabase/migrations/20270102001530_fix_2628_starting_coin.sql). What it pays, to whom, once, and
// what the Undo of the approval does stands in src/testing/scenarios/startingCoin.scenario.ts, run here by scenarios.test.ts.
// A test database only (never the main project); invented names.
//
// Purposes, each a test below (what only the real database can show):
//   The payment's own line can't be undone alone, by the GM or by its player: only the approval's Undo takes the coin back.
//   The Undo of the approval, undone, approves again and pays again: never two payments that stand.
//   Two approvals of one character sent at the same moment pay once.
//   A player's own request can't name the line: a purse line called character.startingCoin comes from the database alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { reviewCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const PAID = 'character.startingCoin';
let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const run = async <I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) =>
  runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);

/** Player A's character, waiting, with 12 herons left by creation. */
const waiting = async (name: string): Promise<string> =>
  must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'pending',
        creation: { startingMoney: 15, moneyCoin: { key: 'heron', valueInBase: 10 }, spentBase: 30 },
      })
      .select('id')
      .single(),
  ).id as string;
const approve = async (id: string) =>
  run(world.gm, reviewCharacter, { character: toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', id).single())), decision: 'approved' as const });
const purseOf = async (id: string) => must(await world.admin.from('purses').select('id, coins').eq('actor_id', id).single());
const approvalOf = async (id: string) => must(await world.admin.from('actors').select('approval').eq('id', id).single()).approval;
/** The log lines on one row, newest first. */
const linesOn = async (target: string) => must(await world.admin.from('events').select('id, type, actor_user_id, reverts_event_id').eq('target_id', target).order('seq', { ascending: false }));
const undo = async (person: Person, line: { id: string; actor_user_id: string | null }) =>
  run(person, undoChange, { campaignId: world.campaignId, eventId: line.id, authorUserId: line.actor_user_id });
/** The payments that no Undo took back. */
const standing = async (purse: string) => {
  const lines = await linesOn(purse);
  return lines.filter((l) => l.type === PAID && !lines.some((r) => r.reverts_event_id === l.id));
};

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the starting coin at an approval (#2628)', () => {
  it("the payment's own line can't be undone alone, by the GM or by its player", async () => {
    const id = await waiting('Tamsin Reedwalker');
    expect((await approve(id)).ok).toBe(true);
    const purse = await purseOf(id);
    expect(purse.coins).toEqual({ heron: 12 });
    const [line] = await standing(purse.id as string);
    for (const person of [world.gm, world.playerA]) expect((await undo(person, line as never)).ok).toBe(false);
    expect((await purseOf(id)).coins).toEqual({ heron: 12 });
    expect(await approvalOf(id)).toBe('approved');
  });

  it('the Undo of the approval, undone, approves and pays again, and one payment stands', async () => {
    const id = await waiting('Moss of the Weir');
    await approve(id);
    const purse = (await purseOf(id)).id as string;
    const approval = (await linesOn(id)).find((l) => l.type === 'character.review')!;
    expect((await undo(world.gm, approval as never)).ok).toBe(true);
    expect((await purseOf(id)).coins).toEqual({});
    expect(await standing(purse)).toHaveLength(0);

    const back = (await linesOn(id)).find((l) => l.reverts_event_id === approval.id)!;
    expect((await undo(world.gm, back as never)).ok).toBe(true);
    expect(await approvalOf(id)).toBe('approved');
    expect((await purseOf(id)).coins).toEqual({ heron: 12 });
    expect(await standing(purse)).toHaveLength(1);
  });

  it('two approvals sent at the same moment pay once', async () => {
    const id = await waiting('Wren of the Lantern Wardens');
    await Promise.all([approve(id), approve(id), approve(id)]);
    expect(await approvalOf(id)).toBe('approved');
    const purse = await purseOf(id);
    expect(purse.coins).toEqual({ heron: 12 });
    expect(await standing(purse.id as string)).toHaveLength(1);
  });

  it("a player's own coin can't be filed as the starting coin", async () => {
    const id = await waiting('Eel of the Sluice');
    await approve(id);
    const purse = (await purseOf(id)).id as string;
    const tag = btoa(JSON.stringify({ type: PAID, level: 'simple', requestId: crypto.randomUUID(), part: 1 }));
    const added = await world.playerA.db.rpc('purse_add', { campaign: world.campaignId, actor: id, location: null as never, coins: { heron: 5 } }).setHeader('x-grimoire-command', tag);
    expect(added.error).toBeNull();
    expect((await linesOn(purse)).map((l) => l.type)).toEqual(['purse.add', PAID]);
  });
});
