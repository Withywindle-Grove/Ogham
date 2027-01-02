// Statuses and rest, the pure parts (M5 step 9; docs/05 "Status symbols", "Rest"; ruled 2026-10-29 D27, 2026-10-30
// DG5, WA3). Invented conditions and modes.
import { describe, expect, it } from 'vitest';
import { timeUnits } from './clock.ts';
import { readMode } from './modes.ts';
import {
  askedLength,
  conditionRows,
  lengthPlan,
  lengthSentence,
  lengthWords,
  readLengthFigures,
  conditionsOf,
  offeredConditions,
  customCondition,
  durationChoices,
  ownTimeWords,
  readCondition,
  restNow,
  restRuleWords,
  searchConditions,
  shownName,
  statusEffect,
  statusEffects,
  statusLabel,
  statusTime,
  timerSeconds,
  timerUnits,
  toCharacterStatus,
  type StatusSecret,
} from './statusPlay.ts';

const units = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const TURN = 600;

const status = (row: Record<string, unknown>) =>
  toCharacterStatus({ id: 's1', campaign_id: 'c', actor_id: 'wren', name: 'Glowing', stacks: 1, started_at: 0, version: 1, ...row });

describe('conditions from the setting rules', () => {
  it('reads a condition leniently: its name, symbol, stacks, levels, default rounds and rules text', () => {
    const read = readCondition('dazed', { name: 'Dazed', icon: 'star', levels: [{ id: 'dazed', name: 'Dazed' }, { name: 'Reeling' }, { id: 'x' }], defaultRounds: 2, notes: 'Wobbly.' });
    expect(read).toEqual({ id: 'dazed', name: 'Dazed', icon: 'star', stacks: false, levels: [{ id: 'dazed', name: 'Dazed' }, { id: 'Reeling', name: 'Reeling' }], defaultRounds: 2, note: 'Wobbly.', family: null, tone: null });
    expect(readCondition('nameless', {})).toBeNull();
  });

  // R3-6 (2026-11-08): a condition's `tone` gives its Status ring's colour; anything but the four is read as none (ink).
  it("reads a condition's tone: light, harm, boon or neutral, and none for anything else", () => {
    for (const tone of ['light', 'harm', 'boon', 'neutral']) expect(readCondition('x', { name: 'X', tone })?.tone).toBe(tone);
    for (const tone of ['spooky', 'Harm', 3, null]) expect(readCondition('x', { name: 'X', tone })?.tone).toBeNull();
  });

  it('lists conditions by name and finds them by any words typed, in any case', () => {
    const all = conditionsOf([
      { kind: 'condition', packEntryId: 'weary', data: { name: 'Weary' } },
      { kind: 'item', packEntryId: 'rope', data: { name: 'Rope' } },
      { kind: 'condition', packEntryId: 'bog-sick', data: { name: 'Bog sickness' } },
    ]);
    expect(all.map((c) => c.id)).toEqual(['bog-sick', 'weary']);
    expect(searchConditions(all, 'SICK bog').map((c) => c.id)).toEqual(['bog-sick']);
    expect(searchConditions(all, '  ')).toHaveLength(2);
  });
});

// pp-4: a condition whose option is off is offered nowhere, but one already on a character keeps its symbol, tone and words.
describe('a condition that a good night ends (#2425)', () => {
  // Purpose: only the pack's own `true` says it; anything else, or nothing, reads as a condition that stays.
  it('is read from the pack, true alone', () => {
    const read = (untilGoodRest?: unknown) => readCondition('weary', { name: 'Weary', ...(untilGoodRest === undefined ? {} : { untilGoodRest }) });
    expect(read(true)).toMatchObject({ untilGoodRest: true });
    for (const other of [undefined, false, 'yes', 1]) expect(read(other)).not.toHaveProperty('untilGoodRest');
  });

  // Purpose (#2813): the mark that the notes say the end is read beside it, true alone, and the condition still ends.
  it('keeps its end when its notes say it', () => {
    const read = (notesSayEnd: unknown) => readCondition('weary', { name: 'Weary', untilGoodRest: true, notesSayEnd });
    expect(read(true)).toMatchObject({ untilGoodRest: true, notesSayEnd: true });
    for (const other of [false, 'yes', 1]) expect(read(other)).not.toHaveProperty('notesSayEnd');
  });
});

