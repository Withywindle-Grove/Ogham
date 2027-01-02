// A night's rest by the setting's own fields (nightRules.ts; scene-build SB26, #1805). Every way of exploring, spell,
// power and condition here is invented. Each test's purpose stands over it.
import { describe, expect, it } from 'vitest';
import type { RestCharacter } from '../characters/magicView.ts';
import { castKey } from '../characters/magicState.ts';
import { timeUnits } from './clock.ts';
import { modeById, readExploration, type Mode } from './modes.ts';
import { nightCheckWords, nightEnd, nightLines, nightPeople, nightResults, nightRuleOf, restOffers, riskLine, spellRiskWords, untilWords, wakingHour, watchPeople, type NightRule } from './nightRules.ts';
import type { Condition } from './statusPlay.ts';

const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const HOUR = 3600;
const DAY = 24 * HOUR;
const at = (hour: number, day = 0) => day * DAY + hour * HOUR;

const weary: Condition = { id: 'weary', name: 'Weary', icon: 'heavy-fall', stacks: true, levels: null, defaultRounds: null, note: 'slow and sore' };
const modesOf = (...modes: Record<string, unknown>[]): Mode[] => readExploration([{ id: 'fen-rules', name: 'Fen rules', exploration: { modes } }]).modes;
const way = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, step: { value: 1, unit: 'turn' }, procedure: [], checks: [], ...over });
const sleep = (over: Record<string, unknown> = {}) => ({ camp: { procedure: [{ id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', ...over }] } });

const caster = (id: string): RestCharacter => ({
  id,
  slots: [1],
  powers: [],
  play: { prepared: [{ spell: 'marsh-light', level: 1 }], chosen: null, spellsCast: { [castKey(1, 'marsh-light')]: 1 }, usesSpent: {} },
});
const plain = (id: string, powers: RestCharacter['powers'] = []): RestCharacter => ({ id, slots: [], powers, play: { prepared: [], chosen: null, spellsCast: {}, usesSpent: {} } });
const [wren, ash] = [caster('wren'), plain('ash')];
const pike = plain('pike', [{ name: 'Bird friend', uses: 1, refill: 'rest' }, { name: 'Tide call', uses: 1, refill: 'day' }]);
/** Ash's effect "until rest". */
const luck = { id: 'luck', characterId: 'ash', name: 'Marsh luck', bonus: false, words: null };

const rule = (over: Partial<NightRule> = {}): NightRule => ({ modeId: 'creep', text: null, source: null, heal: null, conditions: [], spellsAfterBad: false, spellRisk: null, rolls: false, ...over });

describe("the night's length (nrs-4)", () => {
  // Purpose (tsr-28): eight hours of sleep, whatever the hour they start at: a sleep at noon ends in the evening, and
  // one at nine in the evening before dawn.
  it('is eight hours from any hour', () => {
    expect(nightEnd(at(12), units, 0)).toBe(at(20));
    expect(nightEnd(at(21), units, 0)).toBe(at(5, 1));
    expect(nightEnd(at(2, 3), units, 0)).toBe(at(10, 3));
  });

  // Purpose (tsr-30): the time to make spells ready comes after the sleep, at any hour.
  it('adds the time to make spells ready after the sleep', () => {
    expect(nightEnd(at(12), units, 60)).toBe(at(21));
    expect(nightEnd(at(23), units, 60)).toBe(at(8, 1));
  });

  // Purpose (#2424): the GM's hour moves an hour at a time from the one filled in, with the rest's whole length beside
  // it, from an hour of rest to a whole day; midnight is 00:00; an odd time to make spells ready keeps its minutes.
  it('takes the hour the GM sets, from an hour of rest to a day', () => {
    const set = (more: number, studyMinutes = 60) => wakingHour({ now: at(12), units, studyMinutes, more })!;
    expect(set(0)).toEqual({ endsAt: at(21), at: '21:00', words: '9 hours', least: -8, most: 15, dayHours: 24 });
    expect(set(3)).toMatchObject({ endsAt: at(0, 1), at: '00:00', words: '12 hours' });
    expect(set(set(0).least)).toMatchObject({ endsAt: at(13), at: '13:00', words: '1 hour' });
    expect(set(set(0).most)).toMatchObject({ endsAt: at(12, 1), at: '12:00', words: '1 day' });
    const odd = set(0, 30);
    expect(odd).toMatchObject({ at: '20:30', words: '8 hours 30 minutes' });
    expect([set(odd.least, 30).at, set(odd.most, 30).endsAt <= at(12, 1)]).toEqual(['13:30', true]);
  });

  // Purpose: a clock with days and no hours has no length to say and no hour to set; the night goes to the next day's
  // morning, and is said so.
  it('goes to the next day on a clock without hours', () => {
    const days = { day: DAY };
    expect(nightEnd(2 * DAY, days, 60)).toBe(3 * DAY + DAY / 4);
    expect(restOffers({ mode: null, units: days, now: 2 * DAY, studyMinutes: 0 })).toEqual([{ length: 'morning', name: 'Sleep', words: '' }]);
    expect(wakingHour({ now: 2 * DAY, units: days, studyMinutes: 0, more: 0 })).toBeNull();
    expect(untilWords(3 * DAY + DAY / 4, days)).toBe('morning');
  });
});

describe("the Rest sheet's choices (97-P45)", () => {
  const offers = (rest: unknown, over: Record<string, unknown> = {}) => restOffers({ mode: modesOf(way('creep', { rest, ...over }))[0]!, units, now: at(21), studyMinutes: 0 });

  // Purpose: the first choice is named by the way of exploring's own rest, with its length under it; the second gives
  // the night's real hours.
  it('names the rest by its own length, and the night by its hours', () => {
    expect(offers({ every: { value: 5, unit: 'turn' }, length: { value: 1, unit: 'turn' } })).toEqual([
      { length: 'due', name: 'One turn', words: '10 minutes' },
      { length: 'morning', name: 'Sleep', words: '8 hours' },
    ]);
    expect(offers({ every: { value: 5, unit: 'turn' }, length: { value: 2, unit: 'turn' } })[0]).toMatchObject({ name: 'Two turns', words: '20 minutes' });
  });

  // Purpose: a length whose name already says the time is not said twice.
  it('says a day once', () => {
    expect(offers({ every: { value: 6, unit: 'day' }, length: { value: 1, unit: 'day' } }, { step: { value: 1, unit: 'day' } })[0]).toEqual({ length: 'due', name: 'One day', words: '' });
  });

  // Purpose: a way of exploring with no rest rule, or none at all, has the night alone.
  it('offers the night alone with no rest rule', () => {
    expect(offers(null).map((o) => o.length)).toEqual(['morning']);
    expect(restOffers({ mode: null, units, now: at(21), studyMinutes: 0 }).map((o) => o.length)).toEqual(['morning']);
  });
});

describe('what the setting says of a night', () => {
  const read = (mode: Mode | null, modes: Mode[], choices = {}) => nightRuleOf({ mode, modes, choices, conditions: [weary] });

  // Purpose: the sleep step of the way of exploring the party is in decides; one with none takes the setting's first
  // way that has one; a setting with none has no rule, so no text and no book icon.
  it("reads the current way's sleep step, else the setting's first", () => {
    const modes = modesOf(way('creep'), way('roam', sleep({ note: 'Sleep and mend.' })), way('sail', sleep({ note: 'Sleep aboard.', source: 'Fen Rules, page 4' })));
    const of = (id: string) => read(modeById(modes, id)!, modes);
    expect(of('sail')).toMatchObject({ modeId: 'sail', text: 'Sleep aboard.', source: 'Fen Rules, page 4' });
    expect(of('creep')).toMatchObject({ modeId: 'roam', text: 'Sleep and mend.', source: null });
    expect(read(null, modes)).toMatchObject({ modeId: 'roam' });
    expect(read(null, modesOf(way('creep')))).toBeNull();
  });

  // Purpose: a step of an optional rule that is off is no rule of this table's.
  it('leaves out a sleep step whose option is off', () => {
    const modes = modesOf(way('creep', sleep({ note: 'Hard nights.', onlyWithOption: 'hard-nights:on' })));
    expect(read(modes[0]!, modes)).toBeNull();
    expect(read(modes[0]!, modes, { 'hard-nights': 'on' })).toMatchObject({ text: 'Hard nights.' });
  });

  // Purpose: healing as a number is what the app gives; as dice it stays words for the table; a condition the packs do
  // not know still has a name; a step the table rolls says so.
  it('reads the healing, the conditions, the spells and the roll', () => {
    const modes = modesOf(way('creep', sleep({ kind: 'roll', onGoodRest: [{ heal: 1 }], onBadRest: [{ condition: 'weary' }, { condition: 'sore-feet' }, { condition: 'weary' }], newSpellsOnBadRest: true })));
    const found = read(modes[0]!, modes)!;
    expect(found).toMatchObject({ heal: 1, spellsAfterBad: true, rolls: true });
    expect(found.conditions.map((c) => c.name)).toEqual(['Weary', 'Sore feet']);
    const healing = (heal: unknown) => {
      const own = modesOf(way('creep', sleep({ onGoodRest: [{ heal }] })));
      return read(own[0]!, own)!.heal;
    };
    expect([healing('1d4'), healing('2'), healing(0), healing(-1), healing('some')]).toEqual(['1d4', 2, null, null, null]);
  });
});

describe('a condition the table has switched off', () => {
  // Purpose (pp-4): a bad night puts on nothing the setting has and the table does not use; the other one stays.
  it('is not what a bad night puts on', () => {
    const modes = modesOf(way('creep', sleep({ onBadRest: [{ condition: 'sore-feet' }, { condition: 'weary' }] })));
    const found = nightRuleOf({ mode: modes[0]!, modes, choices: {}, conditions: [weary], withheld: new Set(['sore-feet']) })!;
    expect(found.conditions.map((c) => c.name)).toEqual(['Weary']);
  });
});

describe('who has a circle, and what the morning gives', () => {
  // Purpose: a circle is for someone the night does something to: spells, a use "a rest", or a setting that heals or
  // harms every sleeper. A use "a day" alone gives none, for it comes back however they slept.
  it('gives a circle to those the night does something for', () => {
    const dayOnly = plain('moss', [{ name: 'Tide call', uses: 1, refill: 'day' }]);
    expect(nightPeople([wren, ash, pike, dayOnly], null)).toEqual(['wren', 'pike']);
    expect(nightPeople([ash], rule())).toEqual([]);
    expect(nightPeople([wren, ash], rule({ heal: 1 }))).toEqual(['wren', 'ash']);
    expect(nightPeople([wren, ash], rule({ conditions: [weary] }))).toEqual(['wren', 'ash']);
    // Purpose (#2425): so does an effect "until rest", in a setting that says nothing of a night.
    expect(nightPeople([ash, dayOnly], null, [luck])).toEqual(['ash']);
  });

  // Purpose (#2425): what the GM said stays on goes with a bad sleeper alone, a status by its id and bonus hit points by
  // their own mark; a good sleeper's answer, given before the GM tapped the circle on, is not sent.
  it('sends what stays on for a bad sleeper alone', () => {
    const effects = [luck, { id: 'sight', characterId: 'ash', name: 'Heron sight', bonus: false, words: null }, { id: 'bonus:ash', characterId: 'ash', name: 'Lamp blessing', bonus: true, words: null }];
    const sent = (well: string[], stays: string[]) => nightResults([ash], new Set(well), null, effects, new Set(stays));
    expect(sent([], ['sight'])).toEqual([{ characterId: 'ash', well: false, stays: ['sight'] }]);
    expect(sent([], ['luck', 'bonus:ash'])).toEqual([{ characterId: 'ash', well: false, stays: ['luck'], bonusStays: true }]);
    expect(sent([], [])).toEqual([]);
    expect(sent(['ash'], ['sight', 'bonus:ash'])).toEqual([{ characterId: 'ash', well: true }]);
  });

  // Purpose: who slept well gets spells, uses and healing; who slept badly gets the setting's harm and no spells; uses
  // "a day" come back to both; one with no circle slept well, and is sent with nothing more, for the end of a bad night's
  // condition (#2425); a bad sleeper who gets nothing is not sent.
  it('sends each one what the night gave', () => {
    const own = rule({ heal: 1, conditions: [weary] });
    const [good, bad] = [nightResults([wren, pike], new Set(['wren']), own), nightResults([wren, pike], new Set(['pike']), own)];
    expect(good).toEqual([
      { characterId: 'wren', well: true, spells: { ready: [{ spell: 'marsh-light', level: 1 }] }, heal: 1 },
      { characterId: 'pike', well: false, uses: ['Tide call'], conditions: [{ name: 'Weary', conditionId: 'weary', icon: 'heavy-fall', stacks: true, levels: null, note: 'slow and sore' }] },
    ]);
    expect(bad[0]).not.toHaveProperty('spells');
    expect(bad[1]).toEqual({ characterId: 'pike', well: true, uses: ['Bird friend', 'Tide call'], heal: 1 });
    expect(nightResults([ash], new Set(), null)).toEqual([{ characterId: 'ash', well: true }]);
    expect(nightResults([wren], new Set(), null)).toEqual([]);
    const dayOnly = plain('moss', [{ name: 'Tide call', uses: 1, refill: 'day' }]);
    expect(nightResults([dayOnly], new Set(), null)).toEqual([{ characterId: 'moss', well: true, uses: ['Tide call'] }]);
  });

  // Purpose: a setting whose bad night keeps the new spells gives them with the harm; healing in dice is never sent.
  it('gives spells after a bad night where the setting keeps them, and never sends dice', () => {
    const [back] = nightResults([wren], new Set(), rule({ conditions: [weary], spellsAfterBad: true }));
    expect(back).toMatchObject({ well: false, spells: { ready: [{ spell: 'marsh-light', level: 1 }] }, conditions: [{ name: 'Weary' }] });
    expect(nightResults([wren], new Set(['wren']), rule({ heal: '1d4' }))[0]).not.toHaveProperty('heal');
  });

  // Purpose (#1998): a class with powers and no slots gets its uses back as its pack says: "a rest" to one who slept
  // well, "a day" however they slept, "a week" from no night. It is sent as cleared casts, never by the powers' names,
  // and only one with a use "a rest" has a circle. A setting that keeps new spells after a bad night keeps no use "a rest".
  it('gives back the used powers of a class with no slots, by the rest and by the day', () => {
    const used = (refill: string): RestCharacter => ({ id: 'sedge', slots: [], powers: [{ name: 'Reed breath', uses: 1, refill, castKey: '1:reed-breath' }], play: { prepared: [], chosen: null, spellsCast: { '1:reed-breath': 1 }, usesSpent: {} } });
    const night = (refill: string, well: boolean, own: NightRule | null = null) => nightResults([used(refill)], new Set(well ? ['sedge'] : []), own);
    const back = { characterId: 'sedge', spells: { ready: [] } };
    expect(night('rest', true)).toEqual([{ ...back, well: true }]);
    expect(night('rest', false, rule({ spellsAfterBad: true }))).toEqual([]);
    expect(night('day', false)).toEqual([{ ...back, well: true }]);
    expect(night('week', true)).toEqual([{ characterId: 'sedge', well: true }]);
    expect(['rest', 'day', 'week'].map((refill) => nightPeople([used(refill)], null))).toEqual([['sedge'], [], []]);
  });
});

describe('a spell that may fail after a bad night or a watch (#2426)', () => {
  const WORDS = 'Roll 1d8 for each spell you cast. On a 1 it fizzles.';
  const risk = (...after: ('badRest' | 'watch')[]) => rule({ conditions: [weary], spellRisk: { after, text: `${WORDS} ` } });
  const riskOf = (own: NightRule | null, well: string[], watched: string[]) =>
    Object.fromEntries(nightResults([wren, ash], new Set(well), own, [], new Set(), new Set(watched)).map((r) => [r.characterId, r.spellRisk ?? null]));

  // Purpose: the watch is asked of the casters alone, and only where the setting gives a risk after one.
  it('asks the casters alone about a watch, where the setting has the rule', () => {
    expect(watchPeople([wren, ash], risk('watch'))).toEqual(['wren']);
    expect(watchPeople([ash], risk('watch'))).toEqual([]);
    expect(watchPeople([wren, ash], risk('badRest'))).toEqual([]);
    expect(watchPeople([wren, ash], rule())).toEqual([]);
    expect(watchPeople([wren], null)).toEqual([]);
  });

  // Purpose: a caster who slept badly, or stood watch, wakes with the risk the setting gives for it; both at once is the
  // bad night where the setting names it, else the watch; a watch by one who casts nothing gives none.
  it('gives each caster the risk that the setting names', () => {
    const both = risk('badRest', 'watch');
    expect(riskOf(both, ['wren', 'ash'], ['wren', 'ash'])).toEqual({ wren: 'watch', ash: null });
    expect(riskOf(both, [], ['wren'])).toEqual({ wren: 'badRest', ash: null });
    expect(riskOf(both, [], [])).toEqual({ wren: 'badRest', ash: null });
    expect(riskOf(both, ['wren'], [])).toEqual({ wren: null, ash: null });
    expect(riskOf(risk('watch'), [], [])).toEqual({ wren: null, ash: null });
    expect(riskOf(risk('watch'), [], ['wren'])).toEqual({ wren: 'watch', ash: null });
    expect(riskOf(risk('badRest'), ['wren'], ['wren'])).toEqual({ wren: null, ash: null });
    expect(riskOf(rule({ conditions: [weary] }), [], ['wren'])).toEqual({ wren: null, ash: null });
  });

  // Purpose: a bad night that brings a caster nothing but the risk is still sent.
  it('sends a bad sleeper who gets the risk alone', () => {
    expect(nightResults([wren], new Set(), rule({ spellRisk: { after: ['badRest'], text: WORDS } }))).toEqual([{ characterId: 'wren', well: false, spellRisk: 'badRest' }]);
  });

  // Purpose: the setting's words stand once under the night's lines, named by when they hold; a risk after a bad night
  // alone is a part of "Slept badly."; a group with no caster, and a setting without the rule, read nothing of it.
  it('says the rule once, by when it holds, to a group with a caster', () => {
    expect(riskLine([wren, ash], risk('badRest', 'watch'))).toEqual({ name: 'Slept badly or stood watch.', words: WORDS });
    expect(riskLine([wren], risk('watch'))).toEqual({ name: 'Stood watch.', words: WORDS });
    expect(nightLines([wren], risk('badRest', 'watch')).badly).not.toContain(WORDS);
    expect(riskLine([wren], risk('badRest'))).toBeNull();
    expect(nightLines([wren], risk('badRest')).badly).toBe(`No new spells. Weary, slow and sore. ${WORDS}`);
    expect(nightLines([ash], risk('badRest')).badly).toBe('Weary, slow and sore.');
    expect([riskLine([ash], risk('watch')), riskLine([wren], rule()), riskLine([wren], null)]).toEqual([null, null, null]);
  });

  // Purpose: a pack may have a sleep step, with its bad night, on more than one way of exploring. The words at the cast
  // are those of the first way whose step gives this risk; a step whose optional rule is off gives none.
  it('finds the words at the cast in the first way of exploring that gives the risk', () => {
    const bad = { onBadRest: [{ condition: 'weary' }] };
    const words = (over: Record<string, unknown>) => {
      const modes = modesOf(way('creep', sleep(bad)), way('roam', sleep({ ...bad, spellRisk: { after: ['watch'], text: 'Roll 1d8.' }, ...over })), way('sail', sleep({ ...bad, spellRisk: { after: ['badRest', 'watch'], text: 'Roll 1d10.' } })));
      return (['watch', 'badRest'] as const).map((reason) => spellRiskWords(modes, {}, reason));
    };
    expect(words({})).toEqual(['Roll 1d8.', 'Roll 1d10.']);
    expect(words({ onlyWithOption: 'hard-nights:on' })).toEqual(['Roll 1d10.', 'Roll 1d10.']);
    expect(spellRiskWords(modesOf(way('creep', sleep(bad))), {}, 'watch')).toBeNull();
  });
});

describe('the two result lines (97-G97, 97-G99)', () => {
  // Purpose: the lines hold only what this setting does and this group has, so a table with no healing reads of none.
  it("says the setting's results in short words", () => {
    expect(nightLines([wren, ash], null)).toEqual({ well: 'New spells.', badly: 'No new spells.' });
    expect(nightLines([wren], rule({ heal: 1, conditions: [weary], spellsAfterBad: true }))).toEqual({ well: '1 HP back, and new spells.', badly: 'New spells. Weary, slow and sore.' });
    expect(nightLines([wren, pike], null)).toEqual({ well: 'New spells, and rest abilities back.', badly: 'No new spells, and no rest abilities back.' });
    expect(nightLines([ash], rule({ heal: '1d4' }))).toEqual({ well: '1d4 HP back, rolled at the table.', badly: 'Nothing comes back.' });
    expect(nightLines([ash], rule({ conditions: [weary] }))).toEqual({ well: 'Nothing more.', badly: 'Weary, slow and sore.' });
  });

  // Purpose: a pack writes a condition's effect as a sentence of its own; after the name's comma it goes on in small
  // letters, unless it opens with an abbreviation.
  it("runs a condition's effect on after its name", () => {
    const badly = (note: string | null) => nightLines([ash], rule({ conditions: [{ ...weary, note }] })).badly;
    expect(['Slow and sore.', 'HP halved', null].map(badly)).toEqual(['Weary, slow and sore.', 'Weary, HP halved.', 'Weary.']);
  });

  // Purpose (#2425): the end is said only for the condition whose pack says it, after the effect or after the name alone.
  it('says "until a good night’s rest" only where the pack does', () => {
    const lasting = { ...weary, untilGoodRest: true as const };
    const badly = (...conditions: Condition[]) => nightLines([ash], rule({ conditions })).badly;
    expect(badly({ ...lasting, note: 'Slow and sore.' })).toBe('Weary, slow and sore, until a good night’s rest.');
    expect(badly({ ...lasting, note: null }, { ...weary, name: 'Soaked', note: 'Cold hands.' })).toBe('Weary, until a good night’s rest. Soaked, cold hands.');
  });

  // Purpose (#2813): where the pack marks that its words say the end, they stand whole and the app adds none; with no
  // words there is nothing that says it, so the app does.
  it('does not say the end again where the pack marks that its words say it', () => {
    const marked = { ...weary, untilGoodRest: true as const, notesSayEnd: true as const };
    const badly = (note: string | null) => nightLines([ash], rule({ conditions: [{ ...marked, note }] })).badly;
    expect(badly('Slow and sore. It ends after a good night of sleep.')).toBe('Weary, slow and sore. It ends after a good night of sleep.');
    expect(badly(null)).toBe('Weary, until a good night’s rest.');
  });

  // Purpose (nrs-3): the check is the place's own, said for the whole night; one with no odds to roll has no line.
  it("says the place's check once for the night", () => {
    expect(nightCheckWords({ die: 'd6', on: [1] })).toBe('Roll 1d6 once for the night. On a 1, something comes.');
    expect(nightCheckWords({ die: 'd20', on: [18] })).toBe('Roll 1d20 once for the night. On an 18, something comes.');
    expect(nightCheckWords({ die: 'd6', on: [2, 1] })).toBe('Roll 1d6 once for the night. On 1–2, something comes.');
    expect(nightCheckWords({ die: 'd6', on: [] })).toBeNull();
    expect(nightCheckWords(null)).toBeNull();
  });
});
