// What a night does to an effect, as a pack writes it, and the lengths "until dawn" and "until rest" through the parts
// that read them (nightLength.ts; #2462). Invented names.
import { describe, expect, it } from 'vitest';
import { ringView } from '../../app/statusRings.ts';
import { lengthOf } from '../../app/trapWords.ts';
import { NEXT_DAWN_CASES, nextDawnSettings } from '../../testing/nextDawnCases.ts';
import { tempHpAtLevel } from '../characters/countsLine.ts';
import { durationWords } from '../characters/firstSpells.ts';
import { readBetweenAdventures } from './betweenAdventures.ts';
import { timeUnits } from './clock.ts';
import { dawnAndDusk, nextDawn } from './dawnAndDusk.ts';
import { readDuration } from './effects.ts';
import { readExploration } from './modes.ts';
import { isUntilDawn, nightEndOf, nightLengthWords, restEnd } from './nightLength.ts';
import { restArg, restToApply, type RestFlow } from './restFlow.ts';
import { conditionLengthWords, lengthPlan, readCondition, statusTime, type CharacterStatus } from './statusPlay.ts';

const HOUR = 3600;
const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const rest = (over: object = {}) => ({ value: 1, unit: 'rest', ...over });
const dawn = { value: 1, unit: 'dawn' };
const condition = (duration: unknown) => readCondition('marsh-sight', { id: 'marsh-sight', name: 'Marsh sight', duration })!;

describe('the next dawn', () => {
  // Purpose: the app works out the same second as the database for every case of the shared list, so bonus hit points
  // "until dawn" and a status "until dawn" end together.
  it.each(NEXT_DAWN_CASES)('$name', (c) => {
    const settings = nextDawnSettings(c);
    const units = timeUnits(settings.time);
    expect(nextDawn(c.at * HOUR, dawnAndDusk(settings, readBetweenAdventures([]).time, units), units) / HOUR).toBe(c.ends);
  });
});

describe('a length of one rest or one dawn', () => {
  // Purpose: the end is read from the field alone. Words that say an end, a field with another value and a length in
  // words are all open or no such length, and the book's words keep their marks.
  it('is read from its fields, never from its words', () => {
    expect(restEnd(rest({ night: 'ends' }))).toEqual({ night: 'ends', words: null });
    expect(restEnd(rest({ night: 'stays', text: ' No [[mark:i|sleep]] ends it. ' }))).toEqual({ night: 'stays', words: 'No [[mark:i|sleep]] ends it.' });
    expect(restEnd(rest({ text: 'It ends when they sleep.' }))).toEqual({ night: null, words: 'It ends when they sleep.' });
    expect(nightEndOf({ night: 'maybe', text: 7 })).toEqual({ night: null, words: null });
    expect([restEnd('until rest'), restEnd({ value: 2, unit: 'rest' }), restEnd(dawn), restEnd(null)]).toEqual([null, null, null, null]);
    expect([isUntilDawn(dawn), isUntilDawn('until dawn'), isUntilDawn({ value: 2, unit: 'dawn' })]).toEqual([true, false, false]);
  });

  // Purpose: on a spell's own line and in a trap's words, both lengths read as a person says them.
  it('has short words', () => {
    expect([dawn, rest(), rest({ night: 'stays' }), rest({ night: 'stays', text: 'until the [[mark:b|bell]] rings' })].map(nightLengthWords)).toEqual(['until dawn', 'until a rest', 'until removed', 'until the bell rings']);
    expect([nightLengthWords({ value: 1, unit: 'hour' }), durationWords(dawn, 3), lengthOf(5 * HOUR, 'dawn', units)]).toEqual([null, 'until dawn', 'until dawn']);
  });
});

describe('+ Status and a status’s own sheet', () => {
  // Purpose: "stays" puts the status on with no mark "until rest", so no rest and no night ends it; "ends" and an open
  // end keep the mark; "until dawn" is a timer of the unit the database finds the dawn by. None of them asks a figure.
  it('set each length at once', () => {
    const plan = (duration: unknown) => lengthPlan(condition(duration), units);
    expect(plan(rest({ night: 'stays' }))).toEqual({ kind: 'set', timer: null, untilRest: false });
    for (const open of [rest(), rest({ night: 'ends' })]) expect(plan(open)).toEqual({ kind: 'set', timer: null, untilRest: true });
    expect(plan(dawn)).toEqual({ kind: 'set', timer: { seconds: 24 * HOUR, unit: 'dawn' }, untilRest: false });
    // Plain words stay plain words, as in a pack made before the field.
    expect(readDuration('until dawn', units)?.kind).toBe('words');
  });

  // Purpose: one that stays shows the book's words on its sheet; one until dawn says so and never counts the hours.
  it('say the book’s words, and until dawn', () => {
    const stays = condition(rest({ night: 'stays', text: 'no sleep ends it' }));
    expect(conditionLengthWords({ conditionId: stays.id }, [stays], units)).toBe('No sleep ends it.');
    const status = { id: 's', actorId: 'ash', name: 'Marsh sight', secret: false, untilRest: false, endedAt: null, startedAt: 0, unit: 'dawn', endsAt: 6 * HOUR, totalSeconds: 5 * HOUR, conditionId: null, level: null, levels: null } as unknown as CharacterStatus;
    expect(statusTime(status, new Map(), HOUR, units, 'player')).toMatchObject({ words: 'until dawn', ends: 'Ends at dawn.' });
    expect(ringView(status, { now: HOUR, units, secrets: new Map() } as never, 'player')).toMatchObject({ words: 'until dawn', count: 'Until dawn', endless: false });
  });
});

describe('bonus hit points', () => {
  // Purpose: the grant's length gives the marks its row keeps: the end the book says, or its words where it leaves it
  // open; "stays" has no end at all; a string stays as it was, with no mark.
  it('take their marks from the grant’s length', () => {
    const at = (duration: unknown) => tempHpAtLevel({ formula: 'level', duration }, 3);
    expect(at('until rest')).toEqual({ amount: '3', duration: 'until rest', byLevel: false });
    expect(at(rest({ night: 'ends' }))).toMatchObject({ duration: 'until rest', marks: { restEnds: true } });
    expect(at(rest({ text: 'Until you sleep.' }))).toMatchObject({ duration: 'until rest', marks: { words: 'Until you sleep.' } });
    expect(at(rest({ night: 'stays' }))).toEqual({ amount: '3', duration: '', byLevel: false });
    expect(at(dawn)).toMatchObject({ duration: 'until dawn', marks: { untilDawn: true } });
  });
});

describe('the condition of pressing on', () => {
  // Purpose: the way of exploring's `rest` says what a night does to it, and only "stays" is sent with the clock's move.
  it('goes by the way of exploring’s rest', () => {
    const wayOf = (over: object) => readExploration([{ id: 'fen', name: 'Fen', exploration: { modes: [{ id: 'crawl', name: 'Crawl', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], rest: { every: { value: 6, unit: 'turn' }, condition: 'weary', ...over } }] } }]).modes[0]!;
    expect(wayOf({ night: 'stays', text: 'No sleep ends it.' }).rest?.end).toEqual({ night: 'stays', words: 'No sleep ends it.' });
    expect(wayOf({}).rest?.end?.night ?? null).toBeNull();
    const flow = { open: true, members: ['ash'] } as unknown as RestFlow;
    const sent = (stays: boolean) => JSON.stringify(restArg(restToApply([flow], condition(undefined), null, stays)!));
    expect(sent(true)).toContain('"outlastsRest":true');
    expect(sent(false)).not.toContain('outlastsRest');
  });
});
