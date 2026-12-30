// What a character chose for the next rest, kept and saved in one place (#1991; choiceSaves.ts). Every name is invented.
// Purposes:
//   A save goes only once the one before it has answered, and every screen shows what the newest one chose.
//   At most one waits: a newer save holds its picks and takes its place. A dead line is told of at every limit, though
//   the player taps on.
//   Today's spells change only by a save the command says went to them, never by one that a rest came before.
//   A save that never answers stops holding the next after the app's limit; its request is cancelled first, so the older
//   list can't land last, and the player is told in the app's own words.
//   A save still waiting at sign-out is never sent, and nothing of it is shown to who signs in next.
//   A choice saved here stands until a row that was asked for after it was answered says otherwise, however long that takes.
//   A refused save goes back to the last choice known to be saved, and Undo puts back what was saved before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCampaignStores } from '../core/campaignStore.ts';
import { NO_ANSWER, TAP_LIMIT } from '../core/commandQueue.ts';
import { createRegistry, defineCommand, failed, ok, runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { SavedChoice } from '../modules/characters/magicState.ts';
import { nextPlayEvent, READ_SENT } from '../modules/characters/playRead.ts';
import { readPlay, type CharacterPlay } from '../modules/characters/playState.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { playNow, saveChoice, type Choice, type ChoiceOf } from './choiceSaves.ts';

const spark = [{ spell: 'spark-of-the-fen', level: 0 }];
const both = [...spark, { spell: 'reed-whistle', level: 0 }];
const all = [...both, { spell: 'mire-lamp', level: 0 }];
/** A play row that holds this choice, asked for now. */
const row = (chosen: Choice): CharacterPlay => ({ ...readPlay({ prepared: [], chosen, rested_once: true }), [READ_SENT]: nextPlayEvent() });
/** The row of a character who has not rested yet: its choice is today's spells. */
const firstRow = (prepared: typeof both): CharacterPlay => ({ ...readPlay({ prepared, chosen: null, rested_once: false }), [READ_SENT]: nextPlayEvent() });

let of: ChoiceOf;
beforeEach(() => {
  vi.useFakeTimers();
  of = { db: createFakeDb().db as unknown as Db, userId: 'sam', campaignId: 'the-ash-barrows', characterId: 'wren' };
});
afterEach(() => {
  vi.useRealTimers();
});

const settle = () => vi.advanceTimersByTimeAsync(0);
/** The command's answer: the list, and whether it went to today's spells. */
const kept = (chosen: Choice, atOnce = false): CommandResult<SavedChoice> => ok({ chosen, atOnce });
/** A save that answers when told to; `signal` is the one it was sent with, null while it isn't sent. */
function held() {
  let answer: (result: CommandResult<SavedChoice>) => void = () => undefined;
  const said = new Promise<CommandResult<SavedChoice>>((done) => (answer = done));
  const save = { signal: null as AbortSignal | null, answer, send: (signal: AbortSignal) => ((save.signal = signal), said) };
  return save;
}
const lands = (chosen: Choice, atOnce = false) => () => Promise.resolve(kept(chosen, atOnce));
const refused = () => Promise.resolve(failed<SavedChoice>('Failed to fetch'));

describe('the saves of a choice, one at a time', () => {
  it('the second waits for the first, and what is shown is the newest', async () => {
    const [first, second, on] = [held(), held(), row(null)];
    void saveChoice(of, on, spark, first.send);
    const done = saveChoice(of, on, both, second.send);
    await vi.advanceTimersByTimeAsync(100);
    expect(first.signal).not.toBeNull();
    expect(second.signal).toBeNull();
    expect(playNow(of, on).chosen).toEqual(both);
    expect(playNow(of, on, false).chosen).toBeNull();
    first.answer(kept(spark));
    await settle();
    expect(second.signal).not.toBeNull();
    expect(playNow(of, on).chosen).toEqual(both);
    expect(playNow(of, on, false).chosen).toEqual(spark);
    second.answer(kept(both));
    expect(await done).toMatchObject({ result: { ok: true }, quiet: false });
  });

  it('a newer one takes the place of the one that waits, which is never sent and says nothing', async () => {
    const [first, second, third, on] = [held(), held(), held(), row(null)];
    const ends = [saveChoice(of, on, spark, first.send), saveChoice(of, on, both, second.send), saveChoice(of, on, all, third.send)];
    first.answer(kept(spark));
    await settle();
    expect(second.signal).toBeNull();
    expect(third.signal).not.toBeNull();
    third.answer(kept(all));
    expect((await Promise.all(ends)).map(({ result, quiet }) => [result.ok, quiet])).toEqual([[true, false], [true, true], [true, false]]);
    expect(playNow(of, on).chosen).toEqual(all);
  });

  it('one that never answers is cancelled at the limit, and only then the next goes', async () => {
    const [first, second, on] = [held(), held(), row(null)];
    void saveChoice(of, on, spark, first.send);
    let cancelledFirst = false;
    void saveChoice(of, on, both, (signal) => {
      cancelledFirst = first.signal!.aborted;
      return second.send(signal);
    });
    await vi.advanceTimersByTimeAsync(TAP_LIMIT - 1);
    expect(first.signal!.aborted).toBe(false);
    expect(second.signal).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(second.signal).not.toBeNull();
    expect(cancelledFirst).toBe(true);
  });

  /** Taps on a line that never answers, one every `gap`; what is said of them, and when. */
  function deadLine(on: CharacterPlay, taps: number, gap: number) {
    const said: { after: number; message: string }[] = [];
    const from = Date.now();
    for (let n = 0; n < taps; n += 1)
      setTimeout(() => void saveChoice(of, on, n % 2 ? both : spark, held().send).then(({ result, quiet }) => !result.ok && !quiet && said.push({ after: Date.now() - from, message: result.message })), n * gap);
    return said;
  }

  it('four quick taps on a dead line: told after one limit, and all is given up after two', async () => {
    const on = row(null);
    const said = deadLine(on, 4, 0);
    await vi.advanceTimersByTimeAsync(2 * TAP_LIMIT);
    expect(said).toEqual([TAP_LIMIT, 2 * TAP_LIMIT].map((after) => ({ after, message: NO_ANSWER })));
    expect(playNow(of, on).chosen).toBeNull();
    await vi.advanceTimersByTimeAsync(5 * TAP_LIMIT);
    expect(said).toHaveLength(2);
  });

  it('steady taps on a dead line are told of at every limit, though one always waits', async () => {
    const said = deadLine(row(null), 12, TAP_LIMIT / 2);
    await vi.advanceTimersByTimeAsync(3 * TAP_LIMIT);
    expect(said.map(({ after }) => after)).toEqual([TAP_LIMIT, 2 * TAP_LIMIT, 3 * TAP_LIMIT]);
  });

  it('one that is refused says nothing when a newer one waits, which holds its picks and goes at once', async () => {
    const on = row(null);
    const [first, next] = [saveChoice(of, on, spark, refused), saveChoice(of, on, both, lands(both))];
    expect(await first).toMatchObject({ result: { ok: false }, quiet: true });
    expect(await next).toMatchObject({ result: { ok: true }, quiet: false });
  });

  it('one whose command throws is a save that failed: the next still goes', async () => {
    const on = row(null);
    const broken = saveChoice(of, on, spark, () => Promise.reject(new Error('No rows')));
    const next = saveChoice(of, on, both, lands(both));
    expect(await broken).toMatchObject({ result: { ok: false, message: NO_ANSWER } });
    expect((await next).result.ok).toBe(true);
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
        return kept(null);
      },
    });
    const registry = createRegistry();
    registry.register(command);
    const user: CurrentUser = { id: 'sam', roles: { [of.campaignId]: 'player' } };
    let mine: AbortSignal | null = null;
    await saveChoice(of, row(null), spark, (signal) => ((mine = signal), runCommand(registry, db, user, command, {}, { signal })));
    expect(asked).toEqual([mine]);
  });

  it('one still waiting at sign-out is never sent, nothing is said, and the next person sees nothing of it', async () => {
    const [first, second, on] = [held(), held(), row(null)];
    const ends = [saveChoice(of, on, spark, first.send), saveChoice(of, on, both, second.send)];
    clearCampaignStores(of.db, null);
    expect(playNow(of, on)).toBe(on);
    first.answer(kept(spark));
    expect((await Promise.all(ends)).map((end) => end.quiet)).toEqual([true, true]);
    expect(second.signal).toBeNull();
    expect(playNow(of, on)).toBe(on);
  });
});

