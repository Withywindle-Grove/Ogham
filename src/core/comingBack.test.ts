// @vitest-environment jsdom
// One return to the app counts once (#1602), on a set clock.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onReturn, REJOIN_SPREAD, RETURN_WINDOW } from './comingBack.ts';

let calls: string[] = [];
let stop: () => void = () => undefined;
const visible = () => document.dispatchEvent(new Event('visibilitychange'));
const focus = () => window.dispatchEvent(new Event('focus'));
const online = () => window.dispatchEvent(new Event('online'));

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  stop = onReturn(
    () => calls.push('read'),
    () => calls.push('rejoin'),
  );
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
    expect(calls).toEqual(['read']);
    focus();
    vi.advanceTimersByTime(RETURN_WINDOW - 1);
    online();
    vi.advanceTimersByTime(60_000);
    expect(calls).toEqual(['read', 'rejoin']);
  });

  // Purpose: the window belongs to one return only: a return a minute later reads and rejoins again (A12).
  it('reads and rejoins again for a return a minute later', () => {
    visible();
    vi.advanceTimersByTime(60_000);
    visible();
    vi.advanceTimersByTime(REJOIN_SPREAD);
    expect(calls).toEqual(['read', 'rejoin', 'read', 'rejoin']);
  });

  // Purpose: devices that come back together do not all join at the same instant: the wait follows the random number.
  it('waits a random part of the spread before it rejoins', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    visible();
    vi.advanceTimersByTime(REJOIN_SPREAD / 2 - 1);
    expect(calls).toEqual(['read']);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(['read', 'rejoin']);
  });

  // Purpose: a read sent while offline fails, so the network's own return inside the window is never taken for the same one.
  it('counts the network coming back as a new return when the first event came while offline', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    focus();
    vi.advanceTimersByTime(50);
    expect(calls).toEqual(['read', 'rejoin']);
    network.mockReturnValue(true);
    online();
    visible();
    vi.advanceTimersByTime(RETURN_WINDOW);
    expect(calls).toEqual(['read', 'rejoin', 'read', 'rejoin']);
  });

  // Purpose: a tablet that slept with the rejoin still waiting reads at once when it wakes, and rejoins once, not twice.
  it('starts the wait again when a new return comes before the rejoin', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    visible();
    // Asleep: the clock moves on, and no timer runs.
    vi.setSystemTime(Date.now() + 3_600_000);
    visible();
    expect(calls).toEqual(['read', 'read']);
    vi.advanceTimersByTime(60_000);
    expect(calls).toEqual(['read', 'read', 'rejoin']);
  });

  // Purpose: going away (the page hidden) is not a return.
  it('does nothing while the page is hidden', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    visible();
    online();
    vi.advanceTimersByTime(60_000);
    expect(calls).toEqual([]);
  });

  // Purpose: a screen that closes just after a return leaves no connection behind.
  it('drops a waiting rejoin when it is stopped, and hears nothing more', () => {
    visible();
    stop();
    focus();
    vi.advanceTimersByTime(60_000);
    expect(calls).toEqual(['read']);
  });
});
