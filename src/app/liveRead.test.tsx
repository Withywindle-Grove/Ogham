// @vitest-environment jsdom
// A small read kept live, with this device's taps shown at once (scene-build SB19; #1687), with a clock the test moves.
// What it checks, in plain words:
//   1. it reads when the part opens and at each new version, and an older answer never takes a newer one's place;
//   2. no answer: it says so, keeps what it had and tries again, later each time;
//   3. a tap shows at once; two go one after another; an answer read before them does not undo them;
//   4. a refused tap goes back to what stood, with the words;
//   5. another campaign starts over.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandResult } from '../core/commands.ts';
import { useLiveRead } from './liveRead.ts';

type Ask = (answer: string | null) => void;
let asked: Ask[];
const reads = () => new Promise<string | null>((resolve) => asked.push(resolve));

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const answers = async (nth: number, value: string | null) => {
  asked[nth]!(value);
  await pass(0);
};
const hold = (answer: string) => answer;
const open = (load = reads) => renderHook((props: { load: typeof reads; version: number; active: boolean }) => useLiveRead({ hold, ...props }), { initialProps: { load, version: 0, active: true } });
const good: CommandResult<undefined> = { ok: true, value: undefined };

describe('reading (1, 2, 5)', () => {
  it('reads on opening and at a new version, and keeps the newest', async () => {
    const { result, rerender } = open();
    expect(result.current).toMatchObject({ value: null, failed: false });
    rerender({ load: reads, version: 1, active: true });
    expect(asked).toHaveLength(2);
    await answers(1, 'new');
    await answers(0, 'old');
    expect(result.current.value).toBe('new');
  });

  it('reads nothing while the part does not show', async () => {
    const { rerender } = open();
    await answers(0, 'one');
    rerender({ load: reads, version: 0, active: false });
    rerender({ load: reads, version: 1, active: false });
    expect(asked).toHaveLength(1);
    rerender({ load: reads, version: 1, active: true });
    expect(asked).toHaveLength(2);
  });

  it('with no answer it says so, keeps what it had, and tries after 2 and then 4 seconds', async () => {
    const { result, rerender } = open();
    await answers(0, 'one');
    rerender({ load: reads, version: 1, active: true });
    await answers(1, null);
    expect(result.current).toMatchObject({ value: 'one', failed: true });
    await pass(1_900);
    expect(asked).toHaveLength(2);
    await pass(200);
    expect(asked).toHaveLength(3);
    await answers(2, null);
    await pass(3_900);
    expect(asked).toHaveLength(3);
    await pass(200);
    await answers(3, 'two');
    expect(result.current).toMatchObject({ value: 'two', failed: false });
    await pass(120_000);
    expect(asked).toHaveLength(4);
  });

  it('another campaign starts over', async () => {
    const { result, rerender } = open();
    await answers(0, 'one');
    const other = () => reads();
    rerender({ load: other, version: 0, active: true });
    expect(result.current.value).toBeNull();
    await answers(1, 'theirs');
    expect(result.current.value).toBe('theirs');
  });
});

describe('taps (3, 4)', () => {
  it('shows a tap at once, sends one after another, and reads once both are answered', async () => {
    const { result } = open();
    await answers(0, 'one');
    const sent: string[] = [];
    const waiting: ((answer: CommandResult<undefined>) => void)[] = [];
    const tap = (to: string) =>
      act(async () => {
        void result.current.tap(() => to, () => new Promise((resolve) => {
          sent.push(to);
          waiting.push(resolve);
        }));
        await Promise.resolve();
      });
    await tap('two');
    await tap('three');
    await pass(0);
    expect(result.current.value).toBe('three');
    expect(sent).toEqual(['two']);
    // A read asked for before the taps are answered is of no use.
    act(() => result.current.read());
    await answers(1, 'one');
    expect(result.current.value).toBe('three');
    waiting[0]!(good);
    await pass(0);
    expect(sent).toEqual(['two', 'three']);
    expect(asked).toHaveLength(2);
    waiting[1]!(good);
    await pass(0);
    expect(asked).toHaveLength(3);
    await answers(2, 'three');
    expect(result.current.value).toBe('three');
  });

  it('a refused tap goes back, with its words', async () => {
    const { result } = open();
    await answers(0, 'one');
    let refused: string | null = null;
    await act(async () => {
      refused = await result.current.tap(() => 'two', () => Promise.resolve({ ok: false, message: 'No timer is running.' } as CommandResult<undefined>));
    });
    expect(refused).toBe('No timer is running.');
    expect(result.current.value).toBe('one');
    expect(asked).toHaveLength(2);
  });

  // Purpose (review of #1687): a pause that landed stays shown when the go on after it fails, with no read to put it right.
  it('a refused tap goes back to what the tap before it made', async () => {
    const { result } = open();
    await answers(0, 'one');
    await act(async () => {
      const first = result.current.tap(() => 'two', () => Promise.resolve(good));
      const second = result.current.tap(() => 'three', () => Promise.resolve({ ok: false, message: 'No answer.' } as CommandResult<undefined>));
      await Promise.all([first, second]);
    });
    expect(result.current.value).toBe('two');
  });
});