describe('conditions switched off (pp-4)', () => {
  const entries = [
    { kind: 'condition', packEntryId: 'weary', data: { name: 'Weary' } },
    { kind: 'condition', packEntryId: 'fen-sting', data: { name: 'Fen sting', icon: 'F', tone: 'harm', notes: 'Slow for a turn.' }, optionOff: 'mire-stings=none' },
  ];

  // Purpose: the one offer reader leaves out a condition marked off, so + Status, the camp's list and "inflicts" cannot disagree.
  it('offers only the conditions whose option is on', () => {
    expect(offeredConditions(entries).map((c) => c.id)).toEqual(['weary']);
  });

  // Purpose: the lookup still finds a switched-off condition, so a status already on keeps its symbol, tone and effect words.
  it('still finds a switched-off condition for a status already on', () => {
    const all = conditionsOf(entries);
    expect(all.map((c) => c.id)).toEqual(['fen-sting', 'weary']);
    const on = { conditionId: 'fen-sting', note: null };
    expect(statusEffect(on, all)).toBe('Slow for a turn.');
    expect(all.find((c) => c.id === 'fen-sting')).toMatchObject({ icon: 'F', tone: 'harm' });
  });
});

// PKT3 (#1868; 07 G-52): a condition for things is no character's.
describe('conditions for things', () => {
  const entries = [
    { kind: 'condition', packEntryId: 'bent', data: { name: 'Bent', appliesTo: 'item', notes: 'Hits less.' } },
    { kind: 'condition', packEntryId: 'soaked', data: { name: 'Soaked', appliesTo: 'character' } },
    { kind: 'condition', packEntryId: 'weary', data: { name: 'Weary' } },
  ];

  // Purpose: + Status and the camp's list offer no condition for things; one without the mark is offered as before.
  it('are not offered for a character', () => {
    expect(offeredConditions(entries).map((c) => c.id)).toEqual(['soaked', 'weary']);
  });

  // Purpose: a character marked with one before the change keeps its words.
  it('are still found for a status already on', () => {
    expect(statusEffect({ conditionId: 'bent', note: null }, conditionsOf(entries))).toBe('Hits less.');
  });
});

