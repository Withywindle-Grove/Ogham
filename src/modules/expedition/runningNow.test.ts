// Loop 9d, SE-2 (#1003; docs/specs/magic-tab-spell-effects.md, The readers: Running now; mt-3, 84-A1, 84-B1): the
// caster's running spells. Invented names only (Wenna Rook casts; Pell and Tamsin wear; Phantom lantern, Glimmer).
import { describe, expect, it } from 'vitest';
import { runningNow, runningTile } from './runningNow.ts';
import type { CharacterStatus } from './statusPlay.ts';

const TURN = 600;
const units = { round: 6, turn: TURN, hour: 6 * TURN };
const NOW = 10 * TURN;

const status = (over: Partial<CharacterStatus>): CharacterStatus => ({
  id: 's1', campaignId: 'c', actorId: 'pell', name: 'Frightened', conditionId: 'frightened', icon: null, stacks: 1, stacking: false,
  levels: null, level: null, source: 'condition', note: null, startedAt: NOW - TURN, endsAt: NOW + 2 * TURN, totalSeconds: 3 * TURN,
  unit: 'turn', secret: false, casterId: 'wenna', endedAt: null, version: 1, ...over,
});

const read = (input: Partial<Parameters<typeof runningNow>[0]>) =>
  runningNow({ casterId: 'wenna', statuses: [], effects: [], light: null, secrets: new Map(), now: NOW, units, viewer: 'player', ...input });

describe("the caster's running spells", () => {
  // Purpose: a status the caster put on someone else is listed with on whom and its time left.
  it('lists a status the caster put on another', () => {
    expect(read({ statuses: [status({})] })).toEqual([
      { kind: 'status', id: 's1', name: 'Frightened', onId: 'pell', secondsLeft: 2 * TURN, concentrating: false, words: '2 turns left' },
    ]);
  });

  // Purpose: another caster's statuses, an ended one, and one whose time is up are not the caster's running spells.
  it("leaves out another caster's, an ended one, and one whose time is up", () => {
    const rows = read({
      statuses: [status({ id: 'a', casterId: 'aldo' }), status({ id: 'b', endedAt: NOW - 1 }), status({ id: 'c', endsAt: NOW }), status({ id: 'd', casterId: null })],
    });
    expect(rows).toEqual([]);
  });

  // Purpose: a concentration effect named for the caster shows as concentrating, with its time left where it has one.
  it('lists a concentration as concentrating', () => {
    const rows = read({ effects: [{ id: 'e1', name: 'Phantom lantern', endsAt: NOW + 3 * TURN, caster: 'wenna', hidden: false }, { id: 'e2', name: 'Not hers', endsAt: null, caster: 'aldo', hidden: false }] });
    expect(rows).toEqual([{ kind: 'concentration', id: 'e1', name: 'Phantom lantern', onId: null, secondsLeft: 3 * TURN, concentrating: true, words: '3 turns left' }]);
  });

  // Purpose: a lit spell light is counted, and one burnt out is not.
  it('lists a lit spell light, not a burnt-out one', () => {
    expect(read({ light: { id: 'l1', name: 'Glimmer', litAt: NOW - TURN, seconds: 5 * TURN } })).toEqual([
      { kind: 'light', id: 'l1', name: 'Glimmer', onId: null, secondsLeft: 4 * TURN, concentrating: false, words: '4 turns left' },
    ]);
    expect(read({ light: { id: 'l1', name: 'Glimmer', litAt: NOW - 5 * TURN, seconds: 5 * TURN } })).toEqual([]);
    expect(read({ light: { id: 'l1', name: 'Glimmer', litAt: 0, seconds: null } })[0]?.words).toBe('Until put out');
  });

  // Purpose: the list is ordered by what ends first; spells with no end come last, in the order given.
  it('orders by what ends first', () => {
    const rows = read({
      statuses: [status({ id: 'long', endsAt: NOW + 5 * TURN }), status({ id: 'open', endsAt: null, totalSeconds: null })],
      effects: [{ id: 'conc', name: 'Phantom lantern', endsAt: null, caster: 'wenna', hidden: false }],
      light: { id: 'l1', name: 'Glimmer', litAt: NOW, seconds: TURN },
    });
    expect(rows.map((r) => r.id)).toEqual(['l1', 'long', 'open', 'conc']);
    expect(rows.find((r) => r.id === 'conc')?.words).toBe('Concentrating');
    expect(rows.find((r) => r.id === 'open')?.words).toBe('Until removed');
  });

  // Purpose: a secret timer stays the GM's: a player reads no time left (hard rule 5's spirit on the device).
  it("keeps a secret timer's time left from a player", () => {
    const secret = status({ secret: true, endsAt: null, totalSeconds: null });
    expect(read({ statuses: [secret] })[0]).toMatchObject({ secondsLeft: null, words: "Time left is the GM's" });
    const secrets = new Map([['s1', { id: 's1', endsAt: NOW + TURN, totalSeconds: 2 * TURN, unit: 'turn' }]]);
    expect(read({ statuses: [secret], secrets, viewer: 'gm' })[0]).toMatchObject({ secondsLeft: TURN, words: '1 turn left' });
  });
});

describe('the Running now tile', () => {
  // Purpose: the tile's value is the first one's name and its line the rest ("Concentrating. 3 turns left"); "Nothing
  // running" when none is, so the tile is never empty.
  it('shows the first running spell, or Nothing running', () => {
    const rows = read({ effects: [{ id: 'e1', name: 'Phantom lantern', endsAt: NOW + 3 * TURN, caster: 'wenna', hidden: false }] });
    expect(runningTile(rows)).toEqual({ value: 'Phantom lantern', line: 'Concentrating. 3 turns left' });
    expect(runningTile(read({ statuses: [status({})] }))).toEqual({ value: 'Frightened', line: '2 turns left' });
    expect(runningTile([])).toEqual({ value: 'Nothing running', line: null });
  });
});
