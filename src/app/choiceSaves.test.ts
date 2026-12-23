// The saves of a character's choice, one at a time (#1991; choiceSaves.ts). Every name is invented. Purposes:
//   A save goes only once the one before it has answered, and Prepare opens on what the newest one chose.
//   A save that never answers stops holding the next after the app's limit; its request is cancelled first, so the older
//   list can't land last, and the player is told in the app's own words.
//   A save still waiting at sign-out is never sent, and nothing of it is shown to who signs in next.
//   A choice saved is trusted over a row that doesn't show it only for as long as a read from before it can still land.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { NO_ANSWER, TAP_LIMIT } from '../core/commandQueue.ts';
import { createRegistry, defineCommand, failed, ok, runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { readPlay } from '../modules/characters/playState.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { choiceAtOpening, inTurn, type ChoiceOf } from './choiceSaves.ts';

const spark = [{ spell: 'spark-of-the-fen', level: 0 }];
const both = [...spark, { spell: 'reed-whistle', level: 0 }];
const row = (chosen: typeof both | null) => readPlay({ prepared: [], chosen, rested_once: true });

let of: ChoiceOf;
beforeEach(() => {
  vi.useFakeTimers();
  of = { db: createFakeDb().db as unknown as Db, userId: 'sam', campaignId: 'the-ash-barrows', characterId: 'wren' };
});
afterEach(() => {
  vi.useRealTimers();
});

/** A save that answers when told to; `signal` is the one it was sent with. */
function held() {
  let answer: (result: CommandResult<unknown>) => void = () => undefined;
  const said = new Promise<CommandResult<unknown>>((done) => (answer = done));
  const save = { signal: null as AbortSignal | null, answer, send: (signal: AbortSignal) => ((save.signal = signal), said) };
  return save;
}

describe('the saves of a choice, one at a time', () => {
  it('the second waits for the first, and Prepare opens on the newest', async () => {
    const [first, second] = [held(), held()];
    void inTurn(of, spark, first.send);
    const done = inTurn(of, both, second.send);
    await vi.advanceTimersByTimeAsync(100);
    expect(first.signal).not.toBeNull();
    expect(second.signal).toBeNull();
    expect(choiceAtOpening(of, row(null))).toMatchObject({ chosen: both, saved: null, sure: false });
    first.answer(ok(null));
    await vi.advanceTimersByTimeAsync(0);
    expect(second.signal).not.toBeNull();
    expect(choiceAtOpening(of, row(null))).toMatchObject({ chosen: both, saved: spark });
    second.answer(ok(null));
    expect((await done).ok).toBe(true);
  });

  it('one that never answers is cancelled at the limit, said, and only then the next goes', async () => {
    const [first, second] = [held(), held()];
    const lost = inTurn(of, spark, first.send);
    let cancelledFirst = false;
    void inTurn(of, both, (signal) => {
      cancelledFirst = first.signal!.aborted;
      return second.send(signal);
    });
    await vi.advanceTimersByTimeAsync(TAP_LIMIT - 1);
    expect(first.signal!.aborted).toBe(false);
    expect(second.signal).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(await lost).toMatchObject({ ok: false, message: NO_ANSWER });
    expect(second.signal).not.toBeNull();
    expect(cancelledFirst).toBe(true);
  });

  it("the limit's signal is on the command's own request", async () => {
    const asked: (AbortSignal | undefined)[] = [];
    const db = { from: () => ({ upsert: () => ({ abortSignal: (signal: AbortSignal) => (asked.push(signal), Promise.resolve({ data: [], error: null })) }) }) } as unknown as Db;
    const command = defineCommand({
      name: 'test.save',
      target: () => ({ campaignId: of.campaignId }),
      allowed: () => true,
      run: async (tagged) => {
        await tagged.from('character_play').upsert({} as never);
        return ok(null);
      },
    });
    const registry = createRegistry();
    registry.register(command);
    const user: CurrentUser = { id: 'sam', roles: { [of.campaignId]: 'player' } };
    let mine: AbortSignal | null = null;
    await inTurn(of, spark, (signal) => ((mine = signal), runCommand(registry, db, user, command, {}, { signal })));
    expect(asked).toEqual([mine]);
  });

  it('one still waiting at sign-out is never sent, and the next person sees nothing of it', async () => {
    const [first, second] = [held(), held()];
    void inTurn(of, spark, first.send);
    const waiting = inTurn(of, both, second.send);
    clearCampaignStores(of.db, null);
    expect(choiceAtOpening(of, row(null))).toMatchObject({ chosen: null, sure: true });
    first.answer(ok(null));
    expect((await waiting).ok).toBe(false);
    expect(second.signal).toBeNull();
  });
});

describe('what Prepare opens on after a save', () => {
  it('the choice saved while the row may be from before it, then the row', async () => {
    await inTurn(of, both, () => Promise.resolve(ok(null)));
    await vi.advanceTimersByTimeAsync(0);
    expect(choiceAtOpening(of, row(spark))).toMatchObject({ chosen: both, saved: both, sure: false, ended: null });
    // The row holds it: nothing to read again.
    expect(choiceAtOpening(of, row(both))).toMatchObject({ chosen: both, sure: true });
    // Long after, a row that differs is newer: another device chose.
    await vi.advanceTimersByTimeAsync(TAP_LIMIT);
    expect(choiceAtOpening(of, row(spark))).toMatchObject({ chosen: spark, saved: spark, sure: true });
  });

  it('a refused save counts for nothing', async () => {
    await inTurn(of, both, () => Promise.resolve(failed('Failed to fetch')));
    await vi.advanceTimersByTimeAsync(0);
    expect(choiceAtOpening(of, row(spark))).toMatchObject({ chosen: spark, sure: true });
  });
});
