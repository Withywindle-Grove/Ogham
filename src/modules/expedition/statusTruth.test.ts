// The GM's side of a status from a secret condition (KG-5, #971; rulings P-4 to P-6): the truth laid over the row on
// the GM's device, so each family of readers names it by its truth; the rows of "What players see"; the toasts; + Status's
// line. Invented condition: "Fen lure", which players see as "Restless".
import { describe, expect, it } from 'vitest';
import { ringView } from '../../app/statusRings.ts';
import { engineStatuses, readCondition, shownName, statusEffect, statusEffects, toCharacterStatus, type CharacterStatus, type Condition, type StatusTruth } from './statusPlay.ts';
import { partToastWords, playersSeeWords, secretPartRows, withTruth, withTruths } from './statusTruth.ts';

const TURN = 600;
const UNITS = { round: 6, turn: TURN, hour: 3600, day: 86400 } as never;

/** Wren's status as the database keeps it for players: the name they see, no condition id, no effect, a secret timer. */
const row = toCharacterStatus({ id: 'st-1', campaign_id: 'c-1', actor_id: 'wren', name: 'Restless', condition_id: null, source: 'condition', tone: 'harm', secret: true, levels: [{}, {}], level: 1, started_at: 0, version: 3 });
const truth: StatusTruth = {
  id: 'st-1',
  conditionId: 'fen-lure',
  name: 'Fen lure',
  note: 'Must follow the marsh lights at night.',
  levels: [{ id: 'uneasy', name: 'Uneasy' }, { id: 'drawn', name: 'Drawn to the water' }],
  playersName: 'Restless',
  parts: ['name', 'notes', 'duration', 'levels'],
  shown: [],
};
const fenLure = readCondition('fen-lure', { name: 'Fen lure', appearsAs: 'Restless', notes: 'Must follow the marsh lights at night.', tone: 'harm', gmOnly: ['name', 'notes'] })!;
const secrets = new Map([['st-1', { id: 'st-1', endsAt: 3 * TURN, totalSeconds: 3 * TURN, unit: 'turn' }]]);
const book = (statuses: CharacterStatus[] = withTruths([row], new Map([['st-1', truth]]))) => ({ statuses, secrets, now: 0, units: UNITS, conditions: [fenLure] });

describe('the truth laid over on the GM’s device', () => {
  // Purpose: the GM's copy of the status holds the true name, effect, levels and condition id; the row's own fields
  // (its version, its timer, its stacks) are kept.
  it('withTruth gives the truth and keeps the row', () => {
    expect(withTruth(row, truth)).toMatchObject({ name: 'Fen lure', note: 'Must follow the marsh lights at night.', conditionId: 'fen-lure', levels: truth.levels, level: 1, version: 3, secret: true });
    expect(withTruth(row, undefined)).toBe(row);
  });

  // Purpose: each family of the GM's readers names the status by its truth: the words (the marching order's spoken
  // label, the rest flow), the ring (party circle, sheet), the effect, the hour track and the engine's timers.
  it('every reader family reads the truth', () => {
    const b = book();
    // shownName is what the marching order's spoken label and the rest flow's words read (statusWordsOf).
    expect(shownName(b.statuses[0]!)).toBe('Drawn to the water');
    const ring = ringView(b.statuses[0]!, b, 'gm');
    expect(ring).toMatchObject({ name: 'Drawn to the water', tone: 'harm' });
    expect(statusEffect(b.statuses[0]!, b.conditions)).toBe('Must follow the marsh lights at night.');
    const nameOf = () => 'Wren';
    expect(statusEffects(b.statuses, secrets, nameOf)[0]!.name).toMatch(/Drawn to the water/);
    expect(engineStatuses(b.statuses, secrets, 0, nameOf)[0]!.name).toMatch(/Drawn to the water/);
  });

  // Purpose: with no truth (a player's device, or the GM's view as the player), each reader reads the row as players do.
  it('without the truth, the readers read what players see', () => {
    const b = book([row]);
    expect(shownName(b.statuses[0]!)).toBe('Restless');
    expect(ringView(row, b, 'player').name).toBe('Restless');
    expect(statusEffect(row, b.conditions)).toBeNull();
  });
});

describe('the rows of “What players see” (P-5; frames 83-3, 83-4)', () => {
  // Purpose: one row per secret part, in the frame's order, a level's row under its own name; a shown part's eye is open.
  it('one row per secret part', () => {
    expect(secretPartRows(truth, '3 turns left')).toEqual([
      { part: 'name', title: 'Name', words: 'Fen lure, players see “Restless”', shown: false },
      { part: 'notes', title: 'What it does', words: 'Must follow the marsh lights at night.', shown: false },
      { part: 'duration', title: 'How long it lasts', words: '3 turns left', shown: false },
      { part: 'level:0', title: 'Uneasy', words: 'Level 1 of 2', shown: false },
      { part: 'level:1', title: 'Drawn to the water', words: 'Level 2 of 2', shown: false },
    ]);
    expect(secretPartRows({ ...truth, shown: ['name'] }, '')[0]).toEqual({ part: 'name', title: 'Name', words: 'Fen lure', shown: true });
  });

  // Purpose: a part the pack does not mark secret has no row.
  it('no row for a readable part', () => {
    expect(secretPartRows({ ...truth, parts: ['notes'] }, '').map((r) => r.part)).toEqual(['notes']);
  });
});

describe('the toasts (P-6; frame 83-4)', () => {
  // Purpose: the toast says what was shown or hidden, naming the status as players read it at the tap.
  it('show and hide words', () => {
    expect(partToastWords(truth, 'name', true)).toBe('Shown to the party: Restless is Fen lure.');
    expect(partToastWords(truth, 'notes', true)).toBe('Shown to the party: what Restless does.');
    expect(partToastWords(truth, 'duration', true)).toBe('Shown to the party: how long Restless lasts.');
    expect(partToastWords(truth, 'level:1', true)).toBe('Shown to the party: level 2 of Restless is Drawn to the water.');
    expect(partToastWords(truth, 'name', false)).toBe('Hidden from the party: Restless is Fen lure.');
    expect(partToastWords({ ...truth, shown: ['name'] }, 'notes', false)).toBe('Hidden from the party: what Fen lure does.');
  });
});

describe('+ Status’s line (P-4; frame 83-1)', () => {
  // Purpose: a secret name says the name players see; only other parts secret says they see its name; none, no line.
  it('what players see', () => {
    expect(playersSeeWords(fenLure)).toBe('Players see “Restless”.');
    expect(playersSeeWords(readCondition('marsh-chill', { name: 'Marsh chill', notes: 'Shivers.', gmOnly: ['notes'] })!)).toBe('Players see its name.');
    expect(playersSeeWords(readCondition('weary', { name: 'Weary' }) as Condition)).toBeNull();
    expect(playersSeeWords(readCondition('odd', { name: 'Odd', gmOnly: ['icon'] })!)).toBeNull();
  });
});
