// A door's state and what the GM may do to it (SB21; #1791, #1793), the pure rules. The tests, purpose first:
//   - A door with nothing recorded is as the pack has it: locked when the route has a lock, else stuck.
//   - A recorded state (open or spiked) wins; Move on's Yes on its lock (way_states open) reads as open (elb-6).
//   - Move on asks "Do they get through?" only while the door keeps them out: an open, spiked or broken door asks no more.
//   - The six states of the new Scene: which rule gives the state, which stand open, and what each may change to.
import { describe, expect, it } from 'vitest';
import { doorChanges, type DoorIs, doorIs, doorLetsThrough, doorStandsOpen, doorStateOf } from './doors.ts';
import type { DoorState } from './dungeonTurn.ts';

describe('a door state', () => {
  it('starts as the pack has it: locked with a lock, else stuck', () => {
    expect(doorStateOf({ locked: { keyItemId: null, note: '' } }, null, false)).toBe('locked');
    expect(doorStateOf({}, null, false)).toBe('stuck');
  });

  it('keeps what the GM recorded, and reads Move on letting the party through as open', () => {
    expect(doorStateOf({ locked: { keyItemId: null, note: '' } }, 'spiked', false)).toBe('spiked');
    expect(doorStateOf({}, 'open', false)).toBe('open');
    expect(doorStateOf({ locked: { keyItemId: 'brass-key', note: '' } }, null, true)).toBe('open');
    expect(doorStateOf({ locked: { keyItemId: 'brass-key', note: '' } }, 'spiked', true)).toBe('spiked');
  });

  it('lets the party through only when open, spiked or broken', () => {
    expect(doorLetsThrough('open')).toBe(true);
    expect(doorLetsThrough('spiked')).toBe(true);
    expect(doorLetsThrough('broken')).toBe(true);
    expect(doorLetsThrough('locked')).toBe(false);
    expect(doorLetsThrough('stuck')).toBe(false);
    expect(doorLetsThrough('blocked')).toBe(false);
  });
});

describe('the six states (SB21; #1791)', () => {
  const lock = { locked: { keyItemId: 'brass-key', note: '' } };

  it('is what is recorded, then open where Move on let the party through, then the lock, then stuck, else open', () => {
    // Purpose: each rule stands before the next one, shown on a door where the two give different answers.
    expect(doorIs({ ...lock, stuck: true }, 'blocked', true)).toBe('blocked');
    expect(doorIs({ ...lock, stuck: true }, null, true)).toBe('open');
    expect(doorIs({ ...lock, stuck: true }, null, false)).toBe('locked');
    expect(doorIs({ stuck: true }, null, false)).toBe('stuck');
    expect(doorIs({}, null, false)).toBe('open');
    expect(doorIs(null, null, false)).toBe('open');
  });

  it('reads an old spiked door as open', () => {
    // Purpose: a door spiked open before the six states keeps letting the party through.
    expect(doorIs(lock, 'spiked', false)).toBe('open');
  });

  it('stands open when open or broken, and shut when stuck, locked or blocked', () => {
    // Purpose: the marker and the light pass, and players see open, for these two only.
    expect((['open', 'broken', 'stuck', 'locked', 'blocked'] as const).map(doorStandsOpen)).toEqual([true, true, false, false, false]);
  });

  it('offers the changes of its state, Lock only on a door with a lock', () => {
    // Purpose: SB21's table, whole: the state each change gives, in its order.
    const to = (state: DoorIs, hasLock = true) => doorChanges(state, { hasLock, under: null }).map((c) => `${c.id}:${c.to}`);
    expect(to('open')).toEqual(['lock:locked', 'stick:stuck', 'block:blocked']);
    expect(to('open', false)).toEqual(['stick:stuck', 'block:blocked']);
    expect(to('stuck')).toEqual(['force:broken', 'block:blocked']);
    expect(to('locked')).toEqual(['unlock:open', 'break:broken', 'block:blocked']);
    expect(to('broken')).toEqual(['block:blocked']);
  });

  it('gives back the state under a block', () => {
    // Purpose: a locked door that was blocked is locked again; an old spiked one is open, and so is one with none kept.
    const back = (under: DoorState | null) => doorChanges('blocked', { hasLock: true, under });
    expect(back('locked')).toEqual([{ id: 'unblock', to: 'locked' }]);
    expect(back('spiked')).toEqual([{ id: 'unblock', to: 'open' }]);
    expect(back(null)).toEqual([{ id: 'unblock', to: 'open' }]);
  });
});