describe('the choice as it stands after a save', () => {
  it('a row asked for before the save was answered changes nothing, however late it comes; one asked for after does', async () => {
    const on = row(null);
    const first = held();
    const done = saveChoice(of, on, both, first.send);
    const asked = row(spark);
    first.answer(kept(both));
    await done;
    await vi.advanceTimersByTimeAsync(10 * TAP_LIMIT);
    expect(playNow(of, on).chosen).toEqual(both);
    expect(playNow(of, asked).chosen).toEqual(both);
    // Another device chose since.
    const newer = row(spark);
    expect(playNow(of, newer)).toBe(newer);
    // The row from the device's copy, which carries no number, is an old one.
    expect(playNow(of, readPlay({ prepared: [], chosen: null, rested_once: true })).chosen).toEqual(both);
  });

  it('a refused save goes back to the row', async () => {
    const on = row(spark);
    expect(await saveChoice(of, on, both, refused)).toMatchObject({ result: { ok: false }, quiet: false });
    expect(playNow(of, on)).toBe(on);
  });

  it('of two quick picks the first is saved and the second refused: the first stands, though no row was read since', async () => {
    const on = row(null);
    const ends = [saveChoice(of, on, spark, lands(spark)), saveChoice(of, on, both, refused)];
    await Promise.all(ends);
    expect(playNow(of, on).chosen).toEqual(spark);
  });

  it('before the first rest the choice is today’s spells, and an empty one is a choice too', async () => {
    const on = firstRow(both);
    const first = held();
    const done = saveChoice(of, on, [], first.send);
    expect(playNow(of, on)).toMatchObject({ prepared: [], chosen: null });
    first.answer(kept([], true));
    await done;
    expect(playNow(of, on)).toMatchObject({ prepared: [], chosen: null });
  });

  it('a night’s rest read while a save is out: today’s spells stay the rest’s when it answers', async () => {
    const first = held();
    const done = saveChoice(of, row(null), both, first.send);
    const rested = { ...row(null), prepared: all };
    first.answer(kept(both));
    await done;
    expect(playNow(of, rested, false)).toMatchObject({ prepared: all, chosen: both });
  });

  it('the first rest lands while a save is out: the list is for the next rest, as the command says, not today’s', async () => {
    const on = firstRow(spark);
    const first = held();
    const done = saveChoice(of, on, both, first.send);
    first.answer(kept(both, false));
    await done;
    expect(playNow(of, on, false)).toMatchObject({ prepared: spark, chosen: both });
  });

  it('a first choice, then one for the next rest after a cast: both stand though the row is older', async () => {
    const on = firstRow(spark);
    await saveChoice(of, on, both, lands(both, true));
    await saveChoice(of, on, spark, lands(spark));
    expect(playNow(of, on, false)).toMatchObject({ prepared: both, chosen: spark });
  });

  it('is what the command saved, not what the screen held (Same as yesterday)', async () => {
    const on = row(null);
    await saveChoice(of, on, spark, lands(both));
    expect(playNow(of, on).chosen).toEqual(both);
  });
});

describe('what Undo puts back', () => {
  it('the choice saved before this one, though the row on screen is older than both', async () => {
    const on = row(null);
    expect((await saveChoice(of, on, spark, lands(spark))).before).toBeNull();
    expect((await saveChoice(of, on, both, lands(both))).before).toEqual(spark);
  });

  it('never one that was on its way and then refused', async () => {
    const on = row(spark);
    const [, second] = await Promise.all([saveChoice(of, on, both, refused), saveChoice(of, on, all, lands(all))]);
    expect(second.before).toEqual(spark);
  });

  it('before the first rest: today’s spells', async () => {
    expect((await saveChoice(of, firstRow(spark), both, lands(both, true))).before).toEqual(spark);
  });
});