// M5 gate B6 (ruled 2026-11-01; 07 conditions[].family, G-46). Invented kinds.
describe('the + Status pop-up (B6)', () => {
  const pack = (rows: [string, Record<string, unknown>][]) => conditionsOf(rows.map(([id, data]) => ({ kind: 'condition', packEntryId: id, data })));

  it('a pack with `family` groups its kinds behind one row; a pack without shows a flat list; the app never shows a kind the pack doesn\'t carry', () => {
    const withFamilies = pack([
      ['fen-bite', { name: 'Fen bite', family: 'Bog rot', notes: 'Itches until dawn.' }],
      ['reed-cut', { name: 'Reed cut', family: 'Bog rot', notes: 'Bleeds a little.' }],
      ['weary', { name: 'Weary', stacks: true }],
    ]);
    const rows = conditionRows(withFamilies);
    expect(rows.map((r) => (r.kind === 'family' ? `${r.name}: ${r.kinds.map((k) => k.id).join(', ')}` : r.condition.id))).toEqual(['Bog rot: fen-bite, reed-cut', 'weary']);
    // The kinds are exactly the pack's: nothing added, nothing invented.
    const kinds = rows.flatMap((r) => (r.kind === 'family' ? r.kinds : [r.condition])).map((c) => c.id).sort();
    expect(kinds).toEqual(['fen-bite', 'reed-cut', 'weary']);

    const flat = pack([
      ['fen-bite', { name: 'Fen bite' }],
      ['weary', { name: 'Weary' }],
    ]);
    expect(conditionRows(flat).every((r) => r.kind === 'condition')).toBe(true);
    expect(conditionRows(flat)).toHaveLength(2);
    expect(conditionRows([])).toEqual([]);
  });

  it('a family of one is a plain row; families match by name in any case; typing searches the kinds flat, by name or family', () => {
    const all = pack([
      ['fen-bite', { name: 'Fen bite', family: 'Bog rot' }],
      ['reed-cut', { name: 'Reed cut', family: 'bog rot' }],
      ['lantern-glow', { name: 'Lantern glow', family: 'Lights' }],
    ]);
    const rows = conditionRows(all);
    expect(rows.map((r) => r.kind)).toEqual(['family', 'condition']);
    expect(conditionRows(all, 'rot').map((r) => (r.kind === 'condition' ? r.condition.id : r.name))).toEqual(['fen-bite', 'reed-cut']);
    expect(conditionRows(all, 'reed').map((r) => (r.kind === 'condition' ? r.condition.id : r.name))).toEqual(['reed-cut']);
  });

  it("a status's brief effect is its condition's notes, else its own note (a custom status's What it does)", () => {
    const all = pack([['weary', { name: 'Weary', notes: 'Slow and sore.' }]]);
    expect(statusEffect({ conditionId: 'weary', note: null }, all)).toBe('Slow and sore.');
    expect(statusEffect({ conditionId: null, note: 'Muddy to the knee.' }, all)).toBe('Muddy to the knee.');
    expect(statusEffect({ conditionId: 'gone', note: null }, all)).toBeNull();
  });

  it('the time row has Turns, Hours and Days when the clock has them, each taking the number, then Until rest and Until removed', () => {
    expect(durationChoices(units).map((d) => [d.label, d.counted])).toEqual([['Turns', true], ['Hours', true], ['Days', true], ['Until rest', false], ['Until removed', false]]);
    expect(durationChoices({ minute: 60, hour: 3600, day: 86400 }).map((d) => d.label)).toEqual(['Hours', 'Days', 'Until rest', 'Until removed']);
  });

  // Purpose: a row of + Status says the time its condition brings, so the GM knows which rows the time row leaves alone.
  it("a condition's own time in the list's words: a set time, until rest, the pack's words, a roll, a level, rounds; none when it has none", () => {
    const words = (duration: unknown, defaultRounds: number | null = null) => ownTimeWords({ duration, defaultRounds } as Parameters<typeof ownTimeWords>[0], units);
    expect(words({ value: 3, unit: 'turn' })).toBe('3 turns');
    expect(words({ value: 1, unit: 'hour' })).toBe('1 hour');
    expect(words({ value: 1, unit: 'rest' })).toBe('until rest');
    expect(words({ formula: 'level', unit: 'day' })).toBe('by level');
    expect(words('until dawn')).toBe('until dawn');
    expect(words({ roll: '1d6', unit: 'turn' })).toBe('1d6 turns');
    expect(words(null, 3)).toBe('3 rounds');
    expect(words(null)).toBeNull();
  });

  it('a custom status becomes a homebrew condition: a unique id, its name, what it does and Stacks', () => {
    expect(customCondition([{ id: 'soaked' }], ' Soaked ', 'Can\'t light a fire.', true)).toEqual({ id: 'soaked-2', name: 'Soaked', notes: "Can't light a fire.", stacks: true });
    expect(customCondition([], 'Moss-grown!', '', false)).toEqual({ id: 'moss-grown', name: 'Moss-grown!' });
    expect(customCondition([], '***', '', false).id).toBe('custom');
  });

  it('a status given until rest says it ends when they rest', () => {
    expect(statusTime(status({ until_rest: true }), new Map(), 0, units, 'player').ends).toBe('Ends when they rest.');
  });
});

