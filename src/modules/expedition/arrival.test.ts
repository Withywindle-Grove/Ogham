// A group has arrived at a place (docs/specs/scene-advance.md, SA4; #1638): the one step every move to a place calls.
// It holds when the arrival counts; the app hands in what is counted. Every place and person is invented. In plain words:
//   1. a move that made a place the group's runs the count once, with that place and that group;
//   2. a refused move, no move, and a move to no place count nothing;
//   3. the count is started at once and never waited for, and a count that fails never fails the move;
//   4. no other file calls the count, so a new way to move uses this step.
import { describe, expect, it, vi } from 'vitest';
import { createRegistry, failed, ok, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { groupArrived, type CountOnArrival } from './arrival.ts';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}']));

const by = { registry: createRegistry(), db: {} as Db, user: { id: 'priya', roles: { gull: 'gm' } } as CurrentUser, campaignId: 'gull', group: 2 };
const arrivedAt = (placeId: string | null) => ok({ id: 'visit-1', backShown: 0, placeId });

describe('a group has arrived at a place (#1638)', () => {
  // Purpose: a move that made a place the group's runs the count once, for that place and that group.
  it('runs the count once, with the place and the group', () => {
    const count = vi.fn<CountOnArrival>(async () => 0);
    groupArrived(by, arrivedAt('p-inn'), count);
    expect(count.mock.calls).toEqual([[by.registry, by.db, by.user, { campaignId: 'gull', placeId: 'p-inn', group: 2 }]]);
  });

  // Purpose: nothing is counted when the move was refused, when there was no move (a walk that stops in a corridor),
  // or when the move made no place the group's.
  it.each([
    ['a refused move', failed<{ placeId: string | null }>('That place is gone.')],
    ['no move', null],
    ['a move to no place', arrivedAt(null)],
  ])('counts nothing after %s', (_what, moved) => {
    const count = vi.fn<CountOnArrival>(async () => 0);
    groupArrived(by, moved, count);
    expect(count).not.toHaveBeenCalled();
  });

  // Purpose: the count has started when the step gives back, before the caller's own next step, and the step gives
  // back nothing to wait for while the count is still running.
  it('starts the count at once and does not wait for it', () => {
    const count = vi.fn<CountOnArrival>(() => new Promise(() => undefined));
    expect(groupArrived(by, arrivedAt('p-inn'), count)).toBeUndefined();
    expect(count).toHaveBeenCalledTimes(1);
  });

  // Purpose: a count that fails, at once or later, never fails the move. (A late failure nobody hears would fail this
  // test run as an unhandled rejection.)
  it('never throws, whether the count throws at once or fails later', async () => {
    expect(() =>
      groupArrived(by, arrivedAt('p-inn'), () => {
        throw new Error('The packs could not be read.');
      }),
    ).not.toThrow();
    groupArrived(by, arrivedAt('p-inn'), () => Promise.reject(new Error('The packs could not be read.')));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

describe('only the arrival step calls the count (#1638)', () => {
  // Purpose: a file that calls the treasure count itself would have to remember when an arrival counts. The app's
  // wrapper calls the module's count under another name, and tests may call it. Move on (SceneTime.tsx) is the one
  // caller left: #1640 moves it to the step and empties this list.
  it('finds no call outside the step but Move on, until #1640', () => {
    expect(sources.length).toBeGreaterThan(100);
    const calls = sources.filter((path) => /(?<!function )\bcountTreasureOnArrival\(/.test(fs.readFileSync(`.${path}`, 'utf8')));
    expect(calls).toEqual(['/src/app/SceneTime.tsx']);
  });
});
