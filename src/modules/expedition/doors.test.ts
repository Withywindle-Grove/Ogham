// A door (DT4, #950; spec dungeon-turn, "A door"; frame 82-8): its state and its four actions, the pure rules.
// Invented actions and doors only (hard rule 2). The tests, purpose first:
//   - A door with nothing recorded is as the pack has it: locked when the route has a lock, else stuck.
//   - A recorded state (open or spiked) wins; Move on's Yes on its lock (way_states open) reads as open (elb-6).
//   - Move on asks "Do they get through?" only while the door keeps them out: an open, spiked or broken door asks no more.
//   - The six states of the new Scene: which rule gives the state, which stand open, and what each may change to.
//   - The four Doors actions are read by their expected ids (listen, force, pick-lock, spike) in that order, named as
//     the pack names them with their chance; one the pack lacks keeps the app's name and no roll.
//   - Force it and Pick the lock are answered Opens / Stays shut; Listen asks nothing; Spike it open spikes the door.
//   - The words: the title by the state, the counter between two places, the chance line with its die.
import { describe, expect, it } from 'vitest';
import { doorActionsOf, doorChanges, type DoorIs, doorIs, doorLetsThrough, doorStandsOpen, doorStateOf, DOOR_WORDS } from './doors.ts';
import type { DoorState } from './dungeonTurn.ts';
import { readPlayerActions } from './playerActions.ts';

const rules = (actions: unknown[]) => readPlayerActions([{ exploration: { playerActions: actions } }]);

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

describe('the Doors actions', () => {
  it('reads the four by their expected ids, in order, named and with chances as the pack gives them', () => {
    const actions = doorActionsOf(
      rules([
        { id: 'spike', name: 'Wedge it', group: 'Doors' },
        { id: 'search', name: 'Search', group: 'Searching' },
        { id: 'force', name: 'Shoulder the door', group: 'Doors', chance: { die: 'd8', on: [1, 2] } },
        { id: 'listen', name: 'Ear to the wood', group: 'Doors', chance: { die: 'd6', on: [1] } },
        { id: 'pick-lock', name: 'Tease the wards', group: 'Doors', chance: [1, 2, 3] },
      ]),
    );
    expect(actions.map((a) => [a.id, a.name, a.answers])).toEqual([
      ['listen', 'Ear to the wood', 'none'],
      ['force', 'Shoulder the door', 'opens'],
      ['pick-lock', 'Tease the wards', 'opens'],
      ['spike', 'Wedge it', 'spikes'],
    ]);
    expect(actions[1]!.chance).toEqual({ die: 'd8', on: [1, 2] });
    expect(actions[3]!.chance).toBeNull();
  });

  it("keeps the app's name and no roll for an action the pack lacks", () => {
    expect(doorActionsOf(rules([])).map((a) => [a.name, a.chance])).toEqual([
      ['Listen', null],
      ['Force it', null],
      ['Pick the lock', null],
      ['Spike it open', null],
    ]);
  });
});

describe('the words', () => {
  it('titles the pop-up by the state', () => {
    expect(DOOR_WORDS.title('stuck')).toBe('A stuck door');
    expect(DOOR_WORDS.title('locked')).toBe('A locked door');
    expect(DOOR_WORDS.title('open')).toBe('An open door');
    expect(DOOR_WORDS.title('spiked')).toBe('A door spiked open');
    expect(DOOR_WORDS.title('blocked')).toBe('A blocked door');
    expect(DOOR_WORDS.title('broken')).toBe('A broken door');
  });

  it('names the door between two places, or by the far one alone', () => {
    expect(DOOR_WORDS.between('the landing', '3. Chapel')).toBe('Door between the landing and 3. Chapel');
    expect(DOOR_WORDS.between(null, '3. Chapel')).toBe('Door to 3. Chapel');
  });

  it('says the chance with its die, or no roll', () => {
    expect(DOOR_WORDS.chance('force', { die: 'd8', on: [1, 2] })).toBe('Opens on 1–2 on d8');
    expect(DOOR_WORDS.chance('listen', { die: 'd6', on: [1] })).toBe('Hears on 1 on d6');
    expect(DOOR_WORDS.chance('pick-lock', { die: null, on: [1, 2, 3] })).toBe('Opens on 1–3');
    expect(DOOR_WORDS.chance('force', null)).toBe('No roll');
  });

  it('asks who tries', () => {
    expect(DOOR_WORDS.who('Force it')).toBe('Force it: who?');
  });
});