describe('what a status shows', () => {
  it('a status with levels shows the level it is at', () => {
    expect(shownName(status({ levels: [{ id: 'a', name: 'Dazed' }, { id: 'b', name: 'Reeling' }], level: 1 }))).toBe('Reeling');
    expect(shownName(status({}))).toBe('Glowing');
  });

  it('a timer reads in its own unit, and its ring drains; the screen reader hears name, stacks and time', () => {
    const s = status({ ends_at: 4 * TURN, total_seconds: 4 * TURN, unit: 'turn', stacks: 2 });
    const time = statusTime(s, new Map(), TURN, units, 'player');
    expect(time).toMatchObject({ words: '3 turns left', ends: 'Ends in 3 turns.' });
    expect(time.shown?.fillPercent).toBe(75);
    expect(statusLabel(s, time)).toBe('Glowing, 2 stacks, 3 turns left');
  });

  it("a secret timer: a player sees it active and nothing more; the GM's device reads its time from the secret", () => {
    const s = status({ secret: true });
    const forPlayer = statusTime(s, new Map(), 0, units, 'player');
    expect(forPlayer).toMatchObject({ words: "Time left is the GM's", shown: { hiddenFromViewer: true, fillPercent: null } });
    expect(statusLabel(s, forPlayer)).toBe('Glowing, active');
    const secrets = new Map<string, StatusSecret>([['s1', { id: 's1', endsAt: 2 * TURN, totalSeconds: 2 * TURN, unit: 'turn' }]]);
    expect(statusTime(s, secrets, 0, units, 'gm').words).toBe('2 turns left, hidden from players');
    // Asked to leave the mark out (the GM's secret-parts row says it another way), the time left alone.
    expect(statusTime(s, secrets, 0, units, 'gm', { hiddenNote: false }).words).toBe('2 turns left');
    // On the hour track: hidden (the GM's alone) when secret; a player's device has no time for it at all.
    expect(statusEffects([s], secrets, () => 'Wren')).toEqual([{ id: 's1', name: 'Glowing on Wren', endsAt: 2 * TURN, caster: null, hidden: true }]);
    expect(statusEffects([s], new Map(), () => 'Wren')).toEqual([]);
  });

  it('without a timer it lasts until removed (or until rest, for the rest condition)', () => {
    expect(statusTime(status({}), new Map(), 0, units, 'gm').ends).toBe('Lasts until removed.');
    expect(statusTime(status({ source: 'rest' }), new Map(), 0, units, 'gm').ends).toBe('Ends when they rest.');
  });

  it("a timer's length: a whole number in a unit the campaign has, in seconds", () => {
    expect(timerSeconds(3, 'turn', units)).toBe(3 * TURN);
    expect(timerSeconds(0, 'turn', units)).toBeNull();
    expect(timerSeconds(2.5, 'turn', units)).toBeNull();
    expect(timerUnits(units)).toEqual(['round', 'turn', 'hour', 'day']);
  });
});

