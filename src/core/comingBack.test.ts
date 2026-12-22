// @vitest-environment jsdom
// One return to the app counts once (#1602), on a set clock. The stand-in's channels are numbered in the order they
// are opened: `open` holds those not yet closed, `join(n)` says channel n is in.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HAND_OVER, listenAcrossReturns, REJOIN_SPREAD, RETURN_WINDOW } from './comingBack.ts';

let reads = 0;
let opened: (() => void)[] = [];
let open = new Set<number>();
let stop: () => void = () => undefined;
const join = (n: number) => opened[n - 1]!();
const visible = () => document.dispatchEvent(new Event('visibilitychange'));
const focus = () => window.dispatchEvent(new Event('focus'));
const online = () => window.dispatchEvent(new Event('online'));
const offline = () => window.dispatchEvent(new Event('offline'));

beforeEach(() => {
  vi.useFakeTimers();
  reads = 0;
  opened = [];
  open = new Set();
  stop = listenAcrossReturns(
    (joined) => {
      const n = opened.push(joined);
      open.add(n);
      return () => open.delete(n);
    },
    () => (reads += 1),
  );
  join(1);
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a return to the app', () => {
  // Purpose: the three events of one return make one read, at once (pa-2), and one rejoin.
  it('reads at once and rejoins once for three events in a row', () => {
    visible();
    expect(reads).toBe(1);
    expect(opened).toHaveLength(1);
    focus();
    vi.advanceTimersByTime(RETURN_WINDOW - 1);
    online();
    vi.advanceTimersByTime(60_000);
    expect(reads).toBe(1);
    expect(opened).toHaveLength(2);
  });

  // Purpose: the window belongs to one return only: a return a minute later reads and rejoins again (A12).
  it('reads and rejoins again for a return a minute later', () => {
    visible();
    vi.advanceTimersByTime(60_000);
    join(2);
    visible();
    vi.advanceTimersByTime(REJOIN_SPREAD);
    join(3);
    vi.advanceTimersByTime(HAND_OVER);
    expect(reads).toBe(2);
    expect([...open]).toEqual([3]);
  });

  // Purpose: devices that come back together do not all join at the same instant: the wait follows the random number.
  it('waits a random part of the spread before it rejoins', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    visible();
    vi.advanceTimersByTime(REJOIN_SPREAD / 2 - 1);
    expect(opened).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(opened).toHaveLength(2);
  });

  // Purpose: a connection that never slept goes on hearing (review of PR 1622, Important 1): the old channel stays open
  // through the wait, the join and the hand-over, for the new one can say it is in before the server sends it changes.
  it('keeps the old channel open until a little after the new one is in', () => {
    visible();
    vi.advanceTimersByTime(60_000);
    expect([...open]).toEqual([1, 2]);
    join(2);
    vi.advanceTimersByTime(HAND_OVER - 1);
    expect([...open]).toEqual([1, 2]);
    vi.advanceTimersByTime(1);
    expect([...open]).toEqual([2]);
    // The client can say it is in again after a reconnect of its own: nothing closes.
    join(2);
    join(1);
    vi.advanceTimersByTime(HAND_OVER);
    expect([...open]).toEqual([2]);
  });

  // Purpose: a second return during the hand-over cuts no channel's time short: each old one closes HAND_OVER after its
  // own successor is in (delta review 2 of PR 1622).
  it('gives each old channel its own time when a return comes during a hand-over', () => {
    visible();
    vi.advanceTimersByTime(1000);
    join(2);
    vi.advanceTimersByTime(1000);
    visible();
    vi.advanceTimersByTime(1000);
    join(3);
    // Channel 2 has been in for 2 s, channel 3 for none.
    vi.advanceTimersByTime(HAND_OVER - 2001);
    expect([...open]).toEqual([1, 2, 3]);
    vi.advanceTimersByTime(1);
    expect([...open]).toEqual([2, 3]);
    vi.advanceTimersByTime(2000);
    expect([...open]).toEqual([3]);
  });

  // Purpose: returns whose channels never get in do not pile up: the one still joining gives way to the next.
  it('keeps one channel joining at most', () => {
    visible();
    vi.advanceTimersByTime(60_000);
    visible();
    vi.advanceTimersByTime(60_000);
    expect([...open]).toEqual([1, 3]);
    // A late word from the one that gave way changes nothing.
    join(2);
    vi.advanceTimersByTime(HAND_OVER);
    expect([...open]).toEqual([1, 3]);
    join(3);
    vi.advanceTimersByTime(HAND_OVER);
    expect([...open]).toEqual([3]);
  });

  // Purpose: a read sent while offline fails, so the network's own return inside the window is never taken for the same one.
  it('counts the network coming back as a new return when the first event came while offline', () => {
    const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    focus();
    vi.advanceTimersByTime(50);
    network.mockReturnValue(true);
    online();
    visible();
    expect(reads).toBe(2);
  });

  // Purpose: the same when the network drops and returns just after the first event (review of PR 1622, Important 2).
  it('counts the network coming back as a new return when it was lost inside the window', () => {
    visible();
    vi.advanceTimersByTime(100);
    offline();
    vi.advanceTimersByTime(100);
    online();
    expect(reads).toBe(2);
  });

  // Purpose: a tablet that slept with the rejoin still waiting reads at once when it wakes, and rejoins once, not twice.
  it('starts the wait again when a new return comes before the rejoin', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    visible();
    // Asleep: the clock moves on, and no timer runs.
    vi.setSystemTime(Date.now() + 3_600_000);
    visible();
    expect(reads).toBe(2);
    vi.advanceTimersByTime(60_000);
    expect(opened).toHaveLength(2);
  });

  // Purpose: going away (the page hidden) is not a return.
  it('does nothing while the page is hidden', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    visible();
    online();
    vi.advanceTimersByTime(60_000);
    expect(reads).toBe(0);
    expect(opened).toHaveLength(1);
  });

  // Purpose: a screen that closes just after a return leaves no channel behind, whether the rejoin waits, is joining or
  // is handing over.
  it.each([
    ['the rejoin waits', 0, false],
    ['the new channel joins', 1000, false],
    ['the old channel hands over', 1000, true],
  ])('closes every channel when it is stopped while %s, and hears nothing more', (_when, after, isIn) => {
    visible();
    vi.advanceTimersByTime(after);
    if (isIn) join(2);
    stop();
    expect(open.size).toBe(0);
    vi.advanceTimersByTime(60_000);
    focus();
    vi.advanceTimersByTime(60_000);
    expect(open.size).toBe(0);
    expect(reads).toBe(1);
  });
});