describe('rest (DG5)', () => {
  const creep = readMode({ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary' } })!;
  const roam = readMode({ id: 'roam', name: 'Roaming', step: { value: 1, unit: 'day' }, procedure: [], checks: [], rest: { every: { value: 6, unit: 'day' }, note: 'Rest a day in every seven.' } })!;

  it('is due in the step right after each rest period since the expedition began, and not before', () => {
    const at = (turns: number) => restNow(creep, units, 0, turns * TURN, TURN)!.due;
    expect([0, 1, 2, 3, 4, 5, 6].map(at)).toEqual([false, false, false, true, false, false, true]);
    expect(restNow(creep, units, 0, 0, TURN)).toMatchObject({ button: 'Rest this turn', resting: 'Resting this turn', condition: 'weary' });
  });

  // Purpose (SB1): the words follow the way of exploring, not the step: a rest at sea is a day's, one in a dungeon a turn's.
  it('says Rest this turn in a Dungeon only, whatever the step', () => {
    expect((['dungeon', 'wilderness', 'waterborne'] as const).map((way) => restNow(roam, units, 0, 0, TURN, way)!.button)).toEqual(['Rest this turn', 'Rest today', 'Rest today']);
  });

  it('day modes say Rest today; a mode without a rest rule has none', () => {
    expect(restNow(roam, units, 0, 0, units.day!)).toMatchObject({ button: 'Rest today', resting: 'Resting today' });
    expect(restNow(readMode({ id: 'x', name: 'X', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], rest: null }), units, 0, 0, TURN)).toBeNull();
  });

  it("ⓘ says the pack's own words first, then the rule plainly", () => {
    expect(restRuleWords(roam, null)[0]).toBe('Rest a day in every seven.');
    expect(restRuleWords(creep, 'Weary')[0]).toBe("Rest 1 turn every 3 turns. Pushing on marks Weary on those who didn't rest.");
  });
});

// pp-16 (#629): a condition's own length, read by + Status. Invented conditions.
describe("a condition's length (pp-16)", () => {
  const DAY = 24 * 3600;
  const cond = (duration: unknown, extra: Record<string, unknown> = {}) => readCondition('c', { name: 'Mire-sleep', duration, ...extra })!;

  it('reads the duration and durationHidden from the condition entry', () => {
    expect(cond({ value: 2, unit: 'turn' }, { durationHidden: true })).toMatchObject({ duration: { value: 2, unit: 'turn' }, durationHidden: true });
    expect(readCondition('c', { name: 'Plain' })).not.toHaveProperty('duration');
  });

  it('sets a number at once, asks a formula with a level or a roll, gives a rest its mark, and sets no timer for words', () => {
    expect(lengthPlan(cond({ value: 3, unit: 'turns' }), units)).toEqual({ kind: 'set', timer: { seconds: 3 * TURN, unit: 'turn' }, untilRest: false });
    expect(lengthPlan(cond({ formula: '2 * 3', unit: 'day' }), units)).toEqual({ kind: 'set', timer: { seconds: 6 * DAY, unit: 'day' }, untilRest: false });
    expect(lengthPlan(cond({ formula: 'level', unit: 'day' }), units)).toEqual({ kind: 'ask', figures: ['level'] });
    expect(lengthPlan(cond({ formula: 'spellLevel', unit: 'turn' }), units)).toEqual({ kind: 'ask', figures: ['spellLevel'] });
    expect(lengthPlan(cond({ roll: '1d6', unit: 'turn' }), units)).toEqual({ kind: 'ask', figures: [] });
    expect(lengthPlan(cond({ value: 1, unit: 'rest' }), units)).toEqual({ kind: 'set', timer: null, untilRest: true });
    expect(lengthPlan(cond('until the moon sets'), units)).toEqual({ kind: 'set', timer: null, untilRest: false });
    expect(lengthPlan(cond('concentration'), units)).toEqual({ kind: 'set', timer: null, untilRest: false });
  });

  // #573: "6 Turns", "6 TURNS" and "6 turns" set the same timer; "Until dawn" stays words (no timer).
  it("reads the unit without regard to case, and keeps words that aren't a length as words", () => {
    for (const unit of ['turns', 'Turns', 'TURNS']) {
      expect(lengthPlan(cond({ value: 6, unit }), units)).toEqual({ kind: 'set', timer: { seconds: 6 * TURN, unit: 'turn' }, untilRest: false });
      expect(askedLength(cond({ formula: 'level', unit }), units, { level: 6 }).timer).toEqual({ seconds: 6 * TURN, unit: 'turn' });
    }
    expect(lengthPlan(cond('Until dawn'), units)).toEqual({ kind: 'set', timer: null, untilRest: false });
  });

  it('leaves a length it cannot read, or none, to the How long chips', () => {
    expect(lengthPlan(readCondition('c', { name: 'Plain' })!, units)).toEqual({ kind: 'chips' });
    expect(lengthPlan(cond({ value: 1, unit: 'aeon' }), units)).toEqual({ kind: 'chips' });
  });

  it('outside a fight `duration` wins; in a fight `defaultRounds` stays the fight\'s', () => {
    const both = cond({ value: 2, unit: 'turn' }, { defaultRounds: 4 });
    expect(lengthPlan(both, units)).toMatchObject({ kind: 'set', timer: { seconds: 2 * TURN } });
    expect(lengthPlan(both, units, true)).toEqual({ kind: 'chips' });
  });

  it('works out an asked length: the figures, then the roll while dice are left; keeps the asked figures', () => {
    expect(askedLength(cond({ formula: 'level', unit: 'day' }), units, { level: 4 })).toEqual({ dice: null, timer: { seconds: 4 * DAY, unit: 'day' }, figures: { level: 4 } });
    expect(askedLength(cond({ formula: 'level d4', unit: 'turn' }), units, { level: 2 })).toEqual({ dice: '2d4', timer: null, figures: { level: 2 } });
    expect(askedLength(cond({ formula: 'level d4', unit: 'turn' }), units, { level: 2, roll: 5 })).toEqual({ dice: '2d4', timer: { seconds: 5 * TURN, unit: 'turn' }, figures: { level: 2, roll: 5 } });
    expect(askedLength(cond({ roll: '1d6', unit: 'turn' }), units, { roll: 3 })).toEqual({ dice: '1d6', timer: { seconds: 3 * TURN, unit: 'turn' }, figures: { roll: 3 } });
  });

  it("says how the length is worked out in the ask (64-C4)", () => {
    expect(lengthSentence({ formula: 'level', unit: 'day' }, units)).toBe("Lasts as many days as the caster's level.");
    expect(lengthSentence({ formula: 'spellLevel', unit: 'turn' }, units)).toBe("Lasts as many turns as the spell's level.");
    expect(lengthSentence({ formula: '2 + spellLevel + level', unit: 'turn' }, units)).toBe("Lasts 2 + the spell's level + the caster's level turns.");
    expect(lengthSentence({ roll: '1d6', unit: 'turn' }, units)).toBe('Lasts 1d6 turns, rolled.');
    expect(lengthSentence({ formula: 'level', unit: 'day', text: 'one day for each of the caster\'s levels' }, units)).toBe("One day for each of the caster's levels.");
  });

  it("the sheet's line (64-C2): how its length was worked out; a secret length's figures are the GM's only", () => {
    const timed = status({ ends_at: 4 * DAY, total_seconds: 4 * DAY, unit: 'day', length_figures: { level: 4 } });
    expect(lengthWords(timed, new Map(), units, 'player')).toBe("Ends after 4 days: the caster's level (4).");
    const rolled = status({ ends_at: 3 * TURN, total_seconds: 3 * TURN, unit: 'turn', length_figures: { level: 2, roll: 3 } });
    expect(lengthWords(rolled, new Map(), units, 'gm')).toBe("Ends after 3 turns: the caster's level (2) and the roll (3).");
    expect(lengthWords(status({ ends_at: 3 * TURN, total_seconds: 3 * TURN, unit: 'turn' }), new Map(), units, 'gm')).toBeNull();
    const hidden = status({ secret: true });
    const secrets = new Map<string, StatusSecret>([['s1', { id: 's1', endsAt: 2 * TURN, totalSeconds: 2 * TURN, unit: 'turn', lengthFigures: { level: 2 } }]]);
    expect(lengthWords(hidden, secrets, units, 'gm')).toBe("Ends after 2 turns: the caster's level (2).");
    expect(lengthWords(hidden, secrets, units, 'player')).toBeNull();
  });

  it('reads a stored figures object leniently: whole numbers 1 to 9999 under the known keys', () => {
    expect(readLengthFigures({ level: 4, roll: 0, spellLevel: 2.5, other: 3 })).toEqual({ level: 4 });
    expect(readLengthFigures({})).toBeNull();
    expect(readLengthFigures(null)).toBeNull();
    expect(status({ caster_id: 'ada', length_figures: { level: 4 }, ended_for: 's2' })).toMatchObject({ casterId: 'ada', lengthFigures: { level: 4 }, endedFor: 's2' });
  });
});

describe("the sheet's length line after the GM's time-left stepper (pp-16)", () => {
  const DAY = 24 * 3600;
  it('works the length out again from the condition and the figures, so a grown timer never makes it disagree', () => {
    const mire = readCondition('mire-sleep', { name: 'Mire-sleep', duration: { formula: 'level', unit: 'day' } })!;
    // Stepped up by the GM: the whole length grew to 6 days; the figure still says 4.
    const grown = status({ condition_id: 'mire-sleep', ends_at: 6 * DAY, total_seconds: 6 * DAY, unit: 'day', length_figures: { level: 4 } });
    expect(lengthWords(grown, new Map(), units, 'player', [mire])).toBe("Ends after 4 days: the caster's level (4).");
    // The setting no longer has the condition: the stored whole length stands in.
    expect(lengthWords(grown, new Map(), units, 'player', [])).toBe("Ends after 6 days: the caster's level (4).");
  });
});

// The driver's condition on pp-26 (6 Dec): caster_id and ended_for are plain ids; a reader never fails on one whose
// character or status is gone.
describe('a caster or an ended-for id that is gone (pp-26)', () => {
  it('reads as stored, with no crash, and changes nothing the status shows', () => {
    const gone = status({ caster_id: 'no-such-character', ended_for: 'no-such-status' });
    expect(gone).toMatchObject({ casterId: 'no-such-character', endedFor: 'no-such-status' });
    expect(statusLabel(gone, statusTime(gone, new Map(), 0, units, 'player'))).toBe('Glowing');
  });
});

describe('a formula giving no time at level 1 (pp-16)', () => {
  it('is still asked, and at a level that gives time it sets the timer', () => {
    const half = readCondition('c', { name: 'Fen-dim', duration: { formula: 'floor(level / 2)', unit: 'turn' } })!;
    expect(lengthPlan(half, units)).toEqual({ kind: 'ask', figures: ['level'] });
    expect(askedLength(half, units, { level: 1 }).timer).toBeNull();
    expect(askedLength(half, units, { level: 4 }).timer).toEqual({ seconds: 2 * TURN, unit: 'turn' });
    expect(lengthPlan(readCondition('c', { name: 'Fen-dim', duration: { formula: 'level - 1', unit: 'turn' } })!, units)).toEqual({ kind: 'ask', figures: ['level'] });
  });
});
